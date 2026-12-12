'use strict';
const assert = require('node:assert/strict');
const {chromium} = require(process.argv[2] || 'playwright');
const site = 'https://kit.chcbz.net', relay = 'https://metrics.chcbz.net';
const directory = '/collections/media/';
const tag = '?via=kit-media-directory';
const cases = [
  ['/caption-preflight/', '#caption-input-heading', '#paste', '#run'],
  ['/caption-preflight/utf8/', '#convert-title', '#source', '#download'],
  ['/tools/srt-webvtt-export/', '#webvtt-srt-file', '#f-src', '#tool-run'],
  ['/tools/webvtt-cue-time-order-review/', '#tool-vtt-file', '#tool-vtt-file', '#tool-run'],
];
const sample = {name:'private-qa.srt',mimeType:'application/x-subrip',
  buffer:Buffer.from('1\n00:00:01,000 --> 00:00:03,000\nPrivate QA text\n')};
const vtt = {name:'private-qa.vtt',mimeType:'text/vtt',
  buffer:Buffer.from('WEBVTT\n\n00:03.000 --> 00:04.000\nPrivate QA first\n\n00:01.000 --> 00:02.000\nPrivate QA second\n')};

(async()=>{
  const browser = await chromium.launch({executablePath:process.argv[3]});
  try {
    const context = await browser.newContext({viewport:{width:320,height:640}, serviceWorkers:'block'});
    await context.route('**/*',route=>{
      const req = route.request(), u = new URL(req.url());
      if(req.method()!=='GET') return route.abort();
      if((u.origin===site&&!u.pathname.startsWith('/api/'))||u.origin===relay) return route.continue();
      if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
        return route.fulfill({contentType:'application/javascript',body:'/* local test; no Google requests */'});
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(site+directory);
    assert.deepEqual(await page.locator('#media-subtitle-shortcuts a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
      cases.map(([path,anchor])=>path+tag+anchor));
    await page.goto(site+'/zh'+directory);
    assert.deepEqual(await page.locator('#media-subtitle-shortcuts a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),
      cases.map(([path,anchor])=>path+tag+anchor));
    for(const [path,anchor,file,run] of cases){
      await page.goto(site+directory);
      const link=page.locator('#media-subtitle-shortcuts a[href="'+path+tag+anchor+'"]');
      const box=await link.boundingBox();
      assert.ok(box.y>=0&&box.y+box.height<=640);
      if (file === '#tool-vtt-file') {
        await link.focus();
        await link.press('Enter');
      } else await link.click();
      await page.waitForURL(site+path+tag+anchor);
      const frame=page.frames().find(f=>f.url().startsWith(relay))??
        await page.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
      const events=()=>frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2]]));
      await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='page_view'),null,{polling:50})
        .catch(error=>{throw new Error('Missing view for '+path,{cause:error});});
      assert.deepEqual((await events()).map(([name])=>name),['page_view']);
      const input=page.locator(file);
      const folded = await input.evaluate(el => el.closest('details:not([open])') !== null);
      if(folded) await input.locator('xpath=ancestor::details[1]/summary').click();
      if(file==='#source') await input.setInputFiles(sample);
      else if(file==='#tool-vtt-file'){
        await context.setOffline(true);
        await input.setInputFiles(vtt);
        await page.waitForFunction(()=>document.querySelector('#f-source')?.value.includes('Private QA second'));
      }
      else await input.fill(sample.buffer.toString('utf8'));
      await page.locator(run).click();
      if(file==='#tool-vtt-file'){
        assert.match(await page.locator('#tool-output').inputValue(),
          /Cues: 2\. Timing findings: 1\.\s+Line 6: start time is earlier than the preceding maximum at line 3\./);
        await context.setOffline(false);
      }
      await frame.waitForFunction(()=>window.dataLayer.some(x=>x[1]==='kit_tool_run'),null,{polling:50})
        .catch(error=>{throw new Error('Missing run for '+path,{cause:error});});
      const recorded=await events();
      assert.deepEqual(recorded.map(([name])=>name),['page_view','kit_tool_run']);
      assert.ok(recorded.every(([,p])=>p.kit_entry==='kit_media_directory'&&
        p.page_location===site+path&&p.page_referrer===''));
      assert.doesNotMatch(JSON.stringify(recorded),/private-qa|Private QA|\?via=|#webvtt-srt-file|#tool-vtt-file/);
    }
    for(const path of ['/caption-preflight/'+tag+'#results','/caption-preflight/utf8/'+tag+'&x=extra#convert-title',
      '/tools/zip-delivery-case-collision-review/'+tag+'#example',
      '/tools/webvtt-cue-time-order-review/'+tag+'#example']){
      await page.goto(site+path);
      assert.equal(await page.locator('.kit-analytics-frame').count(),0,path);
    }
    await page.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>true}));
    await page.goto(site+cases[0][0]+tag+cases[0][1]);
    assert.equal(await page.locator('.kit-analytics-frame').count(),0);
    console.log('Four 320px media shortcuts: exact tagged view and run, offline WebVTT import, canonical analytics, no private payload, invalid tags and GPC rejected.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
