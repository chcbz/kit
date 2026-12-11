'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {check} = require('./check-search-public-serve.cjs');
const origin = 'https://kit.chcbz.net';
const pages = ['/', '/zh/', '/caption-preflight/', '/tools/bug-report-evidence-handoff-review/',
  '/tools/git-lfs-release-artifact-readback/', '/collections/commerce/questionnaire-full-page-capture-handoff.html'];
function fixture(mutate = () => {}, sitemapPages = pages) {
  return async (url, options) => {
    const {pathname} = new URL(url);
    const row = pathname === '/robots.txt'
      ? {body: 'User-agent: *\nDisallow: /api/\nSitemap: ' + origin + '/sitemap.xml\n', type: 'text/plain'}
      : pathname === '/sitemap.xml'
      ? {body: '<urlset>' + sitemapPages.map(path => '<url><loc>' + origin + path + '</loc></url>').join('') + '</urlset>', type: 'text/xml'}
      : {body: '<head><link rel="canonical" href="' + url + '"></head>', type: 'text/html'};
    mutate(row, pathname, options.headers['user-agent']);
    return new Response(row.body, {status: row.status || 200, headers: {'content-type': row.type, ...row.headers}});
  };
}
test('accepts equivalent public responses and scoped API exclusion', async () => {
  assert.deepEqual(await check(fixture()), {checkedPaths: 8, httpRequests: 32, sitemapUrls: 6});
});
test('checks the exact URLs from the Bing inspection sample and their sitemap entries', async () => {
  const bingPages = ['/', '/tools/camt053-pagination-sequence-review/',
    '/tools/geojson-antimeridian-bbox-readback/', '/caption-preflight/webvtt-for-html-video.html'];
  const seen = new Set();
  const options = {bingInspectionSample: true};
  assert.deepEqual(await check(fixture((row, path) => seen.add(path), bingPages), options),
    {checkedPaths: 6, httpRequests: 24, sitemapUrls: 4});
  assert.deepEqual([...seen].sort(), ['/robots.txt', '/sitemap.xml', ...bingPages].sort());
  await assert.rejects(check(fixture(undefined, bingPages.slice(0, -1)), options),
    /webvtt-for-html-video.html absent from sitemap/);
});
test('rejects bot-only response differences and HTTP failures', async () => {
  await assert.rejects(check(fixture((row, path, ua) => {
    if (path === '/' && ua === 'bingbot') row.body += '<p>different</p>';
  })), /differs by User-Agent/);
  await assert.rejects(check(fixture((row, path, ua) => {
    if (path === '/' && ua === 'DuckDuckBot') row.status = 403;
  })), /HTTP 200/);
});
test('rejects noindex headers and crawler meta tags', async () => {
  await assert.rejects(check(fixture((row, path) => {
    if (path === '/') row.headers = {'x-robots-tag': 'bingbot:noindex'};
  })), /exclusion header/);
  await assert.rejects(check(fixture((row, path) => {
    if (path === '/') row.body = row.body.replace('</head>', "<meta content='none' name=bingbot></head>");
  })), /exclusion meta tag/);
});
test('rejects a root robots block, a missing sitemap page, and a changed canonical', async () => {
  await assert.rejects(check(fixture((row, path) => {
    if (path === '/robots.txt') row.body = row.body.replace('/api/', '/');
  })), /root disallow/);
  await assert.rejects(check(fixture((row, path) => {
    if (path === '/sitemap.xml') row.body = row.body.replace('<url><loc>' + origin + '/zh/</loc></url>', '');
  })), /absent from sitemap/);
  await assert.rejects(check(fixture((row, path) => {
    if (path === '/zh/') row.body = row.body.replace(origin + path, origin + '/');
  })), /canonical/);
});
