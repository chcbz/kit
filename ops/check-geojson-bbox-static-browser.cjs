'use strict';
const assert = require('node:assert/strict');
const { chromium } = require(process.argv[2] || 'playwright');
const origin = 'https://kit.chcbz.net';
const url = origin + '/tools/geojson-antimeridian-bbox-readback/';
const cases = [
  ['[-179,-18]', true], ['[179.5,-18]', true],
  ['[0,-18]', false], ['[-178,-16]', true],
];

(async () => {
  const browser = await chromium.launch({ executablePath: process.argv[3] });
  try {
    for (const javaScriptEnabled of [false, true]) {
      const page = await browser.newPage({ javaScriptEnabled, viewport: { width: 320, height: 568 } });
      try {
        await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { get: () => '1' }));
        const blocked = [];
        await page.route('**/*', route => {
          const request = route.request(), parsed = new URL(request.url());
          if (request.method() === 'GET' && parsed.origin === origin && !parsed.pathname.startsWith('/api/'))
            return route.continue();
          blocked.push(parsed.origin);
          return route.abort();
        });
        assert.equal((await page.goto(url)).status(), 200);
        if (!javaScriptEnabled) {
          await page.getByRole('link', { name: 'Read the worked example without JavaScript' }).press('Enter');
          assert.equal(new URL(page.url()).hash, '#manual-bbox-example');
          const example = page.getByRole('region', { name: 'Read the 5° example without JavaScript' });
          assert.ok(await example.isVisible());
          assert.match(await example.innerText(), /3° \+ 2° = 5°, not 355°/);
          assert.deepEqual(await example.locator('li code').allTextContents(), cases.map(([point]) => point));
          assert.ok(await page.locator('#tool-run').isDisabled());
        } else {
          await page.context().setOffline(true);
          await page.locator('#f-bbox').fill('[177,-20,-178,-16]');
          for (const [point, inside] of cases) {
            await page.locator('#f-point').fill(point);
            await page.locator('#tool-run').press('Enter');
            assert.match(await page.locator('#tool-output').inputValue(),
              inside ? /Longitude span: 5°\.[\s\S]*inside or on the boundary/ : /Longitude span: 5°\.[\s\S]*outside the box/);
          }
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
        assert.deepEqual(blocked, []);
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
  console.log('320 px keyboard, script-off example, four offline readbacks and no analytics requests.');
})().catch(error => { console.error(error); process.exitCode = 1; });
