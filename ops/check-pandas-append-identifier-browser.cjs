'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require(process.argv[2] || 'playwright');
const origin = 'https://kit.chcbz.net';
const tool = origin + '/tools/csv-identifier-roundtrip-review/';
const header = 'before_record,before_start_line,before_end_line,after_record,after_start_line,after_end_line,issue\r\n';
const normalizedOnlyAfter = ',,,3,3,3,only_after\r\n';

(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    const context = await browser.newContext({viewport:{width:360,height:640}});
    await context.addInitScript(() => {
      Object.defineProperty(navigator,'doNotTrack',{value:'1'});
      window.measuredRuns = 0;
      document.addEventListener('DOMContentLoaded', () =>
        document.querySelector('main').addEventListener('kit:real-tool-run', () => window.measuredRuns++));
    });
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() !== 'GET' || url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
      const stage = process.argv[4];
      if (stage && url.href === tool) {
        return route.fulfill({contentType:'text/html; charset=utf-8',body:await fs.readFile(path.join(stage,'tools/csv-identifier-roundtrip-review/index.html'))});
      }
      if (stage && /^\/portal-assets\/kit-free-csv-delivery-handoff-[a-f0-9]+\.js$/.test(url.pathname)) {
        return route.fulfill({contentType:'text/javascript; charset=utf-8',body:await fs.readFile(path.join(stage,url.pathname))});
      }
      return route.continue();
    });
    const page = await context.newPage();
    assert.equal((await page.goto(tool+'#pandas-append-identifiers')).status(),200);
    const scope = page.locator('#pandas-append-identifiers');
    await scope.getByRole('button',{name:'Run the default pandas rewrite'}).waitFor();
    await scope.locator('button:enabled').first().waitFor();
    await context.setOffline(true);
    for (const [label, expectedChange] of [
      ['Run the default pandas rewrite','2,2,2,2,2,2,leading_zero_loss\r\n'],
      ['Run the text-preserving rewrite','']
    ]) {
      await scope.getByRole('button',{name:label,exact:true}).focus();
      await page.keyboard.press('Enter');
      const output = await page.locator('#tool-output').inputValue();
      assert.match(output,/Exact unique key pairs: 1/);
      assert.equal(output.includes('Leading zeros removed'),!!expectedChange);
      const download = page.waitForEvent('download');
      await page.locator('#tool-review-csv').click();
      const result = await download;
      assert.match(result.suggestedFilename(),/-example-findings\.csv$/);
      assert.equal(await fs.readFile(await result.path(),'utf8'),header+expectedChange+normalizedOnlyAfter);
      assert.equal(await page.evaluate(()=>window.measuredRuns),0);
    }
    await page.locator('#f-before').fill('key\tcode\tnote\nR\t014\tPRIVATE CONTROL');
    await page.locator('#f-after').fill('key\tcode\tnote\nR\t14\tPRIVATE CONTROL');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),/Leading zeros removed/);
    assert.equal(await page.evaluate(()=>window.measuredRuns),1);
    console.log('Both offline pandas controls: expected position CSVs and zero run events; independent input emits one local event');
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error);process.exitCode=1;});
