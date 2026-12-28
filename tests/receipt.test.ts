import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import {
  Account,
  Asset,
  Keypair,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
} from '@stellar/stellar-sdk/base';
import { getReceipt, HORIZON } from '../src/receipt.ts';

const sender = Keypair.random().publicKey();
const alice = Keypair.random().publicKey();
const bob = Keypair.random().publicKey();
const first = Operation.payment({ destination: alice, amount: '49.5', asset: Asset.native() });

function fixture(ops = [first], memo: Memo = Memo.none()) {
  const builder = new TransactionBuilder(new Account(sender, '42'), {
    fee: '1000',
    networkPassphrase: Networks.TESTNET,
    memo,
  });
  for (const op of ops) builder.addOperation(op);
  const tx = builder.setTimeout(0).build();
  return {
    hash: Buffer.from(tx.hash()).toString('hex'),
    envelope_xdr: tx.toXDR(),
    successful: true,
    source_account: sender,
    operation_count: ops.length,
    ledger: 42,
    created_at: '2026-02-20T10:00:00Z',
    fee_charged: String(100 * ops.length),
  };
}

function mockHorizon(t: TestContext, record: unknown, status = 200) {
  return t.mock.method(globalThis, 'fetch', async () => Response.json(record, { status }));
}

test('reads a multi-payment receipt from the envelope with exact XLM and charged fee', async (t) => {
  const record = fixture(
    [
      first,
      Operation.payment({
        source: sender,
        destination: bob,
        amount: '0.0000001',
        asset: Asset.native(),
      }),
    ],
    Memo.text('Film crew 🎬'),
  );
  const request = mockHorizon(t, record);
  assert.deepEqual(await getReceipt(' ' + record.hash.toUpperCase() + ' '), {
    hash: record.hash,
    sender,
    ledger: 42,
    createdAt: record.created_at,
    fee: '0.00002',
    memo: 'Film crew 🎬',
    payments: [
      { address: alice, amount: '49.5' },
      { address: bob, amount: '0.0000001' },
    ],
  });
  assert.equal(request.mock.calls[0].arguments[0], HORIZON + '/transactions/' + record.hash);
});

test('accepts an absent memo', async (t) => {
  const record = fixture();
  mockHorizon(t, record);
  assert.equal((await getReceipt(record.hash)).memo, '');
});

test('rejects invalid hashes before fetching', async (t) => {
  const request = mockHorizon(t, {});
  await assert.rejects(getReceipt('../accounts'), /64-character/);
  assert.equal(request.mock.callCount(), 0);
});

test('rejects an unsuccessful transaction', async (t) => {
  const record = fixture();
  mockHorizon(t, { ...record, successful: false });
  await assert.rejects(getReceipt(record.hash), /did not succeed/);
});

test('rejects a substituted envelope even when the reported hash matches', async (t) => {
  const record = fixture();
  mockHorizon(t, {
    ...record,
    envelope_xdr: fixture([first], Memo.text('different')).envelope_xdr,
  });
  await assert.rejects(getReceipt(record.hash), /does not match/);
});

test('distinguishes missing transactions from failed transactions', async (t) => {
  mockHorizon(t, {}, 404);
  await assert.rejects(getReceipt(fixture().hash), /not found/);
});

for (const [name, op] of Object.entries({
  'a second source': Operation.payment({
    source: alice,
    destination: bob,
    asset: Asset.native(),
    amount: '1',
  }),
  'a credit asset': Operation.payment({
    destination: bob,
    asset: new Asset('USD', alice),
    amount: '1',
  }),
  'a non-payment operation': Operation.manageData({ name: 'data', value: 'test' }),
  'a self payment': Operation.payment({ destination: sender, asset: Asset.native(), amount: '1' }),
})) {
  test('rejects a batch containing ' + name, async (t) => {
    const record = fixture([first, op]);
    mockHorizon(t, record);
    await assert.rejects(getReceipt(record.hash), /direct XLM payments/);
  });
}
