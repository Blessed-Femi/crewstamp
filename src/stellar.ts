import {
  Account,
  Asset,
  BASE_FEE,
  Keypair,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
  type Transaction,
} from '@stellar/stellar-sdk/base';
import { formatXlm, parseAmount, validateRows, type Row } from './payroll.ts';

export const HORIZON = 'https://horizon-testnet.stellar.org';
export const feeFor = (count: number) => BigInt(BASE_FEE) * BigInt(count);
export const hashOf = (tx: Transaction) =>
  Array.from(tx.hash(), (byte) => byte.toString(16).padStart(2, '0')).join('');
export const memoBytes = (memo: string) => new TextEncoder().encode(memo).length;

export async function loadAccount(address: string) {
  const response = await fetch(HORIZON + '/accounts/' + address, {
    signal: AbortSignal.timeout(15000),
    cache: 'no-store',
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Could not check Testnet accounts. Try again shortly.');
  const data = await response.json();
  const native = data.balances.find((b: { asset_type: string }) => b.asset_type === 'native');
  const balance = parseAmount(native?.balance ?? '') ?? 0n;
  // A base reserve is 0.5 XLM on Testnet. Account for trustlines, offers
  // and sponsored entries as well as the minimum two base reserves.
  const count =
    2 + (data.subentry_count ?? 0) + (data.num_sponsoring ?? 0) - (data.num_sponsored ?? 0);
  const available =
    balance - BigInt(count) * 5_000_000n - (parseAmount(native?.selling_liabilities ?? '') ?? 0n);
  return {
    source: new Account(address, data.sequence),
    balance,
    available: available > 0n ? available : 0n,
  };
}

export async function checkRecipients(rows: Row[]) {
  for (let i = 0; i < rows.length; i += 4) {
    await Promise.all(
      rows.slice(i, i + 4).map(async (row) => {
        if (!(await loadAccount(row.address)))
          throw new Error(
            row.name +
              ' needs an active Stellar Testnet account. Check the address or fund it with Friendbot.',
          );
      }),
    );
  }
}

// Only demo keys generated in this tab are funded by Friendbot.
export async function fund(key: Keypair) {
  const pub = key.publicKey();
  const response = await fetch('https://friendbot.stellar.org/?addr=' + pub, {
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error('Friendbot could not fund the demo wallet. Try again later.');
  for (let attempt = 0; attempt < 10; attempt++) {
    const account = await loadAccount(pub);
    if (account) return account;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('The new wallet is still syncing. Please try again.');
}

export function transaction(source: Account) {
  return new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET });
}

export function buildPayout(source: Account, rows: Row[], memo: string) {
  const { valid } = validateRows(rows, source.accountId());
  if (!valid) throw new Error('Check recipient addresses and amounts.');
  if (memoBytes(memo) > 28) throw new Error('The public memo exceeds 28 bytes.');
  const builder = transaction(source);
  if (memo) builder.addMemo(Memo.text(memo));
  for (const row of rows) {
    const amount = formatXlm(parseAmount(row.amount)!);
    builder.addOperation(
      Operation.payment({ destination: row.address, amount, asset: Asset.native() }),
    );
  }
  return builder.setTimeout(180).build();
}

export class Rejected extends Error {
  readonly included: boolean;
  constructor(message: string, included = false) {
    super(message);
    this.included = included;
  }
}

export async function submit(tx: Transaction) {
  const response = await fetch(HORIZON + '/transactions', {
    method: 'POST',
    body: new URLSearchParams({ tx: tx.toXDR() }),
    signal: AbortSignal.timeout(65000),
  });
  const data = await response.json();
  if (!response.ok) {
    const codes = data.extras?.result_codes;
    if (response.status === 400 && codes && codes.transaction !== 'tx_bad_seq') {
      const reason =
        codes.operations?.find((code: string) => code !== 'op_success') ?? codes.transaction;
      throw new Rejected(
        'Stellar rejected this batch (' + reason + '). No recipients were paid.',
        codes.transaction === 'tx_failed',
      );
    }
    throw new Error('Submission could not be confirmed.');
  }
  if (data.hash !== hashOf(tx) || !data.successful) throw new Error('Unexpected Horizon response.');
  return data.hash as string;
}
