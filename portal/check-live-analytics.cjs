'use strict';
// Read the published tag; block ALL measurement requests instead of sending synthetic traffic.
const assert = require('node:assert/strict');
const { chromium } = require(process.argv[2] || 'playwright');
const ORIGIN = 'https://kit.chcbz.net';
const CONTAINER = 'GTM-MQD5K43L';
const STREAM = 'G-0WGPEMDPND';

async function check(browser, [path, track, preference]) {
  const p = await browser.newPage();
  let tag = 0;
  const blocked = [];
  try {
    if (preference) await p.addInitScript(flag => {
      if (flag === 'deny') localStorage.setItem('kit-portal-analytics-v1', 'deny');
      if (flag === 'dnt') Object.defineProperty(navigator, 'doNotTrack', { get: () => '1' });
      if (flag === 'gpc') Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true });
    }, preference);
    await p.route('**/*', route => {
      const request = route.request();
      const url = new URL(request.url());
      const read = request.method() === 'GET';
      if (read && url.origin === ORIGIN && !url.pathname.startsWith('/api/')) return route.continue();
      if (read && url.origin === 'https://www.googletagmanager.com') {
        const id = url.searchParams.get('id');
        if (url.pathname === '/gtm.js' && id === CONTAINER) {
          tag++;
          return route.continue();
        }
        if (['/gtag/js','/gtag/destination'].includes(url.pathname) && id === STREAM) return route.continue();
      }
      blocked.push({path:url.pathname, host:url.hostname, id:url.searchParams.get('tid'),
        name:url.searchParams.get('en')});
      return route.abort();
    });
    const response = await p.goto(ORIGIN + path, {waitUntil:'networkidle',timeout:18000});
    assert.equal(response.status(), 200, path);
    assert.equal(tag, track ? 1 : 0, path);
    if (track) assert.ok(blocked.some(r => r.path === '/g/collect'
      && r.host.endsWith('.google-analytics.com') && r.id === STREAM && r.name === 'page_view'),
      path + ' did not attempt its Google Analytics page_view');
    else assert.deepEqual(blocked, [], path);
  } finally {
    await p.close();
  }
}

(async () => {
  const browser = await chromium.launch({timeout:10000});
  try {
    for (const fixture of [
      ['/', true], ['/zh/', true], ['/#commerce-tools', true],
      ['/zh/#print-tools', true], ['/#media-tools', true],
      ['/#media-tools', false, 'dnt'], ['/zh/#media-tools', false, 'gpc'],
      ['/#print-tools', false, 'deny'], ['/#private-fixture', false],
      ['/?q=private-fixture#tools', false], ['/tools/chapter-ffmetadata/#example', false],
      ['/collections/media/', false]
    ]) await check(browser, fixture);
    console.log('Live portal page_view attempted for verified stream and expected routes. All measurement requests blocked.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
