'use strict';

const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {chromium} = require(process.argv[2]);
const origin = 'https://kit.chcbz.net';

(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    const page = await browser.newPage({viewport: {width: 320, height: 568}, serviceWorkers: 'block'});
    page.setDefaultTimeout(6000);
    const captured = [];
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (req.method() === 'POST' && url.pathname === '/api/inquiry') {
        captured.push(new URLSearchParams(req.postData()));
        return route.fulfill({status: 303, headers: {location: '/inquire/thanks.html'}});
      }
      if (req.method() !== 'GET' || url.pathname.startsWith('/api/')) return route.abort();
      if (process.env.KIT_STAGED_INQUIRY_HTML && url.pathname === '/inquire/')
        return route.fulfill({contentType: 'text/html; charset=utf-8', body: await readFile(process.env.KIT_STAGED_INQUIRY_HTML)});
      return route.continue();
    });
    const staging = page.locator('#staging-pilot-route');
    const shortcut = page.getByRole('link', {name: 'Go to reply email and message'});
    const selectedTool = page.locator('#inquiry-tool');
    const email = page.locator('input[name=email]');
    const note = page.locator('textarea[name=note]');
    const active = () => page.evaluate(() => document.activeElement.id);
    await page.goto(origin+'/inquire/');
    assert.ok(await staging.isVisible());
    assert.ok(await shortcut.isHidden());
    for (const [tool, entry, label, summary, purpose] of [
      ['redirect-desk', '/redirect-desk/sample-review.html#review-scope', 'Ask about the US$19 review', /500 records/, ''],
      ['caption-preflight', '/caption-preflight/checklist-sample.html#checklist-pilot', 'Ask about the US$19 checklist pilot →', /English-language SRT/, ''],
      ['redirect-desk', '/redirect-desk/sample-review.html#review-scope', 'Ask for a custom quote', /Custom quote/, 'custom-quote'],
    ]) {
      await page.goto(origin+entry);
      await page.getByRole('link', {name: label, exact: true}).click();
      assert.equal(await selectedTool.inputValue(), tool);
      assert.match(await page.locator('#offer-summary').innerText(), summary);
      assert.ok(await staging.isHidden(), 'a specific inquiry should not promote the unrelated staging QA offer');
      const b = await shortcut.boundingBox();
      assert.ok(b && b.y >= 0 && b.y+b.height <= 568, 'shortcut should be visible on arrival: '+JSON.stringify(b));
      assert.equal(await note.inputValue(), '');
      if (tool === 'caption-preflight') {
        await page.locator('#caption-need').selectOption('one-file');
        assert.ok(await shortcut.isHidden());
        assert.ok(await page.locator('#caption-free-link').isVisible());
        await page.locator('#caption-need').selectOption('ready');
        assert.ok(await shortcut.isVisible());
      }
      const before = captured.length;
      await shortcut.press('Enter');
      assert.equal(await active(), 'inquiry-send-fields');
      await page.keyboard.press('Tab');
      assert.ok(await email.evaluate(el => el === document.activeElement));
      assert.equal(captured.length, before);
      await email.fill('fictional@example.invalid');
      await note.fill('Fictional scope only; no attachments.');
      await page.locator('input[name=consent]').check();
      await page.locator('#submit').click();
      await page.waitForURL(origin+'/inquire/thanks.html');
      assert.equal(captured.length, before+1);
      const data = captured[before];
      assert.equal(data.get('tool'), tool);
      assert.equal(data.get('purpose') ?? '', purpose);
      assert.equal(data.get('note'), 'Fictional scope only; no attachments.');
      assert.equal(data.has('caption-price') || data.has('redirect-count'), false);
    }
    console.log('320px: both USD19 offer paths and redirect custom quote passed; real POSTs blocked, mocked receipts confirmed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
