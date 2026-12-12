'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {chromium} = require(process.argv[2] || 'playwright');
const origin = process.env.KIT_TEST_ORIGIN || 'https://kit.chcbz.net';

(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    const page = await browser.newPage({viewport: {width: 360, height: 640}, acceptDownloads: true});
    await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', {value: '1'}));
    const blocked = [];
    await page.route(/^https?:/, route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin === origin && req.method() === 'GET' && !url.pathname.startsWith('/api/')) return route.continue();
      blocked.push(url.pathname);
      return route.abort();
    });
    assert.equal((await page.goto(origin + '/tools/srt-webvtt-export/')).status(), 200);
    await page.context().setOffline(true);
    const file = page.locator('#webvtt-srt-file');
    const run = page.locator('#tool-run');
    const result = page.locator('#tool-result');
    const status = page.locator('#tool-status');
    const put = async (text) => {
      await file.setInputFiles({name: 'fictional.srt', mimeType: 'application/x-subrip', buffer: Buffer.from(text)});
      await status.filter({hasText: 'SRT opened locally'}).waitFor();
    };
    await put('1\n00:00:00,000 --> 00:00:01,000\nCafé & tea\n');
    assert.equal(await result.isHidden(), true);
    await run.focus();
    await run.press('Enter');
    const position = (await result.boundingBox()).y;
    const active = await page.evaluate(() => document.activeElement.id);
    console.log('Converted result top: ' + Math.round(position) + '; focus: ' + active);
    assert.equal(active, 'tool-result');
    assert.equal(await result.getAttribute('aria-label'), 'Converted WebVTT');
    assert.ok(position >= -1 && position < 130, 'result must be visible near top of viewport');
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#tool-download').click()]);
    assert.equal(await fs.readFile(await download.path(), 'utf8'),
      'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nCafé &amp; tea\n');
    const source = page.locator('#f-src');
    const initial = await source.inputValue();
    await file.setInputFiles({name: 'legacy.srt', mimeType: 'application/x-subrip', buffer: Buffer.from([0x63,0x61,0x66,0xe9])});
    await status.filter({hasText: 'Use UTF-8 SRT or UTF-16 SRT'}).waitFor();
    assert.equal(await source.inputValue(), initial);
    assert.equal(await result.isHidden(), true);
    assert.equal(await run.isDisabled(), true, 'rejected file must not allow a stale conversion');
    assert.match(await status.innerText(), /No WebVTT was created/);
    const recovery = page.locator('#webvtt-encoding-recovery a');
    assert.equal(await recovery.getAttribute('href'), '/caption-preflight/utf8/');
    assert.equal(await recovery.getAttribute('target'), '_blank');
    await source.fill(initial.replace('Café & tea','Edited after rejected upload'));
    assert.equal(await run.isEnabled(), true, 'an intentional draft edit can recover');
    await run.press('Enter');
    assert.match(await page.locator('#tool-output').inputValue(), /Edited after rejected upload/);
    const utf16 = Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from('1\r\n00:00:00,000 --> 00:00:01,000\r\n字幕  \t\r\n','utf16le')]);
    await file.setInputFiles({name: 'utf16.srt', mimeType: 'application/x-subrip', buffer: utf16});
    await status.filter({hasText: 'SRT opened locally'}).waitFor();
    await run.press('Enter');
    const [encoded] = await Promise.all([page.waitForEvent('download'), page.locator('#tool-download').click()]);
    assert.equal(await fs.readFile(await encoded.path(), 'utf8'),
      'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\n字幕  \t\n');
    await put('1\nnot a timestamp\nBad cue\n');
    await run.focus();
    await run.press('Enter');
    assert.equal(await result.isHidden(), true);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'tool-run');
    assert.deepEqual(blocked, []);
    console.log('Offline conversion, rejected legacy file lock, local recovery and exact UTF-16 caption readback passed.');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
