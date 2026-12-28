import type { BatchRecord } from './ledger.ts';
import { parseAmount } from './payroll.ts';

export function reportBatch(record: BatchRecord) {
  // Only confirmed payments count as money sent. A failed transaction may still incur a fee.
  const receipt = record.status === 'confirmed' ? record.receipt : undefined;
  const payments = receipt?.payments ?? [];
  return {
    hash: record.hash,
    status: record.status === 'confirmed' && !receipt ? 'unknown' : record.status,
    reference: receipt?.memo ?? record.memo ?? '',
    createdAt: receipt?.createdAt ?? record.createdAt ?? '',
    sender: receipt?.sender ?? record.sender ?? '',
    fee: receipt?.fee ?? record.fee ?? '',
    payments,
    total: payments.reduce((sum, p) => sum + parseAmount(p.amount)!, 0n),
  };
}

type Batch = ReturnType<typeof reportBatch>;
export type StatusFilter = BatchRecord['status'] | 'all';

export function filterBatches(batches: Batch[], filter: StatusFilter, search: string) {
  const term = search.trim().toLowerCase();
  return batches.filter(({ hash, status, reference, sender, payments }) => {
    if (filter !== 'all' && filter !== status) return false;
    if (!term) return true;
    return (
      [hash, reference, sender].some((text) => text.toLowerCase().includes(term)) ||
      payments.some(({ address }) => address.toLowerCase().includes(term))
    );
  });
}

export function reportTotals(batches: Batch[]) {
  const unique = new Set<string>();
  const summary = { total: 0n, confirmed: 0, failed: 0, unknown: 0 };
  for (const batch of batches) {
    summary[batch.status]++;
    summary.total += batch.total;
    for (const payment of batch.payments) unique.add(payment.address);
  }
  return { ...summary, recipients: unique.size };
}

// Memos come from the ledger. Quoting alone does not stop spreadsheet formula execution.
function csvField(value: string) {
  const text = value.replace(/[\p{Cc}\p{Cf}]/gu, ' ');
  const prefix = /^[=+\-@]/.test(text.normalize('NFKC').trimStart()) ? "'" : '';
  return '"' + prefix + text.replaceAll('"', '""') + '"';
}

export function reportCsv(batches: Batch[]) {
  const lines = [
    'network,created_at,status,hash,reference,sender,recipient,amount_xlm,batch_fee_xlm',
  ];
  for (const batch of batches) {
    const { createdAt, status, hash, reference, sender, payments, fee } = batch;
    const common = ['testnet', createdAt, status, hash, reference, sender];
    // Retain unsuccessful submissions as status rows and charge each fee only once.
    for (let i = 0; i < Math.max(1, payments.length); i++) {
      const row = [
        ...common,
        payments[i]?.address ?? '',
        payments[i]?.amount ?? '',
        i === 0 ? fee : '',
      ];
      lines.push(row.map(csvField).join(','));
    }
  }
  return lines.join('\r\n') + '\r\n';
}
