import { StrKey } from '@stellar/stellar-sdk/base';
import { savedHashes, walletHashes } from './history.ts';
import {
  decodePayout,
  horizonGet,
  loadTransaction,
  UnsupportedPayout,
  type HorizonTransaction,
  type Receipt,
} from './receipt.ts';

export type BatchRecord = {
  hash: string;
  status: 'confirmed' | 'failed' | 'unknown';
  receipt?: Receipt;
  createdAt?: string;
  fee?: string;
  memo?: string;
  sender?: string;
};

type AccountPage = { _embedded: { records: HorizonTransaction[] } };
const PAGE_SIZE = 100;

function batch(record: HorizonTransaction): BatchRecord {
  const payout = decodePayout(record);
  const { hash, createdAt, sender, fee, memo } = payout;
  const fields = { hash, createdAt, sender, fee, memo };
  return record.successful
    ? { ...fields, status: 'confirmed', receipt: payout }
    : { ...fields, status: 'failed' };
}

export async function lookupBatch(hash: string): Promise<BatchRecord> {
  const record = await loadTransaction(hash);
  return record ? batch(record) : { hash: hash.trim().toLowerCase(), status: 'unknown' };
}

async function accountBatches(address: string, pages: number) {
  if (!StrKey.isValidEd25519PublicKey(address)) throw new Error('Invalid Stellar account.');
  const query = new URLSearchParams({
    order: 'desc',
    include_failed: 'true',
    limit: String(PAGE_SIZE),
  });
  const batches: BatchRecord[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < pages; i++) {
    const page = await horizonGet<AccountPage>('/accounts/' + address + '/transactions?' + query);
    const records = page?._embedded?.records;
    if (!Array.isArray(records) || records.length > PAGE_SIZE)
      throw new Error('Invalid Testnet account history.');
    for (const record of records) {
      if (
        !record ||
        typeof record.source_account !== 'string' ||
        !/^[a-f0-9]{64}$/.test(record.hash)
      ) {
        throw new Error('Incomplete Testnet transaction record.');
      }
      if (seen.has(record.hash)) continue;
      seen.add(record.hash);
      if (record.source_account !== address) continue;
      try {
        batches.push(batch(record));
      } catch (err) {
        // Other Stellar operations are common. Propagate integrity and service errors
        // so a failed verification can never be mistaken for an unpaid invoice.
        if (!(err instanceof UnsupportedPayout)) throw err;
      }
    }
    if (records.length < PAGE_SIZE || i + 1 === pages) break;
    // Keep Horizon's full-precision paging tokens as strings. Never follow a
    // server-provided URL, and stop if a full page has no advancing cursor.
    const cursor = records.at(-1)?.paging_token;
    if (!cursor || !/^\d+$/.test(cursor) || cursor === query.get('cursor')) {
      throw new Error('Could not continue checking Testnet transaction history.');
    }
    query.set('cursor', cursor);
  }
  return { batches, seen };
}

async function localBatches(submissions: string[]) {
  const hashes = [...new Set(submissions)].slice(0, 30);
  const batches: BatchRecord[] = [];
  // Avoid issuing 30 concurrent requests against the public Horizon endpoint.
  for (let i = 0; i < hashes.length; i += 4) {
    const group = hashes.slice(i, i + 4);
    batches.push(...(await Promise.all(group.map(lookupBatch))));
  }
  return batches;
}

export async function loadHistory(address?: string): Promise<BatchRecord[]> {
  if (address === undefined) return localBatches(savedHashes());
  const { batches, seen } = await accountBatches(address, 1);
  // A stored transaction may be older than the first page or still pending.
  // Resolve it by hash and never attribute another sender's payments to this wallet.
  const missing = walletHashes(address).filter((hash) => !seen.has(hash));
  const pending: BatchRecord[] = [];
  for (const record of await localBatches(missing)) {
    if (record.status === 'unknown') pending.push({ ...record, sender: address });
    else if (record.sender === address) batches.push(record);
  }
  batches.sort((a, b) => Date.parse(b.createdAt!) - Date.parse(a.createdAt!));
  return [...pending, ...batches];
}

// Up to 500 account transactions, including inbound and failed transactions.
// Only payments from the exact source and with the exact reference qualify.
export async function findReference(address: string, memo: string): Promise<BatchRecord[]> {
  if (!memo.trim()) return [];
  const { batches } = await accountBatches(address, 5);
  return batches.filter((item) => item.memo === memo);
}
