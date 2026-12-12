'use strict';
const assert = require('node:assert/strict');
const { chromium } = require(process.argv[2] || 'playwright');
const path = '/redirect-desk/sample-review.html';
const site = 'https://kit.chcbz.net';
const relay = 'https://metrics.chcbz.net';
const preview = '#review-delivery-preview';

(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    const ctx = await browser.newContext({viewport: {width: 360, height: 640}});
    const writes = [];
    await ctx.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      if (request.method() !== 'GET') {
        if (url.origin === site && url.pathname === '/api/inquiry') writes.push(url.pathname);
        return route.abort();
      }
      if (url.origin === site && url.pathname === '/portal-assets/tool-analytics-v1.js' && process.env.KIT_PREVIEW_ANALYTICS_STAGE)
        return route.fulfill({path:process.env.KIT_PREVIEW_ANALYTICS_STAGE, contentType:'application/javascript'});
      if ([site, relay].includes(url.origin) && !url.pathname.startsWith('/api/')) return route.continue();
      if (url.origin === 'https://www.googletagmanager.com' && url.pathname === '/gtag/js')
        return route.fulfill({contentType:'text/javascript',body:'/* intercepted; never send test events */'});
      return route.abort();
    });
    const page = await ctx.newPage();
    await page.goto(site + path + preview);
    assert.equal(await page.getByRole('link', {name:'Ask about the US$19 file review',exact:true}).isVisible(), true);
    const relayFrame = page.frameLocator('.kit-analytics-frame').locator('html');
    const handle = await relayFrame.elementHandle({timeout:5000});
    const frame = await handle.ownerFrame();
    await frame.waitForFunction(() => window.dataLayer?.some(x => x[0] === 'event' && x[1] === 'page_view'), null, {timeout:5000});
    assert.deepEqual(await frame.evaluate(() => window.dataLayer.filter(x => x[0] === 'event').map(x =>
      [x[1],x[2].page_location,x[2].page_referrer,x[2].kit_entry ?? null])),
      [['page_view',site + path,'',null]]);
    await page.locator('#redirect-review-scope').evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
    await frame.waitForFunction(() => window.dataLayer.some(x => x[1] === 'kit_pilot_scope_view'), null, {timeout:5000});
    for (const suffix of ['?via=kit-redirect-desk'+preview,'?private=test'+preview,'#unknown']) {
      await page.goto(site + path + suffix);
      assert.equal(await page.locator('.kit-analytics-frame').count(),0,suffix);
    }
    await page.addInitScript(() => Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await page.goto(site + path + preview);
    assert.equal(await page.locator('.kit-analytics-frame').count(),0);
    const gpc = await ctx.newPage();
    await gpc.addInitScript(() => Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
    await gpc.goto(site + path + preview);
    assert.equal(await gpc.locator('.kit-analytics-frame').count(),0);
    assert.deepEqual(writes,[]);
    console.log('Redirect sample bookmark: canonical page view, existing scope visibility, and privacy exclusions verified.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
