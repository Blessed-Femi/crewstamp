import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Receipt } from '../src/receipt.ts';
import { filterBatches, reportBatch, reportCsv, reportTotals } from '../src/reports.ts';

const receipt: Receipt = {
  hash: 'a'.repeat(64),
  memo: 'Film crew',
  sender: 'GProducer',
  createdAt: '2026-12-29T03:12:33Z',
  fee: '0.00002',
  ledger: 100,
  payments: [
    { address: 'GSound', amount: '0.0000001' },
    { address: 'GLights', amount: '50' },
  ],
};
const confirmed = reportBatch({ hash: receipt.hash, receipt, status: 'confirmed' });
const failed = reportBatch({
  status: 'failed',
  hash: 'b'.repeat(64),
  memo: 'Overtime',
  fee: '0.00001',
});
const unknown = reportBatch({ status: 'unknown', hash: 'c'.repeat(64) });

test('sums confirmed payouts in stroops and counts each address once', () => {
  const other = reportBatch({
    hash: 'd'.repeat(64),
    status: 'confirmed',
    receipt: { ...receipt, hash: 'd'.repeat(64), payments: [receipt.payments[1]] },
  });
  assert.deepEqual(reportTotals([confirmed, other, failed, unknown]), {
    total: 1000000001n,
    recipients: 2,
    confirmed: 2,
    failed: 1,
    unknown: 1,
  });
});

test('never reports a failed or unverified payout as money sent', () => {
  const noReceipt = reportBatch({ hash: receipt.hash, status: 'confirmed' });
  assert.equal(noReceipt.status, 'unknown');
  const rejected = reportBatch({ hash: receipt.hash, status: 'failed', receipt });
  assert.equal(rejected.total, 0n);
  assert.equal(rejected.payments.length, 0);
});

test('matches whole batches by reference, sender, hash and recipient and applies the status filter', () => {
  const list = [confirmed, failed, unknown];
  for (const query of [' FILM ', 'AAaaA', 'lights', 'PRODUCER']) {
    assert.deepEqual(filterBatches(list, 'all', query), [confirmed]);
  }
  assert.deepEqual(filterBatches(list, 'unknown', ''), [unknown]);
  assert.deepEqual(filterBatches(list, 'failed', 'crew'), []);
  assert.deepEqual(filterBatches(list, 'failed', 'time'), [failed]);
});

test('CSV exports one row per payment, each batch fee once and separate status rows', () => {
  const lines = reportCsv([confirmed, failed, unknown]).trimEnd().split('\r\n');
  assert.equal(lines.length, 5);
  assert.equal(
    lines[0],
    'network,created_at,status,hash,reference,sender,recipient,amount_xlm,batch_fee_xlm',
  );
  assert.ok(lines[1].includes(receipt.hash));
  assert.ok(lines[1].endsWith('"Film crew","GProducer","GSound","0.0000001","0.00002"'));
  assert.ok(lines[2].endsWith('"GLights","50",""'));
  assert.ok(lines[3].endsWith('"Overtime","","","","0.00001"'));
  assert.ok(lines[4].includes('"unknown"'));
  assert.equal(reportCsv([confirmed]).match(/0\.00002/g)?.length, 1);
});

test('ledger memos stay in one cell and cannot start spreadsheet formulas', () => {
  const reference = 'Crew, "A"\r\nnew line';
  const csv = reportCsv([{ ...failed, reference }]);
  assert.equal(csv.trimEnd().split('\n').length, 2);
  assert.ok(csv.includes('"Crew, ""A""  new line"'));
  for (const formula of ['=1+1', '@SUM(1)', '-1', '+1', '\t =2', '\u0000=1', '\uFEFF@me', '＝1']) {
    const line = reportCsv([{ ...failed, reference: formula }]).split('\r\n')[1];
    assert.ok(line.split(',')[4].startsWith('"\''), formula);
  }
});
