'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require(process.argv[2] || 'playwright');
const origin = 'https://kit.chcbz.net';
const toolPath = '/tools/geojson-antimeridian-bbox-readback/';
const url = origin + toolPath;
const stage = process.env.KIT_TEST_PORTAL_OUT;
const cases = [
  ['[-179,-18]', true], ['[179.5,-18]', true],
  ['[0,-18]', false], ['[-178,-16]', true],
];

(async () => {
  const browser = await chromium.launch({ executablePath: process.argv[3] });
  try {
    for (const javaScriptEnabled of [false, true]) {
      const page = await browser.newPage({ javaScriptEnabled, viewport: { width: 320, height: 568 }, serviceWorkers:'block' });
      page.setDefaultTimeout(8000);
      try {
        await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { get: () => '1' }));
        const blocked = [];
        await page.route('**/*', route => {
          const request = route.request(), parsed = new URL(request.url());
          if (request.method() === 'GET' && parsed.origin === origin && !parsed.pathname.startsWith('/api/')){
            if(!stage)return route.continue();
            const rel=parsed.pathname.slice(1)+(parsed.pathname.endsWith('/')?'index.html':'');
            const source=path.join(stage,rel);
            return fs.existsSync(source)?route.fulfill({path:source}):route.abort();
          }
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
          const quick=page.getByRole('link',{name:'Open my GeoJSON',exact:true}),file=page.locator('#geojson-bbox-file');
          const box=await quick.boundingBox();
          assert.ok(box&&box.y+box.height<=568);
          await quick.press('Enter');
          assert.equal(await page.evaluate(()=>document.activeElement.id),'geojson-bbox-file');
          await page.context().setOffline(true);
          await page.evaluate(()=>{
            window.demoRuns=0;
            document.addEventListener('kit:real-tool-run',()=>window.demoRuns++,true);
          });
          for(const [key,match] of [['bboxEdge',/inside or on the boundary/],['bboxOutside',/outside the box/]]){
            await page.locator('[data-kit-demo="'+key+'"]').press('Enter');
            assert.match(await page.inputValue('#tool-output'),match);
          }
          const stac=page.locator('[data-kit-demo="bboxStac"]');
          await stac.press('Enter');
          assert.equal(await page.locator('#f-point').inputValue(),'');
          const paths=()=>page.locator('#tool-output').inputValue().then(text=>text.split('\n').filter(s=>s.startsWith('/search?bbox=')));
          assert.deepEqual(await paths(),['/search?bbox=177,-20,180,-16','/search?bbox=-180,-20,-178,-16']);
          assert.equal(await page.evaluate(()=>window.demoRuns),0);
          const threePaths=['/search?bbox=177,-20,40,180,-16,1250','/search?bbox=-180,-20,40,-178,-16,1250'];
          await page.locator('[data-kit-demo="bboxHeight"]').press('Enter');
          assert.deepEqual(await paths(),threePaths);
          await page.locator('[data-kit-demo="bboxAbove"]').press('Enter');
          assert.match(await page.inputValue('#tool-output'),/above the maximum/);
          assert.equal(await page.evaluate(()=>window.demoRuns),0);
          await page.click('#tool-clear-example');
          await page.locator('#f-bbox').fill('[177,-20,-178,-16]');
          for (const [point, inside] of cases) {
            await page.locator('#f-point').fill(point);
            await page.locator('#tool-run').press('Enter');
            assert.match(await page.locator('#tool-output').inputValue(),
              inside ? /Longitude span: 5°\.[\s\S]*inside or on the boundary/ : /Longitude span: 5°\.[\s\S]*outside the box/);
          }
          await page.locator('#tool-example').click();
          const open=text=>file.setInputFiles({name:'fictional.geojson',mimeType:'application/geo+json',buffer:Buffer.from(text)});
          const status=page.locator('#tool-status');
          const geo='{"type":"Feature","geometry":{"type":"Point","coordinates":[179,-18],"bbox":[179,-18,179,-18]},"properties":{"private":"fictional-marker"},"bbox":[177,-20,-178,-16]}';
          await open(geo);
          await status.getByText(/loaded locally/).waitFor();
          assert.equal(await page.locator('#f-bbox').inputValue(),'');
          assert.equal(await page.locator('#f-point').inputValue(),'');
          await page.locator('#tool-run').press('Enter');
          assert.deepEqual(await paths(),['/search?bbox=177,-20,180,-16','/search?bbox=-180,-20,-178,-16']);
          page.once('dialog',d=>d.dismiss());
          await stac.press('Enter');
          assert.equal(await page.locator('#f-geojson').inputValue(),geo);
          await page.locator('#f-point').fill('[179,-18]');
          await page.locator('#tool-run').press('Enter');
          const output=page.locator('#tool-output');
          assert.match(await output.inputValue(),/Longitude span: 5°.*\n.*inside/);
          assert.doesNotMatch(await output.inputValue(),/fictional-marker/);
          const tiny='{"type":"FeatureCollection","features":[],"bbox":[177,-1e-7,-178,1e-7]}';
          await open(tiny);
          await page.waitForFunction(raw=>document.querySelector('#f-geojson').value===raw,tiny);
          for(const [lat,match] of [['1E-7',/inside or on the boundary/],['101e-9',/outside the box/]]){
            await page.locator('#f-point').fill('179,'+lat);
            await page.locator('#tool-run').press('Enter');
            assert.match(await output.inputValue(),match);
          }
          for(const [text,message] of [
            [tiny.replace('1e-7','1e-10'),/9 fractional digits/],
            [geo.replace(',"bbox":[177,-20,-178,-16]',''),/No top-level bbox/],
            [geo.replace(',"bbox":[177',' ,"b\\u0062ox":[177,-20,-178,-16],"bbox":[177'),/appears more than once/],
            [geo.replace('[177,-20,-178,-16]','[177,-20,21,-178,-16,20]'),/Minimum elevation/],
            [geo.replace('[177,-20,-178,-16]','[177.00000000001,-20,-178,-16]'),/9 fractional digits/],
          ]){
            await open(text);
            await status.getByText(message).waitFor();
            await page.locator('#f-point').fill('[-179,-18]');
            await page.locator('#tool-run').press('Enter');
            assert.ok(await output.isHidden(),'Rejected replacement cannot run the old bbox');
          }
          await open(geo);
          await status.getByText(/loaded locally/).waitFor();
          await page.locator('#f-bbox').fill('[0,0,1,1]');
          await page.locator('#tool-run').press('Enter');
          assert.match(await status.textContent(),/not both/);
          assert.ok(await output.isHidden());
          const baseline=await page.evaluate(()=>window.demoRuns);
          await page.fill('#f-bbox','');
          for(const [kind,n,match] of [['wrapped',2,/outside the box/],['sorted',1,/inside or on the boundary/]]){
            const name='fictional-'+kind+'.geojson';
            assert.equal(await page.locator('a[download][href="'+name+'"]').count(),1);
            await page.fill('#f-point','');
            await open(fs.readFileSync(path.join(stage||path.resolve(__dirname,'../public'),toolPath,name),'utf8'));
            await status.getByText(/loaded locally/).waitFor();
            await page.locator('#tool-run').press('Enter');
            assert.equal((await paths()).length,n);
            await page.fill('#f-point','[0,-18]');
            await page.locator('#tool-run').press('Enter');
            assert.match(await output.inputValue(),match);
          }
          await page.fill('#f-point','');
          await open(fs.readFileSync(path.join(stage||path.resolve(__dirname,'../public'),toolPath,'fictional-height.geojson'),'utf8'));
          await status.getByText(/loaded locally/).waitFor();
          await page.locator('#tool-run').press('Enter');
          assert.deepEqual(await paths(),threePaths);
          assert.equal(await page.evaluate(()=>window.demoRuns),baseline);
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
        assert.deepEqual(blocked, []);
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
  console.log('320 px keyboard, script-off example, 2D and 3D offline readbacks and no analytics requests.');
})().catch(error => { console.error(error); process.exitCode = 1; });
