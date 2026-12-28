import test from 'node:test';
import assert from 'node:assert/strict';
import { Account, Keypair, Networks, Transaction } from '@stellar/stellar-sdk/base';
import { connectWallet, refreshWallet, signWithWallet } from '../src/wallet.ts';
import { buildPayout, hashOf } from '../src/stellar.ts';
import examples from '../src/examples.json' with { type: 'json' };

const key = Keypair.random();
const address = key.publicKey();
const wallet = { address, balance: 123_4567890n };
const payout = () => buildPayout(new Account(address, '13'), examples.recipients, 'Design sprint');

function extension() {
  return {
    isConnected: async () => ({ isConnected: true }),
    getNetwork: async () => ({ network: 'TESTNET', networkPassphrase: Networks.TESTNET }),
    getAddress: async () => ({ address }),
    requestAccess: async () => ({ address }),
    signTransaction: async (
      xdr: string,
      opts?: { address?: string; networkPassphrase?: string },
    ) => {
      assert.equal(opts?.address, address);
      assert.equal(opts?.networkPassphrase, Networks.TESTNET);
      const tx = new Transaction(xdr, Networks.TESTNET);
      tx.sign(key);
      return { signedTxXdr: tx.toXDR(), signerAddress: address };
    },
  };
}

test('connect and refresh load Testnet XLM in stroops from Horizon', async (t) => {
  const api = extension();
  const request = t.mock.method(globalThis, 'fetch', async (url: string) => {
    assert.equal(url, 'https://horizon-testnet.stellar.org/accounts/' + address);
    return Response.json({
      sequence: '13',
      balances: [{ asset_type: 'native', balance: '123.4567890' }],
    });
  });
  assert.deepEqual(await connectWallet(api), wallet);
  assert.deepEqual(await refreshWallet(api), wallet);
  assert.equal(request.mock.callCount(), 2);
});

test('a missing extension, declined request or inactive account gives useful guidance', async (t) => {
  await assert.rejects(
    connectWallet({ ...extension(), isConnected: async () => ({ isConnected: false }) }),
    /not detected/,
  );
  await assert.rejects(
    connectWallet({
      ...extension(),
      requestAccess: async () => ({ address: '', error: { code: -4, message: 'denied' } }),
    }),
    /declined/,
  );
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  await assert.rejects(connectWallet(extension()), /Friendbot/);
});

test('wallet signs exactly the reviewed Testnet payout', async () => {
  const tx = payout();
  const signed = await signWithWallet(tx, wallet, extension());
  assert.equal(hashOf(signed), hashOf(tx));
  assert.equal(tx.signatures.length, 0);
  assert.equal(signed.signatures.length, 1);
  assert.ok(key.verify(signed.hash(), signed.signatures[0].signature));
});

test('wrong network or changed account stops signing before calling Varial', async (t) => {
  const tx = payout();
  const api = extension();
  const sign = t.mock.method(api, 'signTransaction');
  const mainnet = {
    ...api,
    getNetwork: async () => ({ network: 'PUBLIC', networkPassphrase: Networks.PUBLIC }),
  };
  await assert.rejects(connectWallet(mainnet), /Testnet/);
  await assert.rejects(signWithWallet(tx, wallet, mainnet), /Testnet/);
  await assert.rejects(
    signWithWallet(tx, wallet, {
      ...api,
      getAddress: async () => ({ address: Keypair.random().publicKey() }),
    }),
    /account changed/,
  );
  await assert.rejects(
    signWithWallet(new Transaction(tx.toXDR(), Networks.PUBLIC), wallet, api),
    /Testnet/,
  );
  assert.equal(sign.mock.callCount(), 0);
});

test('a missing or invalid wallet signature and a substituted payout are rejected', async () => {
  const tx = payout();
  const withResponse = (signedTxXdr: string) => ({
    ...extension(),
    signTransaction: async () => ({ signerAddress: address, signedTxXdr }),
  });
  await assert.rejects(signWithWallet(tx, wallet, withResponse('')), /did not sign/);
  await assert.rejects(signWithWallet(tx, wallet, withResponse(tx.toXDR())), /signature/);
  const forged = new Transaction(tx.toXDR(), Networks.TESTNET);
  forged.sign(Keypair.random());
  await assert.rejects(signWithWallet(tx, wallet, withResponse(forged.toXDR())), /signature/);
  const other = buildPayout(new Account(address, '13'), examples.recipients, 'Different memo');
  other.sign(key);
  await assert.rejects(signWithWallet(tx, wallet, withResponse(other.toXDR())), /differs/);
});
