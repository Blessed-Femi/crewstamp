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
import { findReference, loadHistory, lookupBatch } from '../src/ledger.ts';
import { remember } from '../src/history.ts';
import { hashOf, HORIZON } from '../src/stellar.ts';

const sender = Keypair.random().publicKey();
const receiver = Keypair.random().publicKey();
const reference = 'Film crew 🎬';
const missing = 'f'.repeat(64);

function fixture(seq: number, source = sender, memo = reference, asset = Asset.native()) {
  const tx = new TransactionBuilder(new Account(source, String(seq)), {
    networkPassphrase: Networks.TESTNET,
    memo: Memo.text(memo),
    fee: '100',
  })
    .addOperation(Operation.payment({ destination: receiver, amount: '0.5000001', asset }))
    .setTimeout(0)
    .build();
  return {
    hash: hashOf(tx),
    envelope_xdr: tx.toXDR(),
    source_account: source,
    successful: true,
    ledger: 21,
    fee_charged: '100',
    created_at: '2026-12-28T21:12:57Z',
    operation_count: 1,
    paging_token: String(seq),
  };
}

const paid = fixture(4);
const failed = { ...fixture(3), successful: false };
const incoming = fixture(2, Keypair.random().publicKey());

function fakeStorage(t: TestContext) {
  const storage = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
}

function page(records: unknown[]) {
  return Response.json({ _embedded: { records } });
}

test('history only returns verified outgoing XLM batches, with no receipt for failed payments', async (t) => {
  const credit = fixture(1, sender, reference, new Asset('USD', receiver));
  const request = t.mock.method(globalThis, 'fetch', async () =>
    page([paid, failed, incoming, credit, paid]),
  );
  const history = await loadHistory(sender);
  assert.equal(history.length, 2);
  assert.equal(history[0].status, 'confirmed');
  assert.equal(history[0].fee, '0.00001');
  assert.deepEqual(history[0].receipt?.payments, [{ address: receiver, amount: '0.5000001' }]);
  assert.equal(history[1].status, 'failed');
  assert.equal(history[1].memo, reference);
  assert.equal(history[1].receipt, undefined);
  const url = new URL(String(request.mock.calls[0].arguments[0]));
  assert.equal(url.origin + url.pathname, HORIZON + '/accounts/' + sender + '/transactions');
  assert.equal(url.searchParams.get('limit'), '100');
  assert.equal(url.searchParams.get('include_failed'), 'true');
  assert.equal(url.searchParams.get('order'), 'desc');
});

test('reference lookups paginate using the exact cursor, excluding other references', async (t) => {
  const cursor = '9912345678901234567';
  const other = fixture(1, sender, reference + ' ');
  const prefixed = fixture(5, sender, '\uFEFF' + reference);
  const initial = Array.from({ length: 100 }, (_, i) => ({
    ...incoming,
    hash: i.toString(16).padStart(64, '0'),
    paging_token: cursor,
  }));
  const request = t.mock.method(globalThis, 'fetch', async (path: string) => {
    const current = new URL(path).searchParams.get('cursor');
    if (!current) return page(initial);
    assert.equal(current, cursor);
    return page([paid, failed, other, prefixed]);
  });
  assert.deepEqual(
    (await findReference(sender, reference)).map((r) => r.hash),
    [paid.hash, failed.hash],
  );
  assert.equal(request.mock.callCount(), 2);
  assert.deepEqual(await findReference(sender, '   '), []);
  assert.equal(request.mock.callCount(), 2);
});

test('reference scan is bounded to 500 account transactions', async (t) => {
  let token = 550;
  const request = t.mock.method(globalThis, 'fetch', async () =>
    page(
      Array.from({ length: 100 }, () => ({
        ...incoming,
        hash: (--token).toString(16).padStart(64, '0'),
        paging_token: String(token),
      })),
    ),
  );
  assert.deepEqual(await findReference(sender, reference), []);
  assert.equal(request.mock.callCount(), 5);
});

test('a corrupt envelope or unavailable network blocks a reference check', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () =>
    page([{ ...paid, envelope_xdr: failed.envelope_xdr }]),
  );
  await assert.rejects(findReference(sender, reference), /does not match/);
  request.mock.mockImplementation(async () => page([{ ...incoming, source_account: sender }]));
  await assert.rejects(findReference(sender, reference), /inconsistent/);
  request.mock.mockImplementation(async () => Response.json({}, { status: 503 }));
  await assert.rejects(findReference(sender, reference), /503/);
  request.mock.mockImplementation(async () => Response.json({}));
  await assert.rejects(findReference(sender, reference), /Invalid/);
});

test('local submissions retain missing hashes as unknown, never hide service errors', async (t) => {
  fakeStorage(t);
  for (const hash of [failed.hash, missing, paid.hash]) remember(hash);
  const request = t.mock.method(globalThis, 'fetch', async (path: string) => {
    if (path.endsWith(missing)) return Response.json({}, { status: 404 });
    return Response.json(path.endsWith(paid.hash) ? paid : failed);
  });
  const records = await loadHistory();
  assert.deepEqual(
    records.map((r) => [r.hash, r.status]),
    [
      [paid.hash, 'confirmed'],
      [missing, 'unknown'],
      [failed.hash, 'failed'],
    ],
  );
  request.mock.mockImplementation(async () => Response.json({}, { status: 429 }));
  await assert.rejects(loadHistory(), /429/);
});

test('dashboard includes unresolved hashes for only the active wallet, with no duplicates', async (t) => {
  fakeStorage(t);
  remember(missing, sender, reference);
  remember(paid.hash, sender, reference);
  remember(failed.hash, receiver, reference);
  remember(incoming.hash);
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    if (path.includes('/accounts/')) return page([paid]);
    assert.equal(path, HORIZON + '/transactions/' + missing);
    return Response.json({}, { status: 404 });
  });
  const records = await loadHistory(sender);
  assert.deepEqual(
    records.map((r) => [r.hash, r.status]),
    [
      [missing, 'unknown'],
      [paid.hash, 'confirmed'],
    ],
  );
});

test('wallet history resolves stored transactions beyond the first page only for this sender, four at a time', async (t) => {
  fakeStorage(t);
  const others = [incoming, failed, ...Array.from({ length: 6 }, (_, i) => fixture(10 + i))];
  for (const record of others) remember(record.hash, sender, reference);
  let active = 0;
  let max = 0;
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    if (path.includes('/accounts/')) return page([paid]);
    max = Math.max(max, ++active);
    await new Promise((resolve) => setTimeout(resolve, 1));
    active--;
    return Response.json(others.find((row) => path.endsWith(row.hash)));
  });
  const rows = await loadHistory(sender);
  assert.equal(max, 4);
  assert.equal(rows.length, 8);
  assert.ok(rows.every((row) => row.sender === sender));
  assert.ok(rows.some((row) => row.hash === failed.hash && row.status === 'failed'));
  assert.equal(rows.filter((row) => row.status === 'confirmed').length, 7);
});

test('lookup fails closed on a substituted local hash and reports unknown only on 404', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(paid));
  await assert.rejects(lookupBatch(missing), /different transaction hash/);
  request.mock.mockImplementation(async () => Response.json({}, { status: 404 }));
  assert.deepEqual(await lookupBatch(missing), { hash: missing, status: 'unknown' });
  request.mock.mockImplementation(async () => Response.json(failed));
  assert.equal((await lookupBatch(failed.hash)).status, 'failed');
});
