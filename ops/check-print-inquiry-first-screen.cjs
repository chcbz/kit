'use strict';
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {chromium} = require(process.argv[2] || 'playwright');
const site = 'https://kit.chcbz.net';
const sample = '/print-size-check/collection-guide-sample.html';

(async () => {
  const replacement = process.argv[4] ? await readFile(process.argv[4]) : null;
  const browser = await chromium.launch({executablePath:process.argv[3]});
  try {
    for (const javaScriptEnabled of [true, false]) {
      const context = await browser.newContext({javaScriptEnabled, viewport:{width:320,height:568}});
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (route.request().method() !== 'GET' || url.origin !== site || url.pathname.startsWith('/api/')) return route.abort();
        if (replacement && url.pathname === '/inquire/') return route.fulfill({body:replacement,contentType:'text/html'});
        return route.continue();
      });
      try {
        const page = await context.newPage();
        for (const [anchor, label] of [
          ['#scope', 'Ask about the US$15 collection guide'],
          ['#worksheet-brief', 'Ask about the US$15 guide without a CSV'],
        ]) {
          await page.goto('about:blank');
          assert.equal((await page.goto(site + sample + anchor)).status(), 200);
          await page.getByRole('link',{name:label,exact:true}).press('Enter');
          await page.waitForURL(site + '/inquire/?tool=print-size-check');
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
          assert.equal(await page.locator('[name=note]').inputValue(), '');
          assert.equal(await page.locator('[name=consent]').isChecked(), false);
          if (!javaScriptEnabled) {
            assert.match(await page.locator('noscript details').first().innerText(), /Print Size Check, US\$15/);
            await page.locator('[name=tool]').selectOption('print-size-check');
            assert.ok(await page.getByRole('radio',{name:'Ask about a paid pilot'}).isVisible());
            continue;
          }
          assert.equal(await page.locator('[name=tool]').inputValue(), 'print-size-check');
          const summary = page.locator('#offer-summary');
          assert.match(await summary.innerText(), /US\$15.*10 artworks/);
          const {y,height} = await summary.boundingBox();
          assert.ok(y >= 0 && y + height <= 568, 'full scope is visible on arrival without scrolling');
          assert.equal(await page.locator('#staging-pilot-route').evaluate(el=>el.hidden),true,'staging QA must not compete with the selected print offer');
        }
        if (javaScriptEnabled) {
          for (const [choice, path] of [['size-only','/print-size-check/'],['over-limit',sample+'#worksheet-brief']]) {
            await page.locator('[name=note]').fill('Fictional draft');
            await page.locator('#print-need').selectOption(choice);
            assert.equal(await page.locator('#submit').isVisible(), false);
            const [free] = await Promise.all([page.waitForEvent('popup'), page.locator('#print-fit-link').press('Enter')]);
            await free.waitForURL(site + path);
            await free.close();
            await page.locator('#print-need').selectOption('ready');
            assert.equal(await page.locator('[name=note]').inputValue(), 'Fictional draft');
            assert.ok(await page.locator('#submit').isVisible());
          }
        }
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
  console.log('Print inquiry at 320px: selected scope above the fold, paid/free paths and native fallback intact; no submission.');
})().catch(error => { console.error(error); process.exitCode = 1; });
