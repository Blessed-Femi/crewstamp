import { Keypair, Networks, StrKey, Transaction } from '@stellar/stellar-sdk/base';
import varial from '@stellar/varial-sdk';
import { hashOf, loadAccount } from './stellar.ts';

export type Wallet = { address: string; balance: bigint };

type Extension = Pick<
  typeof varial,
  'getAddress' | 'getNetwork' | 'isConnected' | 'requestAccess' | 'signTransaction'
>;

// Some extension requests never settle if the popup disappears.
async function request<T extends { error?: { code?: number } }>(
  promise: Promise<T>,
  timeout = 10_000,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Varial timed out. Unlock the extension and try again.')),
          timeout,
        );
      }),
    ]);
    if (response.error?.code === -4) throw new Error('You declined the request in Varial.');
    if (response.error)
      throw new Error('Varial could not complete this request. Unlock it and reconnect.');
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function currentAddress(api: Extension) {
  const { address } = await request(api.getAddress());
  if (!StrKey.isValidEd25519PublicKey(address))
    throw new Error('Unlock Varial and reconnect a Stellar G account.');
  const { networkPassphrase } = await request(api.getNetwork());
  if (networkPassphrase !== Networks.TESTNET)
    throw new Error('Switch Varial to Stellar Testnet and try again.');
  return address;
}

export async function refreshWallet(api: Extension = varial): Promise<Wallet> {
  const address = await currentAddress(api);
  const account = await loadAccount(address);
  if (!account)
    throw new Error('This Testnet account is inactive. Fund it with Friendbot and reconnect.');
  return { address, balance: account.balance };
}

export async function connectWallet(api: Extension = varial): Promise<Wallet> {
  if (!(await api.isConnected()).isConnected)
    throw new Error(
      'Varial was not detected. Install or enable its browser extension and reload this page.',
    );
  const { address } = await request(api.requestAccess(), 90_000);
  if (!address) throw new Error('Approve the connection in Varial to continue.');
  const wallet = await refreshWallet(api);
  if (wallet.address !== address) throw new Error('The selected account changed. Connect again.');
  return wallet;
}

export async function disconnectWallet() {
  // Older Freighter versions cannot revoke access via the SDK.
  try {
    return !(await varial.disconnect()).error;
  } catch {
    return false;
  }
}

export async function signWithWallet(
  tx: Transaction,
  wallet: Wallet,
  api: Extension = varial,
): Promise<Transaction> {
  if (
    tx.networkPassphrase !== Networks.TESTNET ||
    tx.source !== wallet.address ||
    tx.signatures.length
  )
    throw new Error('Expected an unsigned Testnet payout from your connected wallet.');
  if ((await currentAddress(api)) !== wallet.address)
    throw new Error('The active Varial account changed. Reconnect and review the payout again.');

  const { signedTxXdr, signerAddress } = await request(
    api.signTransaction(tx.toXDR(), {
      networkPassphrase: Networks.TESTNET,
      address: wallet.address,
    }),
    120_000,
  );

  if (!signedTxXdr) throw new Error('Varial did not sign the payout.');
  let signed: Transaction;
  try {
    signed = new Transaction(signedTxXdr, Networks.TESTNET);
  } catch {
    throw new Error('Varial returned an unreadable transaction.');
  }
  // Recompute the hash with the Testnet passphrase and check the actual signature.
  if (hashOf(tx) !== hashOf(signed))
    throw new Error('The signed payout differs from the one you reviewed.');
  if (
    (signerAddress && signerAddress !== wallet.address) ||
    signed.signatures.length !== 1 ||
    !Keypair.fromPublicKey(wallet.address).verify(signed.hash(), signed.signatures[0].signature)
  )
    throw new Error('Could not verify the connected account’s signature.');
  return signed;
}
