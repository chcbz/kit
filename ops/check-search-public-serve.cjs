'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');

const origin = 'https://kit.chcbz.net';
const agents = ['Kit public search QA', 'Googlebot', 'bingbot', 'DuckDuckBot'];
const paths = [
  '/robots.txt', '/sitemap.xml', '/', '/zh/', '/caption-preflight/',
  '/tools/bug-report-evidence-handoff-review/', '/tools/git-lfs-release-artifact-readback/',
  '/collections/commerce/questionnaire-full-page-capture-handoff.html',
];
const bingInspectionPaths = [
  '/robots.txt', '/sitemap.xml', '/', '/tools/camt053-pagination-sequence-review/',
  '/tools/geojson-antimeridian-bbox-readback/', '/caption-preflight/webvtt-for-html-video.html',
];
const excludes = token => /(?:^|[,:\s])(?:none|noindex)(?:[,;\s]|$)/i.test(token);
const attributes = tag => Object.fromEntries(Array.from(
  tag.matchAll(/\b([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g),
  ([, key, double, single, plain]) => [key.toLowerCase(), double ?? single ?? plain],
));

async function check(fetchPage = fetch, {bingInspectionSample = false} = {}) {
  const result = [];
  let locs;
  const selected = bingInspectionSample ? bingInspectionPaths : paths;
  for (const path of selected) {
    const url = origin + path;
    const responses = await Promise.all(agents.map(async agent => {
      const label = agent + ': ' + path;
      const response = await fetchPage(url, {
        redirect: 'error', headers: {'user-agent': agent}, signal: AbortSignal.timeout(12000),
      });
      assert.equal(response.status, 200, label + ' must return HTTP 200');
      assert(!excludes(response.headers.get('x-robots-tag') || ''), label + ' has a robots exclusion header');
      const body = await response.text();
      const type = response.headers.get('content-type') || '';
      let sitemap;
      if (path === '/robots.txt') {
        assert.match(type, /^text\/plain\b/i, label + ' robots media type');
        assert.match(body, /^sitemap:[ \t]*https:\/\/kit\.chcbz\.net\/sitemap\.xml[ \t]*\r?$/im, label);
        assert.doesNotMatch(body, /^disallow:[ \t]*\/[ \t]*(?:#.*)?\r?$/im, label + ' has a root disallow rule');
      } else if (path === '/sitemap.xml') {
        assert.match(type, /^(?:text|application)\/xml\b/i, label + ' sitemap media type');
        sitemap = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(row => row[1].trim());
        assert(sitemap.length && new Set(sitemap).size === sitemap.length, label + ' empty or duplicate sitemap URLs');
        for (const loc of sitemap) {
          const target = new URL(loc);
          assert(target.origin === origin && !target.search && !target.hash && !target.username && !target.password,
            label + ' invalid canonical sitemap URL: ' + loc);
        }
      } else {
        assert.match(type, /^text\/html\b/i, label + ' HTML media type');
        const source = body.replace(/<!--[\s\S]*?-->/g, '');
        const head = /<head\b[^>]*>([\s\S]*?)<\/head\s*>/i.exec(source)?.[1] ??
          source.split(/<(?:body|main)\b/i, 1)[0];
        const tags = token => [...head.matchAll(new RegExp('<' + token + '\\s(?:[^>"\']|"[^"]*"|\'[^\']*\')*>', 'gi'))]
          .map(([tag]) => attributes(tag));
        assert.deepEqual(tags('link').filter(tag => tag.rel?.toLowerCase() === 'canonical').map(tag => tag.href),
          [url], label + ' canonical');
        for (const tag of tags('meta')) {
          if (/^(robots|googlebot|bingbot|duckduckbot)$/i.test(tag.name || '')) {
            assert(!excludes(tag.content || ''), label + ' has a robots exclusion meta tag');
          }
        }
      }
      return {digest: createHash('sha256').update(body).digest('hex'), sitemap};
    }));
    assert.equal(new Set(responses.map(row => row.digest)).size, 1, path + ' body differs by User-Agent');
    if (responses[0].sitemap) locs = responses[0].sitemap;
    result.push(path);
  }
  for (const path of selected.slice(2)) assert(locs.includes(origin + path), path + ' absent from sitemap');
  return {checkedPaths: result.length, httpRequests: result.length * agents.length, sitemapUrls: locs.length};
}

module.exports = {check};
if (require.main === module) check(fetch, {bingInspectionSample: process.argv.includes('--bing-inspection-sample')}).then(summary => {
  console.log(JSON.stringify({...summary, scope: 'Public delivery with simulated User-Agent headers, not crawler IPs, indexing, or rankings.'}, null, 2));
}).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
