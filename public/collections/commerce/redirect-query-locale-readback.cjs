'use strict';
// Node.js 18+. This fixture only binds to a temporary port on 127.0.0.1.
const http = require('node:http');
const assert = require('node:assert/strict');
const requests = [
  ['/shipping', '/en/help/shipping', 'en'],
  ['/shipping?lang=en', '/en/help/shipping', 'en'],
  ['/shipping?lang=de', '/de/help/shipping', 'de'],
];

async function observe(platform) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/shipping') {
      const language = platform === 'query-aware' && url.search === '?lang=de' ? 'de' : 'en';
      res.writeHead(301, { Location: '/' + language + '/help/shipping' }).end();
    } else if (['/en/help/shipping', '/de/help/shipping'].includes(url.pathname)) {
      const language = url.pathname.split('/')[1];
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Language': language })
        .end(language === 'de' ? '<h1>Versandkosten</h1>' : '<h1>Shipping costs</h1>');
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const root = 'http://127.0.0.1:' + server.address().port;
    const findings = [];
    for (const [source, approved, expectedLanguage] of requests) {
      const first = await fetch(root + source, { redirect: 'manual', signal: AbortSignal.timeout(4000) });
      const final = await fetch(root + source, { signal: AbortSignal.timeout(4000) });
      const { pathname: finalPath, search } = new URL(final.url);
      const observed = finalPath + search;
      const body = await final.text();
      const contentMatches = final.headers.get('content-language') === expectedLanguage &&
        body.includes(expectedLanguage === 'de' ? 'Versandkosten' : 'Shipping costs');
      const ok = first.status === 301 && final.status === 200 && observed === approved && contentMatches;
      console.log(`${platform}: ${source} → ${observed} (${first.status} → ${final.status}) ${ok ? 'PASS' : 'WRONG DESTINATION'}`);
      if (!ok) findings.push(source);
    }
    return findings;
  } finally {
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections?.(); });
  }
}

(async () => {
  assert.deepEqual(await observe('path-only'), ['/shipping?lang=de']);
  assert.deepEqual(await observe('query-aware'), []);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
