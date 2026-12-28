import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StrKey } from '@stellar/stellar-sdk/base';
import { formatXlm, parseCsv, validateRows, type Row } from '../src/payroll.ts';

function recipient(index: number, amount = '1'): Row {
  const address = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, index));
  return { name: 'Recipient ' + index, address, amount };
}

test('payments add exactly down to one stroop', () => {
  const batch = validateRows([recipient(1, '0.1'), recipient(2, '0.2'), recipient(3, '0.0000001')]);
  assert.deepEqual(batch, { valid: true, total: 3_000_001n, errors: [{}, {}, {}] });
  assert.equal(formatXlm(batch.total), '0.3000001');
  assert.equal(formatXlm(0n), '0');
  assert.equal(formatXlm(340_000_000n), '34');
  assert.equal(formatXlm(1_234_500n), '0.12345');
  assert.equal(formatXlm(-1n), '-0.0000001');
});

test('payments reject zero, negatives, exponents, excess decimals and ambiguous inputs', () => {
  for (const amount of [
    '',
    '0',
    '0.0000000',
    '-1',
    '+1',
    '1e4',
    '1.00000001',
    '1.',
    '2 ',
    '1,234',
    'NaN',
  ]) {
    const result = validateRows([recipient(1, amount)]);
    assert.equal(result.valid, false, amount);
    assert.ok(result.errors[0]?.amount, amount);
    assert.equal(result.total, 0n);
  }
});

test('signed 64-bit limits apply to both a payment and the batch total', () => {
  const max = recipient(1, '922337203685.4775807');
  const result = validateRows([max]);
  assert.ok(result.valid);
  assert.equal(result.total, (1n << 63n) - 1n);
  assert.equal(formatXlm(result.total), max.amount);
  assert.ok(!validateRows([recipient(1, '922337203685.4775808')]).valid);
  assert.ok(!validateRows([max, recipient(2, '0.0000001')]).valid);
});

test('validate names, address checksums, self payments and all duplicate addresses', () => {
  const row = recipient(1);
  const broken = { ...row, name: '  ', address: row.address.slice(0, -1) + 'A' };
  const sender = recipient(2);
  const rows = [row, broken, { ...sender, name: 'a'.repeat(49) }, { ...row, name: 'Alias' }];
  const { valid, errors } = validateRows(rows, sender.address);
  assert.ok(!valid);
  assert.ok(errors[0]?.address && errors[3]?.address);
  assert.ok(errors[1]?.name && errors[1]?.address);
  assert.ok(errors[2]?.name && errors[2]?.address);
  assert.ok(validateRows([{ ...row, name: 'a'.repeat(48) }], sender.address).valid);
});

test('batch size must be 1–20 for both manual entry and CSV import', () => {
  const rows = Array.from({ length: 21 }, (_, i) => recipient(i));
  assert.ok(!validateRows([]).valid);
  assert.ok(validateRows(rows.slice(0, 20)).valid);
  assert.ok(!validateRows(rows).valid);
  const csv =
    'name,address,amount\n' +
    rows.map((row) => [row.name, row.address, row.amount].join(',')).join('\n');
  assert.throws(() => parseCsv(csv), /20/);
});

test('CSV imports spreadsheet exports with BOM, CRLF, quoted commas and escaped quotes', () => {
  const address = recipient(1).address;
  const csv = `\uFEFFName, Address, Amount\r\n\r\n"Smith, ""Ada""", ${address},0.0300\r\nBob,,`;
  assert.deepEqual(parseCsv(csv), [
    { name: 'Smith, "Ada"', address, amount: '0.0300' },
    { name: 'Bob', address: '', amount: '' },
  ]);
});

test('CSV rejects incorrect headers, empty files, malformed quotes and mismatched columns', () => {
  for (const csv of ['', 'address,name,amount\n1,2,3', '"name,address,amount"\n1,2,3']) {
    assert.throws(() => parseCsv(csv), /header/);
  }
  const header = 'name,address,amount\n';
  assert.throws(() => parseCsv(header), /at least one/);
  for (const row of ['"Ada,abc,1', '"Ada"tail,abc,1', 'Ad"a,abc,1']) {
    assert.throws(() => parseCsv(header + row), /quote/);
  }
  for (const row of ['Ada,abc', 'Ada,abc,1,2']) {
    assert.throws(() => parseCsv(header + row), /3 columns/);
  }
});
