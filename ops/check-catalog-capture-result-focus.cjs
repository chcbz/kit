'use strict';
const assert = require('node:assert/strict');
const {chromium} = require(process.argv[2] || 'playwright');
const origin = 'https://kit.chcbz.net';
const url = origin + '/tools/catalog-capture-product-link-review/';
const capture = 'product_name,price,product_url\nCup,USD 12.00,https://store.example/cup';

(async () => {
  const browser = await chromium.launch({executablePath:process.argv[3]});
  try {
    const context = await browser.newContext({viewport:{width:320,height:568}});
    await context.route('**/*', route => {
      const req = route.request();
      return req.method() === 'GET' && new URL(req.url()).origin === origin ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    assert.equal((await page.goto(url)).status(), 200);
    const run = page.locator('#tool-run');
    const report = page.locator('#tool-result');
    const output = page.locator('#tool-output');
    const reference = page.locator('#f-reference');
    const source = page.locator('#f-src');
    const active = () => page.evaluate(() => document.activeElement.id);
    await context.setOffline(true);
    await source.fill(capture);
    await reference.fill(capture.replace('12.00','11.00'));
    await run.press('Enter');
    assert.match(await output.inputValue(), /Capture line 2 \/ reference line 2: displayed price differs/);
    assert.equal(await active(), 'tool-result');
    assert.equal(await report.getAttribute('aria-label'), 'Catalog capture review results');
    await page.waitForFunction(() => {
      const box = document.querySelector('#tool-output').getBoundingClientRect();
      return box.y >= 0 && box.bottom <= innerHeight;
    });
    await page.keyboard.press('Tab');
    assert.equal(await active(), 'tool-output');

    await reference.fill('wrong,invalid\nA,B');
    await run.press('Enter');
    assert.equal(await report.isHidden(), true);
    assert.equal(await active(), 'tool-run');
    assert.match(await page.locator('#tool-status').innerText(), /Reference CSV.*(header|column)/i);

    await source.fill('');
    await reference.fill('');
    await page.locator('#catalog-capture-csv').setInputFiles({
      name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from(capture)
    });
    await page.waitForFunction(text => document.querySelector('#f-src').value === text, capture);
    await run.press('Enter');
    assert.equal(await active(), 'tool-result');
    assert.match(await output.inputValue(), /Product rows: 1/);

    await context.setOffline(false);
    await page.goto('about:blank');
    await page.goto(url + '#example');
    assert.match(await source.inputValue(), /Blue mug/);
    assert.ok(await report.isHidden());
    await page.locator('#tool-form').evaluate(form => {
      form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
    });
    await report.waitFor();
    assert.notEqual(await active(), 'tool-result', 'a synthetic submit must not move focus to results');
  } finally {
    await browser.close();
  }
  console.log('320px: offline paste, invalid input and file success; the report is focused only on manual success.');
})().catch(error => { console.error(error); process.exitCode = 1; });
