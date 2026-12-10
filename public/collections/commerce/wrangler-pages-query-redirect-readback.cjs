'use strict';
// Repro for Linux/macOS with Node.js 22+, npm and access to the npm registry.
// No project login or deploy. Wrangler binds to loopback with metrics disabled.
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const version = '4.172.1';
const paths = [
  ['/shipping', '/en/help/shipping', 'en'],
  ['/shipping?lang=en', '/en/help/shipping', 'en'],
  ['/shipping?lang=de', '/de/help/shipping', 'de'],
];
const content = {
  en: '<html lang="en"><title>Shipping costs</title><h1>Shipping costs</h1></html>\n',
  de: '<html lang="de"><title>Versandkosten</title><h1>Versandkosten</h1></html>\n',
};
const handler = `export function onRequestGet({ request }) {
  const language = new URL(request.url).searchParams.get('lang');
  const destination = language === 'de' ? '/de/help/shipping' : '/en/help/shipping';
  return new Response(null, { status: 301, headers: { Location: destination } });
}\n`;

async function loopbackPort() {
  const server = net.createServer();
  await new Promise((ready, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ready); });
  const { port } = server.address();
  await new Promise((ready, fail) => server.close(error => error ? fail(error) : ready()));
  return port;
}

async function check(mode) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'kit-wrangler-pages-'));
  const put = async (file, data) => {
    const to = path.join(cwd, file);
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.writeFile(to, data, 'utf8');
  };
  let child, closed, didClose = false;
  try {
    for (const [lang, html] of Object.entries(content)) {
      await put(`public/${lang}/help/shipping.html`, html);
    }
    if (mode === 'pages-function') await put('functions/shipping.js', handler);
    else await put('public/_redirects', '/shipping /en/help/shipping 301\n');
    const port = await loopbackPort();
    const origin = 'http://127.0.0.1:' + port;
    child = spawn('npm', ['exec', '--yes', '--package=wrangler@' + version, '--',
      'wrangler', 'pages', 'dev', './public', '--ip', '127.0.0.1',
      '--port', String(port), '--inspector-port', '0', '--compatibility-date', '2026-04-01'],
      { cwd, detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
    let log = '', launchError;
    child.on('error', error => { launchError = error; });
    closed = new Promise(resolve => child.once('close', () => { didClose = true; resolve(); }));
    for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { log = (log + chunk).slice(-6000); });
    const started = Date.now();
    for (;;) {
      if (launchError || didClose || Date.now() - started > 45000) {
        throw new Error('Local Wrangler did not start: ' + (launchError || log));
      }
      try {
        const r = await fetch(origin + '/en/help/shipping', { signal: AbortSignal.timeout(1500) });
        if (r.status === 200 && (await r.text()).includes('Shipping costs')) break;
      } catch (_) { /* Worker is still starting. */ }
      await sleep(200);
    }
    const wrong = [];
    for (const [source, approved, lang] of paths) {
      const first = await fetch(origin + source, { redirect: 'manual', signal: AbortSignal.timeout(4000) });
      const next = new URL(first.headers.get('location'), origin);
      assert.equal(next.origin, origin, 'Fixture never follows a destination outside loopback');
      const final = await fetch(next.href, { redirect: 'manual', signal: AbortSignal.timeout(4000) });
      const html = await final.text();
      assert.equal(first.status, 301);
      assert.equal(final.status, 200);
      const result = next.pathname !== approved || html !== content[lang]
        ? 'WRONG LANGUAGE' : next.search ? 'QUERY RETAINED' : 'PASS';
      if (result !== 'PASS') wrong.push([source, result]);
      console.log(`${mode}: ${source} → ${next.pathname}${next.search} (301 → 200) ${result}`);
    }
    return wrong;
  } finally {
    if (child?.pid) {
      try { process.kill(-child.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
      if (!didClose) await Promise.race([closed, sleep(2000, null, { ref: false })]);
      if (!didClose) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
        await closed;
      }
    }
    await fs.rm(cwd, { recursive: true, force: true });
  }
}

(async () => {
  assert.deepEqual(await check('static-redirect'), [
    ['/shipping?lang=en', 'QUERY RETAINED'],
    ['/shipping?lang=de', 'WRONG LANGUAGE'],
  ]);
  assert.deepEqual(await check('pages-function'), []);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
