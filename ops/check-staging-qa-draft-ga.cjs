'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require(process.argv[2] || 'playwright');
const site = 'https://kit.chcbz.net';
const relay = 'https://metrics.chcbz.net';
const guide = site+'/collections/commerce/questionnaire-full-page-capture-handoff.html';
const frameURL = relay+'/kit/tool-analytics-frame-v1.html';
const staged = process.env.KIT_QA_GA_STAGE === '1';
const localScripts = new Map([
  [site+'/portal-assets/tool-analytics-v1.js', 'tool-analytics-v1.js'],
  [relay+'/kit/tool-analytics-frame-v1.js', 'tool-analytics-frame-v1.js'],
]);
const app = 'questionnaire-capture-guide';
const draft = 'kit_pilot_draft_click';
const sample = 'kit_guide_sample_click';

(async () => {
  const browser = await chromium.launch({executablePath:process.argv[3]});
  const recorded = async (page) => {
    const frame = page.frame({url:url => url.origin+url.pathname === frameURL});
    return frame ? frame.evaluate(() => (window.dataLayer || [])
      .filter(row => row[0] === 'event').map(row => [row[1], row[2]])) : [];
  };
  let tagRequests = 0;
  const visit = async (url, privacy) => {
    const ctx = await browser.newContext({viewport:{width:360,height:640}, acceptDownloads:false});
    await ctx.addInitScript(({privacy}) => {
      if (privacy === 'dnt') Object.defineProperty(navigator, 'doNotTrack', {value:'1'});
      if (privacy === 'gpc') Object.defineProperty(navigator, 'globalPrivacyControl', {value:true});
      if (privacy === 'deny') localStorage.setItem('kit-portal-analytics-v1','deny');
      // Keep real mail apps and downloads closed without changing isTrusted.
      addEventListener('click', e => {
        if (e.target.closest?.('a[href^="mailto:"], a[download]')) e.preventDefault();
      });
    }, {privacy});
    await ctx.route('**/*', r => {
      const req = r.request(), url = new URL(req.url());
      const key = url.origin+url.pathname;
      if (url.hostname === 'www.googletagmanager.com') {
        tagRequests++;
        return r.fulfill({contentType:'application/javascript', body:''});
      }
      if (req.method() !== 'GET') return r.abort();
      if (staged && localScripts.has(key)) return r.fulfill({
        path:path.join(__dirname, '..', 'portal', localScripts.get(key)), contentType:'application/javascript',
      });
      return url.origin === site || url.origin === relay ? r.continue() : r.abort();
    });
    const page = await ctx.newPage();
    assert.equal((await page.goto(url)).status(),200);
    return {ctx,page};
  };
  try {
    const {ctx,page} = await visit(guide+'?via=kit-field-notes#one-path-qa-pilot');
    const button = page.getByRole('link',{name:/Open a draft about/});
    const actions = page.locator('#capture-example-index');
    await page.evaluate(() => {
      document.querySelector('#one-path-qa-pilot a[href^="mailto:"]').click();
      document.querySelector('#capture-example-index').click();
    });
    assert.deepEqual((await recorded(page)).map(r => r[0]), ['page_view']);
    await button.press('Enter');
    await button.click();
    await actions.click();
    await actions.click();
    const events = await recorded(page);
    assert.deepEqual(events.map(row => row[0]), ['page_view', draft, sample]);
    for(const [,params] of events) {
      assert.deepEqual(Object.keys(params).sort(), ['kit_entry','page_location','page_referrer','page_title','send_to']);
      assert.equal(params.page_location, guide);
      assert.equal(params.page_referrer, '');
      assert.equal(params.page_title, app);
      assert.equal(params.kit_entry, 'field_notes_rss');
    }
    await ctx.close();

    const legacy = await visit(guide+'?unrecognized=discard#one-path-qa-pilot');
    assert.equal(await legacy.page.locator('.kit-analytics-frame').count(),0);
    await legacy.ctx.close();

    for (const mode of ['deny','dnt','gpc']) {
      const {ctx,page} = await visit(guide+'#one-path-qa-pilot', mode);
      assert.equal(await page.locator('.kit-analytics-frame').count(),0, mode);
      assert.equal(await page.getByRole('link',{name:/Open a draft about/}).isVisible(),true);
      await ctx.close();
    }

    const other = await visit(site+'/tools/questionnaire-screenshot-coverage-check/');
    await other.page.evaluate(({relay,draft}) => {
      document.querySelector('.kit-analytics-frame').contentWindow.postMessage(
        ['kit-ga-v1','questionnaire-screenshot-coverage-check',draft],relay);
    }, {relay,draft});
    assert.deepEqual((await recorded(other.page)).map(row => row[0]), ['page_view']);
    assert.equal(tagRequests,2,'only the permitted visits load the intercepted tag');
    await other.ctx.close();
    console.log('GA4 interception: canonical guide, one trusted draft click and one sample click, unknown query and three privacy controls excluded, no draft/URL data or submissions.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
