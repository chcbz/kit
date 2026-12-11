'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require(process.argv[2] || 'playwright');
const origin = 'https://kit.chcbz.net';
const guide = origin + '/collections/commerce/spreadsheet-export-readback.html';
const tool = origin + '/tools/csv-bank-date-order-preflight/';
const targets = ['csv-locale-before-type-inference', 'php-csv-trailing-backslash', 'csv-repeated-header-row'];
const header = 'source_record,start_line,end_line,level,issue\r\n';
const warning = '2,2,2,warning,ambiguous_day_month\r\n';

(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    const context = await browser.newContext({viewport: {width: 360, height: 640}});
    await context.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', {value: '1'}));
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() !== 'GET' || url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
      if (process.argv[4] && url.href === guide) {
        return route.fulfill({contentType: 'text/html; charset=utf-8', body: await fs.readFile(process.argv[4])});
      }
      return route.continue();
    });
    const page = await context.newPage();
    assert.equal((await page.goto(guide)).status(), 200);
    const nav = page.getByRole('navigation', {name: 'Jump to a CSV symptom'});
    assert.equal(await nav.getByRole('link').count(), targets.length);
    for (const target of targets) {
      const link = nav.locator('a[href="#' + target + '"]');
      await link.focus();
      await page.keyboard.press('Enter');
      await page.waitForURL(guide + '#' + target);
      assert.equal(await page.locator('#' + target).count(), 1);
    }
    const start = nav.locator('a[href="#' + targets[0] + '"]');
    await start.focus();
    await page.keyboard.press('Enter');
    const pending = page.waitForEvent('download');
    await page.getByRole('link', {name: 'Download the two-row fictional Spanish-format source'}).click();
    const sample = await fs.readFile(await (await pending).path(), 'utf8');
    await page.getByRole('link', {name: 'local date-order checker', exact: true}).click();
    await page.waitForURL(tool + '#input-heading');
    await page.locator('#tool-run').waitFor();
    await page.locator('#tool-run:enabled').waitFor();
    await context.setOffline(true);
    await page.locator('#f-data').fill(sample);
    await page.locator('#f-column').fill('Due date');
    await page.locator('#f-delimiter').selectOption('semicolon');
    for (const [format, extra] of [['dmy', ''], ['mdy', '3,3,3,error,opposite_order_only\r\n']]) {
      await page.locator('#f-format').selectOption(format);
      await page.locator('#tool-run').click();
      const report = page.waitForEvent('download');
      await page.locator('#tool-review-csv').click();
      assert.equal(await fs.readFile(await (await report).path(), 'utf8'), header + warning + extra);
    }
    console.log('3 keyboard deep links; downloadable CSV retested in both date orders offline');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
