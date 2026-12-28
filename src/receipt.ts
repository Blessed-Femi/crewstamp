import { Networks, StrKey, Transaction } from '@stellar/stellar-sdk/base';
import { formatXlm, parseAmount } from './payroll.ts';
import { hashOf, HORIZON } from './stellar.ts';
export { HORIZON };

export type Receipt = {
  hash: string;
  sender: string;
  ledger: number;
  createdAt: string;
  fee: string;
  memo: string;
  payments: { address: string; amount: string }[];
};

export type HorizonTransaction = {
  hash: string;
  successful: boolean;
  envelope_xdr: string;
  source_account: string;
  operation_count: number;
  ledger: number;
  created_at: string;
  fee_charged: string;
  paging_token?: string;
  fee_bump_transaction?: unknown;
};

export class UnsupportedPayout extends Error {}
class NotFound extends Error {}

export async function horizonGet<T>(path: string): Promise<T> {
  const signal = AbortSignal.timeout(15_000);
  const unavailable = () =>
    new Error(
      signal.aborted
        ? 'Stellar Testnet timed out. Try again.'
        : 'Could not reach Stellar Testnet. Check your connection and try again.',
    );
  const response = await fetch(HORIZON + path, { signal, cache: 'no-store' }).catch(() => {
    throw unavailable();
  });
  if (response.status === 404) {
    throw new NotFound('Stellar Testnet record not found. Check the account or try again later.');
  }
  if (!response.ok)
    throw new Error(`Stellar Testnet returned HTTP ${response.status}. Try again later.`);
  return response.json().catch(() => {
    if (signal.aborted) throw unavailable();
    throw new Error('Invalid response from Stellar Testnet.');
  });
}

export async function loadTransaction(hash: string): Promise<HorizonTransaction | null> {
  hash = hash.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hash)) {
    throw new Error('Enter a 64-character hexadecimal transaction hash.');
  }
  let record: HorizonTransaction;
  try {
    record = await horizonGet<HorizonTransaction>('/transactions/' + hash);
  } catch (err) {
    if (err instanceof NotFound) return null;
    throw err;
  }
  if (!record || record.hash !== hash)
    throw new Error('Testnet returned a different transaction hash.');
  return record;
}

export async function getReceipt(hash: string): Promise<Receipt> {
  const record = await loadTransaction(hash);
  if (!record) {
    throw new Error(
      'Transaction not found on Testnet. Check the hash or try again after the next ledger.',
    );
  }
  if (record.successful !== true)
    throw new Error('This transaction did not succeed. No payments were made.');
  return decodePayout(record);
}

// Also decode failed envelopes for history, but only expose a receipt on success.
export function decodePayout(record: HorizonTransaction): Receipt {
  const hash = record.hash;
  if (record.fee_bump_transaction) throw new UnsupportedPayout('Fee bumps are not supported.');
  // Horizon supplies the ledger outcome. Derive the payment details from the
  // envelope itself so a share link can never supply an amount or recipient.
  let tx: Transaction;
  try {
    tx = new Transaction(record.envelope_xdr, Networks.TESTNET);
  } catch {
    throw new Error('Could not read a standard Stellar transaction envelope.');
  }
  const computed = hashOf(tx);
  if (computed !== hash)
    throw new Error('The Testnet transaction hash does not match its envelope.');
  if (
    typeof record.successful !== 'boolean' ||
    record.source_account !== tx.source ||
    record.operation_count !== tx.operations.length ||
    !Number.isSafeInteger(record.ledger) ||
    record.ledger < 1 ||
    !Number.isFinite(Date.parse(record.created_at)) ||
    !/^\d+$/.test(record.fee_charged)
  ) {
    throw new Error('Incomplete or inconsistent Stellar Testnet transaction details.');
  }
  if (!tx.operations.length || !StrKey.isValidEd25519PublicKey(tx.source)) {
    throw new UnsupportedPayout('Expected payments from a Stellar G address.');
  }
  const payments = tx.operations.map((op) => {
    if (
      op.type !== 'payment' ||
      !op.asset.isNative() ||
      (op.source && op.source !== tx.source) ||
      op.destination === tx.source ||
      !StrKey.isValidEd25519PublicKey(op.destination)
    ) {
      throw new UnsupportedPayout(
        'Receipts support only direct XLM payments from one sender to other Stellar G addresses.',
      );
    }
    const amount = parseAmount(op.amount);
    if (amount === undefined) throw new Error('Invalid XLM amount in the payment envelope.');
    return { address: op.destination, amount: formatXlm(amount) };
  });
  const { type, value } = tx.memo;
  if (type !== 'none' && type !== 'text')
    throw new UnsupportedPayout('Only text memos are supported.');
  // Preserve leading U+FEFF and reject malformed text. Otherwise two different
  // on-chain memos can decode to the same reference during reconciliation.
  let memo = '';
  try {
    if (typeof value === 'string') memo = value;
    else if (value) memo = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(value);
  } catch {
    throw new UnsupportedPayout('Only UTF-8 text memos are supported.');
  }
  return {
    hash,
    sender: tx.source,
    ledger: record.ledger,
    createdAt: record.created_at,
    fee: formatXlm(BigInt(record.fee_charged)),
    memo,
    payments,
  };
}
