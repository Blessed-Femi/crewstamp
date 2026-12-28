import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdir, readFile } from 'node:fs/promises';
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
  for (const width of [320, 375, 441, 521, 781, 820, 961, 1061, 1200, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Page overflow at ' + width,
    );
  }
  await page.setViewportSize({ width: 390, height: 1600 });
  assert.equal(await page.locator('header').count(), 1);
  await page.screenshot({ path: 'screenshots/mobile.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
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
    await page.getByRole('link', { name: 'History', exact: true }).click();
    await page.locator('a.batch-row').first().waitFor();
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.screenshot({ path: 'screenshots/history.png', fullPage: true });
    const downloaded = page.waitForEvent('download');
    await button('Export CSV').click();
    const csv = await readFile(await (await downloaded).path(), 'utf8');
    assert.equal(csv.trim().split('\n').length, 4);
    assert(csv.includes('125'));
    await page.reload();
    await page.getByRole('link', { name: 'New payout', exact: true }).first().click();
    await button('Review payout').click();
    await page.getByText('Everyone is already paid.').waitFor();
    await button('Back to editor').click();
    await amount.fill('85');
    await button('Review payout').click();
    await button('Pay outstanding 5.00 XLM').waitFor();
    await page.screenshot({ path: 'screenshots/review.png' });
    await button('Pay outstanding 5.00 XLM').click();
    await page.locator('.verified').waitFor({ timeout: 120000 });
    assert.equal(await page.locator('.proof h1').textContent(), '5.00 XLM');
    console.log('Outstanding balance paid:', page.url());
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
