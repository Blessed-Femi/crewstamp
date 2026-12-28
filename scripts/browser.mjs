import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const server = await preview({ preview: { host: '127.0.0.1', port: 4187, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  await mkdir('screenshots', { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1366, height: 930 } });
  page.on('pageerror', console.error);
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text());
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  await page.goto(server.resolvedUrls.local[0]);
  await button('Review payout').waitFor({ timeout: 8000 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'screenshots/desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'screenshots/mobile.png', fullPage: true });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await button('Clear all').click();
  await button('Import CSV').click();
  await page.locator('input[type=file]').setInputFiles('public/sample.csv');
  await button('Import 3 recipients').click();
  const amount = page.getByLabel('Amount for Tunde Bello');
  await amount.fill('0');
  assert(await button('Review payout').isDisabled());
  await amount.fill('80');
  await button('Review payout').click();
  await page.getByRole('dialog').getByText('Amara Okafor').waitFor();
  if (process.argv.includes('--send')) {
    await button('Send 250.00 XLM').click();
    await page.locator('.verified, dialog [role=alert]').first().waitFor({ timeout: 150000 });
    console.log(await page.locator('.verified, dialog [role=alert]').first().textContent());
    assert(await page.locator('.verified').isVisible());
    console.log('Browser payout:', page.url());
    const other = await browser.newPage();
    await other.goto(page.url());
    await other.locator('.verified').waitFor();
    assert.equal(await other.locator('.proof h1').textContent(), '250.00 XLM');
    assert.equal(
      await other.locator('.proof h2 + .detail').first().getByText('125 XLM').count(),
      1,
    );
    await other.screenshot({ path: 'screenshots/receipt.png', fullPage: true });
  } else {
    await button('Close').click();
  }
  await page.getByRole('link', { name: 'Receipts', exact: true }).click();
  await page.getByRole('link', { name: /Design sprint/ }).click();
  await page.locator('.verified').waitFor();
  console.log('Verified example:', page.url());
} finally {
  await browser?.close();
  server.httpServer.close();
}
