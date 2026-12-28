import test from 'node:test';
import assert from 'node:assert/strict';
import { Account, Keypair, Networks } from '@stellar/stellar-sdk/base';
import {
  loadAccount,
  buildPayout,
  feeFor,
  hashOf,
  memoBytes,
  Rejected,
  submit,
} from '../src/stellar.ts';
import examples from '../src/examples.json' with { type: 'json' };

const key = Keypair.random();
const account = () => new Account(key.publicKey(), '40');
const rows = examples.recipients;

test('one time-limited, signed Testnet transaction pays all three recipients', () => {
  const tx = buildPayout(account(), rows, 'Design sprint');
  tx.sign(key);
  assert.equal(tx.networkPassphrase, Networks.TESTNET);
  assert.equal(tx.sequence, '41');
  assert.equal(tx.fee, feeFor(rows.length).toString());
  assert.equal(tx.signatures.length, 1);
  assert.ok(key.verify(tx.hash(), tx.signatures[0].signature));
  assert.ok(Number(tx.timeBounds?.maxTime) > Date.now() / 1000);
  assert.equal(tx.operations.length, 3);
  tx.operations.forEach((op, i) => {
    assert.equal(op.type, 'payment');
    assert.equal(op.destination, rows[i].address);
    assert.equal(op.amount, rows[i].amount + '00000');
    assert.ok(op.asset.isNative());
  });
});

test('memo limits are UTF-8 bytes and the builder rechecks destinations', () => {
  const memo = '😀'.repeat(7);
  assert.equal(memoBytes(memo), 28);
  assert.doesNotThrow(() => buildPayout(account(), rows, memo));
  assert.throws(() => buildPayout(account(), rows, memo + 'a'), /28 bytes/);
  assert.throws(() => buildPayout(account(), [rows[0], rows[0]], ''), /recipient/);
  assert.throws(
    () => buildPayout(account(), [{ ...rows[0], address: key.publicKey() }], ''),
    /recipient/,
  );
});

test('submission distinguishes rejection from an uncertain outcome', async (t) => {
  const tx = buildPayout(account(), rows, '');
  tx.sign(key);
  const request = t.mock.method(globalThis, 'fetch', async () =>
    Response.json(
      { extras: { result_codes: { transaction: 'tx_failed', operations: ['op_no_destination'] } } },
      { status: 400 },
    ),
  );
  await assert.rejects(submit(tx), Rejected);
  request.mock.mockImplementation(async () =>
    Response.json({ extras: { result_codes: { transaction: 'tx_bad_seq' } } }, { status: 400 }),
  );
  await assert.rejects(submit(tx), (err) => !(err instanceof Rejected));
  request.mock.mockImplementation(async () => Response.json({ successful: true, hash: 'wrong' }));
  await assert.rejects(submit(tx), /Unexpected/);
  request.mock.mockImplementation(async () =>
    Response.json({ successful: true, hash: hashOf(tx) }),
  );
  assert.equal(await submit(tx), hashOf(tx));
});

test('available balance excludes sponsored reserve changes and native selling liabilities', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      sequence: '1',
      subentry_count: 3,
      num_sponsoring: 1,
      num_sponsored: 2,
      balances: [{ asset_type: 'native', balance: '20.0000000', selling_liabilities: '0.5000001' }],
    }),
  );
  const payer = await loadAccount(key.publicKey());
  assert.equal(payer?.available, 174999999n);
});
