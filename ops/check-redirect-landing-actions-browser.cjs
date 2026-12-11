'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require(process.argv[2] || 'playwright');

const origin = 'https://kit.chcbz.net';
const landing = origin + '/redirect-desk/';
const scope = origin + '/redirect-desk/sample-review.html?via=kit-redirect-desk#review-scope';

(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    for (const viewport of [{width:320,height:568},{width:360,height:640},{width:1280,height:800}]) {
      const context = await browser.newContext({viewport, javaScriptEnabled:false});
      await context.route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET' || url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
        if (process.argv[4] && url.href === landing) {
          return route.fulfill({contentType:'text/html; charset=utf-8',body:await fs.readFile(process.argv[4])});
        }
        return route.continue();
      });
      const page = await context.newPage();
      assert.equal((await page.goto(landing)).status(), 200);
      const free = page.getByRole('link', {name:'Check a CSV for free →', exact:true});
      const review = page.getByRole('link', {name:'Preview the optional $19 review →', exact:true});
      const positions = {};
      for (const [name, link] of [['free',free],['review',review]]) {
        const box = await link.boundingBox();
        assert.ok(box && box.y >= 0 && box.y + box.height <= viewport.height, JSON.stringify({viewport,name,box}));
        assert.ok(box.x >= 0 && box.x + box.width <= viewport.width, JSON.stringify({viewport,box}));
        positions[name] = Math.round(box.y);
      }
      await free.focus();
      await page.keyboard.press('Enter');
      await page.waitForURL(origin + '/redirect-desk/check.html');
      await page.goBack();
      await review.focus();
      await page.keyboard.press('Enter');
      await page.waitForURL(scope);
      assert.equal(await page.locator('#review-scope').count(), 1);
      const inquiry = page.locator('#review-scope a[href="/inquire/?tool=redirect-desk"]');
      assert.equal(await inquiry.count(), 1);
      console.log(viewport, positions);
      await context.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
