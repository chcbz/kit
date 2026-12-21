// Run against docs/smil-host/nginx.conf, not the production website.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const origin = 'http://127.0.0.1:8787';
(async () => {
  const browser = await require(process.argv[2] || 'playwright').chromium.launch({executablePath:process.argv[3]});
  try {
    const page = await browser.newPage({viewport:{width:320,height:680},serviceWorkers:'block'});
    page.setDefaultTimeout(5000);
    const errors = [];
    let checking = false;
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const r = route.request();
      if (checking || r.method() !== 'GET' || new URL(r.url()).origin !== origin) {
        errors.push('Unexpected network request');
        return route.abort();
      }
      return route.continue();
    });
    const home = await page.goto(origin + '/');
    assert.equal(home.status(), 200);
    assert.match(home.headers()['content-security-policy'], /connect-src 'none'/);
    assert.equal(await page.locator('iframe,script[src*="analytics"],a[href^="mailto:"]').count(), 0);
    async function save(selector) {
      const [download] = await Promise.all([page.waitForEvent('download'),page.click(selector)]);
      return fs.readFileSync(await download.path());
    }
    const book = await save('a[href="fictional-overlay-selection.epub"]');
    checking = true;
    await page.setInputFiles('#epub-smil-continuity-file', {
      name:'private-book.epub',mimeType:'application/epub+zip',buffer:book
    });
    await page.click('#smil-batch');
    await page.locator('#epub-smil-continuity-status').filter({hasText:'Batch complete'}).waitFor();
    assert.match(await page.innerText('#smil-progress'),/^2 of 2.*Flagged: 1 of 2/);
    const summary = (await save('#smil-summary')).toString().trim().split(/\r?\n/);
    assert.deepEqual(summary.slice(1),['1,checked,5,3,1,1,0,0,0','2,checked,5,3,0,0,0,0,0']);
    await page.click('#smil-revisit');
    await page.click('#tool-run');
    assert.match(await page.inputValue('#tool-output'),/0\.2 s gap[\s\S]*0\.25 s overlap/);
    const csv = (await save('#tool-review-csv')).toString().trim().split(/\r?\n/);
    assert.deepEqual(csv,['prior_par,current_par,issue','1,2,gap','2,3,overlap']);
    assert.deepEqual(errors,[]);
    console.log('Loopback: downloaded demo, two overlays, two CSVs, no requests during checks.');
  } finally {
    await browser.close();
  }
})().catch(e => {console.error(e);process.exitCode=1;});
