'use strict';
const assert = require('node:assert/strict');
const { chromium } = require(process.argv[2] || 'playwright');
const site = 'https://kit.chcbz.net';
const tool = '/tools/pdf-production-box-audit/';
const positive = '/collections/print/pdf-trim-bleed-final-example.pdf';
const negative = tool + 'fictional-pagedjs-crop-marks.pdf';
(async () => {
  const browser = await chromium.launch({ executablePath: process.argv[3] });
  try {
    const context = await browser.newContext({ viewport: { width: 360, height: 640 } });
    await context.route('**/*', route => {
      const req = route.request();
      const url = new URL(req.url());
      return url.origin === site && req.method() === 'GET' && !url.pathname.startsWith('/api/')
        ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const grab = async path => {
      const response = await context.request.get(site + path);
      assert.equal(response.status(), 200);
      const bytes = await response.body();
      assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
      return bytes;
    };
    const [good, bad] = await Promise.all([grab(positive), grab(negative)]);
    await page.goto(site + tool + '#local-audit-pdf');
    await page.locator('#tool-example:enabled').click();
    await page.locator('#tool-run').click();
    const result = page.locator('#tool-result');
    assert.ok(await result.isVisible());
    await page.locator('#audit-pdf-enable').click();
    const picker = page.locator('#audit-pdf-file:enabled');
    await picker.waitFor();
    await context.setOffline(true);
    const run = page.locator('#tool-run');
    const status = page.locator('#audit-pdf-status');
    const useDraft = page.getByRole('button', { name: 'Use existing box inputs instead' });
    const coords = () => Promise.all(['media', 'trim', 'bleed'].map(key => page.locator('#f-' + key).inputValue()));
    const prior = await coords();
    const pick = buffer => picker.setInputFiles({name:'fictional.pdf',mimeType:'application/pdf',buffer});
    const read = () => page.locator('#audit-pdf-read').click();
    await page.evaluate(() => {
      window.auditRuns = 0;
      document.querySelector('main').addEventListener('kit:real-tool-run', () => window.auditRuns++);
    });
    await pick(bad);
    await run.click();
    assert.ok(await result.isHidden(), 'a new unread selection cannot reuse previous coordinates');
    await read();
    await page.waitForFunction(() => /does not declare both TrimBox and BleedBox/.test(document.querySelector('#audit-pdf-status').textContent));
    assert.deepEqual(await coords(), prior);
    await page.locator('#f-minimum').fill('9');
    await run.press('Enter');
    assert.ok(await result.isHidden(), 'changing minimum does not authorize stale coordinates');
    assert.match(await page.locator('#tool-status').textContent(), /Read the selected PDF page successfully/);
    assert.equal(await page.evaluate(() => window.auditRuns), 0);
    await pick(good);
    await read();
    await page.waitForFunction(() => document.querySelector('#audit-pdf-status').textContent.startsWith('Page boxes read locally.'));
    assert.equal(await useDraft.isVisible(), false);
    await run.click();
    assert.ok(await result.isVisible());
    await page.locator('#audit-pdf-page').fill('9999');
    await read();
    await page.waitForFunction(() => /physical page is not present/.test(document.querySelector('#audit-pdf-status').textContent));
    await run.click();
    assert.ok(await result.isHidden(), 'an unreadable new physical page cannot reuse the last page');
    await useDraft.press('Enter');
    assert.match(await status.textContent(), /PDF selection cleared/);
    assert.equal(await picker.evaluate(el => el.files.length), 0);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'tool-run');
    await run.press('Enter');
    assert.ok(await result.isVisible(), 'explicit fallback allows checking the preserved inputs');
    console.log('PDF audit 360px offline: selection, rejection, valid replacement and explicit fallback verified');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
