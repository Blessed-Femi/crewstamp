// node --import tsx scripts/browser-wallet.mjs --send (after npm run build)
// The Varial extension bridge is simulated. The SDK, payments and Testnet ledger are live.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { Keypair, Networks, Transaction } from '@stellar/stellar-sdk/base';
import { fund, hashOf, loadAccount } from '../src/stellar.ts';
import { parseAmount } from '../src/payroll.ts';

const server = await preview({ preview: { host: '127.0.0.1', port: 4189, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  await page.goto(server.resolvedUrls.local[0]);
  await click('Connect wallet');
  await click('Connect with Varial');
  await page.getByText(/Varial was not detected/).waitFor();
  console.log('Missing extension handled.');

  if (process.argv.includes('--send')) {
    // Keep the disposable signing key in Node, outside the browser.
    const key = Keypair.random();
    const address = key.publicKey();
    const { balance } = await fund(key);
    let hash;
    await page.exposeFunction('signTestPayout', (xdr) => {
      const tx = new Transaction(xdr, Networks.TESTNET);
      assert.equal(tx.source, address);
      assert.equal(hash, undefined);
      hash = hashOf(tx);
      tx.sign(key);
      return tx.toXDR();
    });
    await page.evaluate(
      ({ address, networkPassphrase }) => {
        window.addEventListener('message', async ({ data }) => {
          if (data?.source !== 'FREIGHTER_EXTERNAL_MSG_REQUEST') return;
          const reply = {
            source: 'FREIGHTER_EXTERNAL_MSG_RESPONSE',
            messagedId: data.messageId,
            isConnected: true,
            publicKey: address,
            networkDetails: { network: 'TESTNET', networkPassphrase },
          };
          if (
            data.type === 'SUBMIT_TRANSACTION' &&
            data.accountToSign === address &&
            data.networkPassphrase === networkPassphrase
          ) {
            reply.signedTransaction = await window.signTestPayout(data.transactionXdr);
            reply.signerAddress = address;
          }
          window.postMessage(reply, location.origin);
        });
      },
      { address, networkPassphrase: Networks.TESTNET },
    );

    const readBalance = async () =>
      parseAmount(
        (await page.locator('.wallet-card strong').innerText()).replaceAll(',', '').split(' ')[0],
      );
    await click('Connect with Varial');
    assert.equal(await readBalance(), balance);
    await click('Close');
    await click('Review payout');
    await click('Send 250.00 XLM');
    const outcome = page.locator('.verified, dialog [role=alert]').first();
    await outcome.waitFor({ timeout: 120_000 });
    assert.equal(await outcome.textContent(), 'Payout verified');
    assert.equal(new URL(page.url()).hash, '#/receipts/' + hash);
    console.log('Verified payout with simulated Varial:', hash);

    await click('Manage wallet');
    await click('Refresh balance');
    await page.getByRole('button', { name: 'Disconnect wallet' }).waitFor();
    const updated = await readBalance();
    assert.equal(updated, (await loadAccount(address)).balance);
    assert.ok(updated < balance - 250n * 10_000_000n);
    await click('Close');

    // Prove wallet history works without any saved transaction hashes.
    await page.evaluate(() => localStorage.clear());
    await page.getByRole('link', { name: 'History', exact: true }).click();
    const row = page.locator('a.batch-row[href="#/receipts/' + hash + '"]');
    await row.getByText('Confirmed', { exact: true }).waitFor();
    await row.getByText('250.00 XLM', { exact: true }).waitFor();
    await click('Manage wallet');
    await click('Disconnect wallet');
    await page.getByRole('button', { name: 'Connect wallet', exact: true }).waitFor();
    console.log('Balance, wallet ledger history and disconnect verified.');
  }
} finally {
  await browser?.close();
  server.httpServer.close();
}
