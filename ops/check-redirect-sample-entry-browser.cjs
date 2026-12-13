'use strict';
const assert = require('node:assert/strict');
const {chromium} = require(process.argv[2] || 'playwright');
const origin = 'https://kit.chcbz.net';
const sample = origin + '/redirect-desk/sample-review.html';
(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    const context = await browser.newContext({viewport: {width: 360, height: 640}});
    const p = await context.newPage();
    const blockedPosts = [];
    await context.route('**/*', r => {
      const req = r.request(), url = new URL(req.url());
      if (req.method() !== 'GET') blockedPosts.push(url.pathname);
      if (url.origin !== origin || url.pathname.startsWith('/api/') || req.method() !== 'GET') return r.abort();
      if (process.argv[4] && url.href === sample) return r.fulfill({path: process.argv[4], contentType: 'text/html'});
      return r.continue();
    });
    for (const [width,height] of [[320,568],[360,640]]) {
      await p.setViewportSize({width,height});
      await p.goto(sample + '#review-delivery-preview');
      const preview = p.locator('#review-delivery-preview');
      assert.match(await preview.innerText(), /US\$19 manual file review.*browser checker is free/s);
      const limits = preview.getByRole('link', {name:'Check the limits and inquiry options'});
      const box = await limits.boundingBox();
      assert.ok(box && box.y >= 0 && box.y + box.height <= height, 'shared preview must show how to reach the offer');
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
      await limits.press('Enter');
      await p.waitForURL(sample + '#review-scope');
      assert.match(await p.locator('#redirect-review-scope').innerText(), /500 data records and 20 flagged records/);
      await p.goto(sample + '#review-delivery-preview');
      const direct = preview.getByRole('link', {name:'Ask about the US$19 file review',exact:true});
      const directBox = await direct.boundingBox();
      assert.ok(directBox && directBox.y >= 0 && directBox.y + directBox.height <= height, 'direct inquiry must be visible at the shared anchor');
      const free = preview.getByRole('link', {name:'Run the free checker first',exact:true});
      assert.equal(await free.getAttribute('href'), 'check.html?via=kit-redirect-review#input-title');
      const freeBox = await free.boundingBox();
      assert.ok(freeBox && freeBox.y >= 0 && freeBox.y + freeBox.height <= height, 'free checker must remain visible at the shared anchor');
      await direct.press('Enter');
      await p.waitForURL(origin + '/inquire/?tool=redirect-desk');
      assert.equal(await p.locator('#inquiry-tool').inputValue(), 'redirect-desk');
      assert.equal(await p.locator('input[name=consent]').isChecked(), false);
      assert.equal(await p.locator('textarea[name=note]').inputValue(), '');
    }
    const links = [
      ['Ask about the US$19 review', '/inquire/?tool=redirect-desk'],
      ['Run the free checker first', '/redirect-desk/check.html?via=kit-redirect-review#input-title'],
      ['Ask for a custom quote', '/inquire/?tool=redirect-desk&purpose=custom-quote'],
    ];
    for (const [width,height] of [[320,568],[360,640]]) {
      await p.setViewportSize({width,height});
      const positions = [];
      for (const [name, destination] of links) {
        await p.goto(sample + '#review-scope');
        const choices = p.getByRole('list', {name: 'Choose your next step'});
        const link = choices.getByRole('link', {name, exact: true});
        const box = await link.boundingBox();
        assert.ok(box && box.y >= 0 && box.y + box.height <= height, name + ' must be visible at the scope anchor at '+width+'×'+height+' '+JSON.stringify(box));
        positions.push(Math.round(box.y));
        assert.equal(await link.getAttribute('href').then(h => new URL(h, sample).href.slice(origin.length)), destination);
        assert.equal(await p.locator('#review-delivery-preview').count(), 1);
        await link.press('Enter');
        await p.waitForURL(origin + destination);
        if (destination.startsWith('/inquire/')) {
          assert.equal(await p.locator('#inquiry-tool').inputValue(), 'redirect-desk');
          assert.equal(await p.locator('input[name=consent]').isChecked(), false);
          assert.equal(await p.locator('textarea[name=note]').inputValue(), '');
        }
      }
      console.log(width+'×'+height+': three scoped actions are visible and route by keyboard at y=' + positions.join(',') + '.');
    }
    assert.deepEqual(blockedPosts, []);
  } finally {
    await browser.close();
  }
})().catch(e => {console.error(e); process.exitCode = 1;});
