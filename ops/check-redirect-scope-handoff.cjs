'use strict';
const assert = require('node:assert/strict');
const {chromium} = require(process.argv[2]);
const origin = 'https://kit.chcbz.net';
const header = 'Redirect from,Redirect to\n';
const mixed = header+Array.from({length:500}, (_,i) => '/test-old-'+i+',/test-new-'+i).concat('/test-missing,').join('\n');

(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    const page = await browser.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
    const writes = [];
    await page.addInitScript(() => Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await page.route('**/*', route => {
      const req = route.request(), u = new URL(req.url());
      if (req.method() !== 'GET') writes.push(u.pathname);
      return u.origin === origin && req.method() === 'GET' &&
        !u.pathname.startsWith('/api/') && !u.pathname.includes('analytics') ? route.continue() : route.abort();
    });
    const file = (selector, value) => page.locator(selector).setInputFiles({
      name:'fixture-only.csv', mimeType:'text/csv', buffer:Buffer.from(value),
    });
    const paths = [
      ['check.html', async () => file('#file', mixed), '#offer-scope', '#offerLink'],
      ['compare.html', async () => {
        await file('#baseline', header+'/old,/new');
        await file('#revision', mixed);
        await page.getByRole('button',{name:'Compare files'}).click();
        await page.locator('#revision-only-fallback').waitFor();
        await page.locator('#revision-preflight-run').click();
      }, '#revision-review-scope', '#revision-review-link'],
      ['signoff/', async () => file('#source', mixed), '#review-limit-reason', '#review-counts button:has-text("Open inquiry with these counts")'],
    ];
    for (const [path, setup, scope, link] of paths) {
      await page.goto(origin+'/redirect-desk/'+path);
      await setup();
      await page.locator(link).waitFor();
      assert.match(await page.locator(scope).innerText(), /501 records.*1 incomplete record/);
      await page.locator(link).click();
      await page.waitForURL(origin+'/inquire/?tool=redirect-desk&purpose=custom-quote');
      const summary = page.locator('#offer-summary'), note = page.locator('textarea[name=note]');
      assert.match(await summary.innerText(), /incomplete CSV.*original check also exceeded/);
      assert.equal(await note.inputValue(), '501 CSV records; 1 flagged record.\n\n');
      assert.equal(await page.locator('input[name=consent]').isChecked(), false);
      await page.locator('#redirect-count').fill('500');
      await page.locator('#redirect-add-counts').click();
      assert.match(await summary.innerText(), /incomplete CSV.*original check also exceeded/);
      assert.match(await page.locator('#redirect-fit-status').innerText(), /incomplete map/);
      assert.equal(await page.locator('#purpose').inputValue(), 'custom-quote');
      assert.equal(await note.inputValue(), '500 CSV records; 1 flagged record.');
      assert.doesNotMatch(page.url(), /test-missing|fixture-only/);
      assert.equal(await page.evaluate(() => sessionStorage.getItem('kit-redirect-inquiry-counts-v1')), null);
    }
    assert.deepEqual(writes, []);
    console.log('Three Redirect Desk paths retain both original quote blockers without copying a file or sending an inquiry.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
