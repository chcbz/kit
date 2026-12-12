'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.argv[2] || 'playwright');
const root = path.resolve(process.argv[4] || 'public');
const origin = 'https://kit.chcbz.net';

(async () => {
  const browser = await chromium.launch({executablePath:process.argv[3]});
  try {
    const ctx = await browser.newContext({viewport:{width:360,height:640}});
    await ctx.addInitScript(() => Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || route.request().method() !== 'GET' || url.pathname.startsWith('/api/')) {
        return route.abort();
      }
      const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
      assert.ok(file.startsWith(root + path.sep));
      return route.fulfill({path:file});
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    const tool = slug => origin + '/tools/' + slug + '/';
    const output = () => page.locator('#tool-output').inputValue();
    const run = () => page.locator('#tool-run').press('Enter');
    const link = name => page.getByRole('link',{name,exact:true});
    const collision = tool('csv-import-header-collision-review');
    const repeat = tool('csv-repeated-header-row-review');
    const catalog = tool('catalog-capture-product-link-review');
    await page.goto(collision + '?via=kit-field-notes#report-tsv-example');
    await page.locator('#tool-run:enabled').waitFor();
    assert.equal(await page.locator('#f-delimiter').inputValue(),'tab');
    await ctx.setOffline(true);
    await run();
    assert.equal(await output(),'Columns: 4; findings: 0.');
    await page.locator('#f-matching').selectOption('trim-ascii');
    await run();
    assert.match(await output(),/findings: 1\.\nColumn 3:.*column 2\./);
    await ctx.setOffline(false);
    await link('repeated header row check').press('Enter');
    await page.waitForURL(repeat + '#f-delimiter');
    assert.equal(await page.locator('#f-data').inputValue(),'');
    await page.waitForFunction(() => {
      const sep=document.querySelector('#f-delimiter').getBoundingClientRect();
      const file=document.querySelector('#repeated-header-file').getBoundingClientRect();
      return sep.top >= -1 && sep.bottom < file.top && file.bottom <= innerHeight;
    });
    await ctx.setOffline(true);
    await page.locator('#f-delimiter').selectOption('tab');
    await page.locator('#repeated-header-file').setInputFiles({
      name:'joined.tsv', mimeType:'text/tab-separated-values', buffer:Buffer.from('a\tb\n1\t2\nb\ta\na\tb'),
    });
    await page.waitForFunction(() => document.querySelector('#f-data').value.includes('1'));
    await run();
    assert.match(await output(),/Header-like records: 2/);
    await ctx.setOffline(false);
    await page.goto(catalog);
    await link('Use your own CSV locally').press('Enter');
    await page.waitForURL(catalog + '#catalog-capture-csv');
    assert.equal(await page.locator('#f-src').inputValue(),'');
    assert.ok((await link('Add a reference file').boundingBox()).y < 640);
    await link('Add a reference file').press('Enter');
    await page.waitForURL(catalog + '#catalog-reference-csv');
    await link('Go to Run with the reference').press('Enter');
    await page.waitForURL(catalog + '#tool-run');
    await link('Load the fictional Medusa discussion files').press('Enter');
    await page.waitForFunction(() => document.querySelector('#f-src').value && document.querySelector('#f-reference').value);
    await ctx.setOffline(true);
    await run();
    assert.match(await output(),/displayed price differs/i);
    assert.match(await output(),/no one-to-one/i);
    console.log('Staged 360px CSV check: normalization, repeated-header import, catalog navigation and offline findings.');
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
