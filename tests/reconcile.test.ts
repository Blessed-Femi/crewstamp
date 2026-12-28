import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcile, validReference } from '../src/reconcile.ts';
import {
  remember,
  referenceHashes,
  savedHashes,
  walletHashes,
  forgetRejected,
} from '../src/history.ts';
import { type BatchRecord } from '../src/ledger.ts';
import examples from '../src/examples.json' with { type: 'json' };
const [alice, bob, other] = examples.recipients;
const memo = 'Project 42';
function record(
  hash: string,
  amount: string,
  address = alice.address,
  sender = other.address,
): BatchRecord {
  return {
    hash,
    status: 'confirmed',
    receipt: {
      hash,
      sender,
      memo,
      ledger: 123,
      fee: '0.00001',
      createdAt: '2026-12-28T12:00:00Z',
      payments: [{ address, amount }],
    },
  };
}

test('a full repeat is a no-op and a new reference permits recurring payments', () => {
  const first = record('a', '125');
  const plan = reconcile([alice], memo, [first, first]);
  assert.equal(plan.total, 0n);
  assert.equal(plan.fee, 0n);
  assert.equal(plan.due.length, 0);
  assert.equal(plan.overpaid, false);
  assert.equal(reconcile([alice], 'Project 43', [first]).total, 1250000000n);
});

test('reconciliation sums partial payments and pays a final stroop exactly', () => {
  const plan = reconcile([alice, bob], memo, [
    record('a', '50.0000001'),
    record('b', '74.9999998'),
    record('c', '80', bob.address),
  ]);
  assert.deepEqual(plan.due, [{ ...alice, amount: '0.0000001' }]);
  assert.equal(plan.total, 1n);
  assert.equal(plan.fee, 100n);
});
test('excess payments and missing destinations are surfaced', () => {
  const plan = reconcile([alice], memo, [record('a', '126'), record('b', '10', bob.address)]);
  assert.ok(plan.overpaid);
  assert.deepEqual(plan.omitted, [bob.address]);
});
test('unknown outcomes block payment while failed and unrelated senders do not reduce balances', () => {
  assert.throws(
    () => reconcile([alice], memo, [{ hash: 'x', status: 'unknown' }]),
    /unknown outcome/,
  );
  const plan = reconcile(
    [alice],
    memo,
    [{ ...record('a', '80'), status: 'failed' }, record('b', '50', alice.address, bob.address)],
    other.address,
  );
  assert.equal(plan.total, 1250000000n);
});

test('the public reference must fit in 28 UTF-8 bytes without ambiguous whitespace', () => {
  assert.ok(validReference('🌴'.repeat(7)));
  for (const value of ['', ' abc', 'abc ', 'one\ntwo', '🌴'.repeat(8)])
    assert.equal(validReference(value), false);
});

test('saved references stay separate for demo and wallet, including after a rejected send', () => {
  const storage = new Map<string, string>();
  const key = 'crewstamp:testnet:hashes';
  storage.set(key, JSON.stringify(['1'.repeat(64)]));
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => storage.get(k),
      setItem: (k: string, v: string) => storage.set(k, v),
    },
  });
  try {
    const hash = 'a'.repeat(64);
    remember(hash, alice.address, memo);
    remember('b'.repeat(64), undefined, memo);
    assert.deepEqual(referenceHashes(memo), ['b'.repeat(64)]);
    assert.deepEqual(savedHashes(), ['b'.repeat(64), '1'.repeat(64)]);
    assert.deepEqual(walletHashes(alice.address), [hash]);
    assert.deepEqual(referenceHashes(memo, bob.address), []);
    forgetRejected(hash, alice.address);
    assert.deepEqual(walletHashes(alice.address), []);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
