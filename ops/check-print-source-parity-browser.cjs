'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require(process.argv[2] || 'playwright');
const root = path.resolve(process.argv[4] || 'public');
const site = 'https://kit.chcbz.net';
const tool = site + '/print-size-check/';
const guide = tool + 'metric-frame-guide.html';

(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    const ctx = await browser.newContext({viewport:{width:320,height:600},acceptDownloads:true});
    await ctx.route('**/*', async route => {
      const request = route.request(), u = new URL(request.url());
      if (request.method() !== 'GET') return route.abort();
      if (u.hostname === 'www.googletagmanager.com') {
        return route.fulfill({contentType:'text/javascript',body:''});
      }
      const relative = u.origin === site ? u.pathname.slice(1)
        : u.origin === 'https://metrics.chcbz.net' && /^\/kit\/tool-analytics-frame-v1\.(html|js)$/.test(u.pathname)
          ? 'portal-assets/' + path.basename(u.pathname) : null;
      if (relative === null) return route.abort();
      const filename = path.resolve(root, relative.endsWith('/') || !relative ? relative + 'index.html' : relative);
      assert.ok(filename.startsWith(root + path.sep));
      return route.fulfill({path:filename});
    });
    const page = await ctx.newPage();
    const open = async url => {
      const response = await page.goto(url);
      if (response) assert.equal(response.status(),200);
      assert.equal(page.url(),url);
    };
    const eventPairs = async () => {
      const isRelay = f => f.url().startsWith('https://metrics.chcbz.net/kit/');
      const frame = page.frames().find(isRelay) ?? await page.waitForEvent('framenavigated',{predicate:isRelay});
      await frame.waitForFunction(() => window.dataLayer?.some(row => row[0] === 'event'));
      return frame.evaluate(() => window.dataLayer.filter(row => row[0] === 'event')
        .map(row => [row[1],row[2].page_location,row[2].kit_entry ?? null]));
    };
    await open(guide+'#gimp-poster-fit-proof');
    assert.deepEqual(await eventPairs(),[['page_view',guide,null]]);
    for (const [label,name,w,h] of [
      ['300 PPI label only (PNG)','metadata-only',480,768],
      ['cropped to fill (PNG)','fill',480,640],
      ['full image with white borders (PNG)','fit',576,768],
    ]) {
      const [dl] = await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:label,exact:true}).press('Enter')]);
      assert.equal(dl.suggestedFilename(),'gimp-poster-'+name+'.png');
      const bytes = await fs.readFile(await dl.path());
      assert.equal(bytes.toString('ascii',12,16),'IHDR');
      assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[w,h]);
    }
    await open(guide+'#a4-to-36x48-poster');
    await page.getByRole('link',{name:'Check my artwork at 36 × 48 in'}).press('Enter');
    await page.waitForURL(tool+'?size=poster-36x48#artwork');
    for (const [id,value] of [['width',''],['height',''],['minimum','150'],['opening-width','36'],['opening-height','48']]) {
      assert.equal(await page.locator('#'+id).inputValue(),value);
    }
    assert.deepEqual(await eventPairs(),[['page_view',tool,null]]);
    await page.locator('#width').fill('5400');
    await page.locator('#height').fill('7200');
    await page.getByRole('button',{name:'Check sizes',exact:true}).press('Enter');
    assert.match(await page.locator('#crop-size option:checked').textContent(),/36.*48/);
    await open(tool+'collection-guide-sample.html#scope');
    assert.match(await page.locator('#scope + p').textContent(),/US\$15 proposed/);
    await page.getByRole('link',{name:'See the finished buyer-guide sample'}).press('Enter');
    await page.waitForURL(tool+'collection-guide-sample.html#listing');
    await page.getByRole('link',{name:'See what the US$15 pilot covers'}).press('Enter');
    await page.waitForURL(tool+'collection-guide-sample.html#scope');
    console.log('Staged print pages: three keyboard PNG downloads, clean poster preset and sizing, $15 proof round trip, no external traffic.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
