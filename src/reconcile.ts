import { referenceHashes } from './history.ts';
import { findReference, lookupBatch, type BatchRecord } from './ledger.ts';
import { formatXlm, parseAmount, validateRows, type Row } from './payroll.ts';
import { feeFor, memoBytes } from './stellar.ts';

export const defaultReference = () => 'Crew-' + new Date().toISOString().slice(0, 10);
export function validReference(memo: string) {
  return (
    !!memo.trim() &&
    memo === memo.trim() &&
    memoBytes(memo) <= 28 &&
    !/[\u0000-\u001f\u007f]/u.test(memo)
  );
}

export function reconcile(rows: Row[], memo: string, records: BatchRecord[], address?: string) {
  if (!validReference(memo) || !validateRows(rows, address).valid)
    throw new Error('Check the reference and recipient list.');
  const paid = new Map<string, bigint>();
  const hashes = new Set<string>();
  for (const record of records) {
    if (record.status === 'unknown')
      throw new Error(
        'An earlier submission has an unknown outcome. Check History before retrying this reference.',
      );
    const r = record.receipt;
    if (
      record.status !== 'confirmed' ||
      !r ||
      r.memo !== memo ||
      (address && r.sender !== address) ||
      hashes.has(r.hash)
    )
      continue;
    hashes.add(r.hash);
    for (const p of r.payments) {
      paid.set(p.address, (paid.get(p.address) ?? 0n) + parseAmount(p.amount)!);
    }
  }
  let total = 0n;
  const due: Row[] = [];
  const items = rows.map((row) => {
    const prior = paid.get(row.address) ?? 0n;
    const difference = parseAmount(row.amount)! - prior;
    paid.delete(row.address);
    if (difference > 0n) {
      total += difference;
      due.push({ ...row, amount: formatXlm(difference) });
    }
    return { row, prior, difference };
  });
  return {
    items,
    hashes: [...hashes].sort(),
    due,
    total,
    fee: feeFor(due.length),
    omitted: [...paid.keys()],
    overpaid: items.some((item) => item.difference < 0n),
  };
}

export type Plan = ReturnType<typeof reconcile>;

export async function reviewPlan(rows: Row[], memo: string, address?: string) {
  const records = address ? await findReference(address, memo) : [];
  const extra = referenceHashes(memo, address).filter(
    (h) => !records.some((record) => record.hash === h),
  );
  for (let i = 0; i < extra.length; i += 4) {
    records.push(...(await Promise.all(extra.slice(i, i + 4).map(lookupBatch))));
  }
  return reconcile(rows, memo, records, address);
}
