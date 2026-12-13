'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.argv[2]);
const stage = process.argv.find(x => x.startsWith('--stage='))?.slice(8);
const origin = 'https://kit.chcbz.net';
const tsv = '/collections/commerce/csv-duplicate-header-case.html#pandas-literal-tsv-header';
const invoice = '/collections/print/pdf-column-reading-order-proof.html#invoice-amount-readback';
const choices = [
  [tsv, 'Pandas TSV header NA and NULL become duplicate names', 'pandas TSV 表头 NA 和 NULL 变成重复列名'],
  [invoice, 'Invoice total matches but line amounts are wrong', '发票总额一致但明细金额错误'],
];
const unrelated = ['pandas TSV parser', 'pandas CSV data rows NA and NULL become duplicate names',
  'pandas TSV header duplicate name', 'invoice amount calculator', 'invoice total does not match line amounts',
  '发票总额不一致 明细金额错误', 'https://example.test/pandas-tsv-header-duplicate-na'];

(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    const context = await browser.newContext({viewport:{width:320,height:640}});
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
      if (!stage) return route.continue();
      const name = url.pathname.endsWith('/') ? url.pathname+'index.html' : url.pathname;
      if (!/^(?:\/(?:[a-z-]+\/)*[a-z-]+\.html|\/portal-assets\/[a-z-]+\.(?:js|css|json))$/.test(name)) return route.abort();
      const type = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
      return route.fulfill({path:path.join(stage,name),contentType:type[path.extname(name)]});
    });
    const page = await context.newPage();
    let positives = 0, negatives = 0, missing = 0;
    for (const [dir, language] of [['/',1], ['/zh/',2], ['/collections/commerce/',1], ['/zh/collections/commerce/',2]]) {
      await context.setOffline(false);
      assert.equal((await page.goto(origin+dir)).status(), 200);
      const search = page.getByRole('searchbox');
      await search.waitFor();
      await context.setOffline(true);
      for (const [href,...phrases] of choices) {
        await search.fill(phrases[language-1]);
        const n = await page.locator('#related-worked-guides a[href="'+href+'"]:visible').count();
        if (n !== 1 && process.argv.includes('--baseline')) ++missing;
        else assert.equal(n, 1, dir+' '+phrases[language-1]);
        ++positives;
      }
      for (const phrase of unrelated) {
        await search.fill(phrase);
        for (const [href] of choices) {
          assert.equal(await page.locator('#related-worked-guides a[href="'+href+'"]:visible').count(), 0, dir+' '+phrase);
        }
        ++negatives;
      }
    }
    if (!process.argv.includes('--baseline')) {
      await context.setOffline(false);
      for (const dir of ['/collections/commerce/', '/zh/collections/commerce/']) {
        await page.goto(origin+dir);
        for (const [href] of choices) {
          const link = page.locator('#examples a[href="'+href+'"]');
          assert.equal(await link.count(),1);
          await link.press('Enter');
          await page.waitForURL(origin+href);
          assert.equal(await page.locator('[id="'+new URL(origin+href).hash.slice(1)+'"]').count(), 1);
          await page.goBack();
        }
      }
    }
    console.log(JSON.stringify({positives, negatives, missing}));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
