'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.argv[2]);
const origin = 'https://kit.chcbz.net';
const entry = '/tools/csv-import-header-collision-review/';
const navigationHelper = /^\/tools\/csv-import-header-collision-review\/(?:csv-header-review-navigation-v[123]\.js|csv-header-entry\.css)$/;
const runtimeAsset = /^\/portal-assets\/(tool\.css|csv-header-runner-[\da-f]{12}\.js|kit-(?:csv-header-runtime|free-csv-delivery-handoff)-[\da-f]{12}\.js)$/;
const stage = process.argv[4];

(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    for (const width of [320, 375]) {
      const page = await browser.newPage({viewport: {width, height: 568}});
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || route.request().method() !== 'GET' ||
          (url.pathname !== entry && !navigationHelper.test(url.pathname) && !runtimeAsset.test(url.pathname))) return route.abort();
        if (stage) return route.fulfill({
          path: path.join(stage, url.pathname, url.pathname === entry ? 'index.html' : ''),
          contentType: url.pathname === entry ? 'text/html' : url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript',
        });
        return route.continue();
      });
      assert.equal((await page.goto(origin+entry)).status(), 200);
      const active = () => page.evaluate(() => document.activeElement.id);
      const onScreen = async selector => {
        const box = await page.locator(selector).boundingBox();
        assert.ok(box && box.y >= 0 && box.y+box.height <= 568, selector+' clipped at '+width+'px: '+JSON.stringify(box));
      };
      await onScreen('#f-delimiter');
      await onScreen('#import-header-file');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      const status = text => page.waitForFunction(x => document.querySelector('#tool-status').textContent.includes(x), text);
      const file = page.locator('#import-header-file');
      const quickRun = page.locator('#csv-header-run-current');
      const report = page.locator('#tool-result');
      const output = page.locator('#tool-output');
      await page.getByRole('link', {name: 'Check my CSV or TSV', exact: true}).press('Enter');
      assert.equal(await active(), 'csv-local-input');
      await onScreen('#csv-header-run-current');
      await file.focus();
      await file.setInputFiles({name: 'fictional.csv', mimeType: 'text/csv', buffer: Buffer.from('id,name,name\n1,a,b')});
      await status('loaded locally');
      await page.keyboard.press('Tab');
      assert.equal(await active(), 'csv-header-run-current');
      await page.keyboard.press('Enter');
      assert.equal(await active(), 'tool-result');
      await onScreen('#tool-output');
      assert.match(await output.inputValue(), /Column 3: exact duplicate of column 2/);
      assert.doesNotMatch(await output.inputValue(), /Observed importer header/);
      await page.locator('#importer-readback summary').click();
      await page.locator('#f-observed').fill('id,name,name_2');
      assert.ok(await report.isHidden());
      await page.locator('#tool-run').press('Enter');
      assert.equal(await active(), 'tool-result');
      assert.match(await output.inputValue(), /Observed importer header: 3 columns; source: 3/);
      await page.locator('#f-data').fill('"unclosed');
      assert.ok(await report.isHidden());
      await quickRun.press('Enter');
      assert.equal(await active(), 'tool-status');
      assert.ok(await report.isHidden());
      await onScreen('#tool-status');
      assert.match(await page.locator('#tool-status').textContent(), /quote/i);
      await page.close();
    }
    console.log('320px and 375px: keyboard file entry, on-screen run and result, importer comparison, stale-result reset and visible parse error passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
