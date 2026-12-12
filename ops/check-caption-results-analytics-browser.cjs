'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const stage = process.argv[4] ? path.resolve(process.argv[4]) : null;
const { chromium } = require(process.argv[2] || 'playwright');
const site = 'https://kit.chcbz.net', metrics = 'https://metrics.chcbz.net';
const sample = site+'/caption-preflight/checklist-sample.html';
const tagged = sample+'?via=kit-caption-results#checklist-pilot';
const relay = metrics+'/kit/tool-analytics-frame-v1.html';

(async () => {
  const browser = await chromium.launch({ executablePath:process.argv[3] });
  try {
    for (const [url, flag, measured] of [
      [tagged,null,true], [sample,null,false], [sample+'#classroom',null,false],
      [sample+'#checklist-pilot',null,false], [tagged.replace('#checklist-pilot','#classroom'),null,false],
      [tagged.replace('#','&caption=private-test#'),null,false],
      [tagged,'DNT',false], [tagged,'GPC',false], [tagged,'deny',false],
    ]) {
      const page = await browser.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
      const relayRequests = [], blocked = [];
      try {
        if(flag) await page.addInitScript(value => {
          if(value==='deny') localStorage.setItem('kit-portal-analytics-v1','deny');
          if(value==='DNT') Object.defineProperty(navigator,'doNotTrack',{value:'1'});
          if(value==='GPC') Object.defineProperty(navigator,'globalPrivacyControl',{value:true});
        },flag);
        await page.route('**/*',r => {
          const q=r.request(),u=new URL(q.url());
          if(q.method()==='GET' && u.origin===site && !u.pathname.startsWith('/api/')){
            if(!stage)return r.continue();
            const root=path.join(stage,'public'),file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
            assert.ok(file.startsWith(root+path.sep));
            return fs.existsSync(file)?r.fulfill({path:file}):r.abort();
          }
          if(q.method()==='GET' && [relay, metrics+'/kit/tool-analytics-frame-v1.js'].includes(u.origin+u.pathname)){
            relayRequests.push(u.href);return stage?r.fulfill({path:path.join(stage,'portal',path.basename(u.pathname))}):r.continue();
          }
          if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
            return r.fulfill({contentType:'text/javascript',body:''});
          blocked.push(u.origin+u.pathname);
          return r.abort();
        });
        await page.goto(url);
        assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),sample);
        if(measured){
          const frame=page.frames().find(f=>f.url()===relay);
          assert.ok(frame);
          await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'),null,{timeout:6000});
          const read=()=>frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2]]));
          const events=await read();
          assert.equal(events.length,1);
          assert.equal(events[0][0],'page_view');
          assert.deepEqual({...events[0][1],send_to:'stream'}, {
            send_to:'stream',page_location:sample,page_referrer:'',page_title:'caption-checklist-sample',kit_entry:'kit_caption_results'
          });
          await frame.evaluate(()=>{
            window.captionRelayChecked=false;
            window.addEventListener('message', e=>{if(e.data==='caption-relay-barrier')window.captionRelayChecked=true;});
          });
          await page.evaluate(origin=>{
            const child=document.querySelector('iframe').contentWindow;
            for(const data of [
              ['kit-ga-v1','caption-checklist-sample','page_view'],
              ['kit-ga-v1','caption-checklist-sample','kit_tool_run','kit_caption_results'],
              ['kit-ga-v1','caption-checklist-sample','page_view','other'],
              ['kit-ga-v1','caption-checklist-sample','page_view','kit_caption_results'],
            ]) child.postMessage(data,origin);
            child.postMessage('caption-relay-barrier',origin);
          },metrics);
          await frame.waitForFunction(()=>window.captionRelayChecked);
          assert.deepEqual(await read(),events);
        }else assert.deepEqual(relayRequests,[],url+' '+flag);
        assert.deepEqual(blocked,[]);
      }finally{await page.close();}
    }
    console.log('Tagged canonical page view, eight no-relay controls and intercepted analytics passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
