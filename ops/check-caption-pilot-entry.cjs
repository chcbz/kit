'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {chromium} = require(process.argv[2] || 'playwright');
const site = 'https://kit.chcbz.net';
const path = '/caption-preflight/checklist-sample.html';
const staged = process.argv[4] && readFileSync(process.argv[4]);
const expected = [
  ['/inquire/?tool=caption-preflight', /US\$19 checklist/],
  ['/caption-preflight/', /free SRT checker/],
  ['#shorts-portrait-sidecar', /free MP4 \+ SRT handoff/],
];

(async () => {
  const browser = await chromium.launch({executablePath:process.argv[3]});
  try {
    for (const viewport of [{width:320,height:568},{width:360,height:640}]) {
      const page = await browser.newPage({viewport,javaScriptEnabled:false,serviceWorkers:'block'});
      page.setDefaultTimeout(10000);
      await page.route('**/*', route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== site || req.method() !== 'GET' || url.pathname.startsWith('/api/')) return route.abort();
        if (staged && url.pathname === path) return route.fulfill({contentType:'text/html; charset=utf-8',body:staged});
        return route.continue();
      });
      for (const via of ['', '?via=kit-caption-results']) {
        await page.goto(site + path + via + '#checklist-pilot');
        const menu = page.getByRole('list',{name:'Choose your next step'});
        const links = menu.getByRole('link');
        assert.equal(await links.count(),expected.length);
        const actual = [];
        for (const [index,[dest,label]] of expected.entries()) {
          const link = links.nth(index);
          assert.match(await link.innerText(),label);
          const destination = new URL(await link.getAttribute('href'),page.url());
          assert.equal(destination.href, dest.startsWith('#') ? site+path+via+dest : site+dest);
          const box = await link.boundingBox();
          assert.ok(box && box.y >= 0 && box.y+box.height <= viewport.height,
            `${dest} not fully visible at ${JSON.stringify(box)}`);
          assert.ok(box.x >= 0 && box.x+box.width <= viewport.width, `${dest} spans beyond the viewport`);
          actual.push(Math.round(box.y));
        }
        console.log(`${viewport.width}×${viewport.height} ${via ? 'tagged' : 'bare'}: action tops ${actual.join(', ')} px`);
      }
      await linksToFreeHandoff(page);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});

async function linksToFreeHandoff(page) {
  const link = page.getByRole('list',{name:'Choose your next step'}).getByRole('link',{name:/free MP4/});
  await link.focus();
  await page.keyboard.press('Enter');
  assert.equal(new URL(page.url()).hash,'#shorts-portrait-sidecar');
  assert.equal(await page.locator(':target').count(),1);
}
