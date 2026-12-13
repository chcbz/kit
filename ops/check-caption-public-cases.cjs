'use strict';
const assert = require('node:assert/strict');
const origin='https://kit.chcbz.net',base=origin+'/caption-preflight/';
const cases=[
  ['webvtt-for-html-video.html','#literal-browser-test'],
  ['srt-upload-troubleshooting.html','#thai-font-test'],
  ['utf8/','#thai-srt'],
  ['utf8/','?example=windows-874#convert-title']
];
(async()=>{
  const browser=await require(process.argv[2]||'playwright').chromium.launch({executablePath:process.argv[3]});
  try{
    const p=await browser.newPage({serviceWorkers:'block'});
    p.setDefaultTimeout(6000);
    const posts=[];
    await p.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(r.request().method()!=='GET'){posts.push(u.origin);return r.abort();}
      if([origin,'https://metrics.chcbz.net'].includes(u.origin)&&!u.pathname.startsWith('/api/'))return r.continue();
      if(u.origin==='https://www.googletagmanager.com')return r.fulfill({contentType:'application/javascript',body:'/* intercepted */'});
      return r.abort();
    });
    for(const [path,suffix] of cases){
      const canonical=base+path;
      await p.goto(canonical+suffix);
      const relay=await (await p.locator('iframe.kit-analytics-frame').elementHandle()).contentFrame();
      await relay.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'&&x[1]==='page_view'));
      if(path==='webvtt-for-html-video.html'){
        await p.click('#literal-check');
        await p.waitForSelector('#literal-output li');
      }
      if(path==='utf8/'&&suffix.startsWith('?')){
        await p.check('#reviewed');
        await Promise.all([p.waitForEvent('download'),p.click('#download')]);
      }
      const events=await relay.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2]]));
      assert.deepEqual(events.map(x=>x[0]),['page_view']);
      assert.equal(events[0][1].page_location,canonical);
      assert.equal(events[0][1].page_referrer,'');
      assert.doesNotMatch(JSON.stringify(events),/windows-874|literal-browser-test|thai-font-test|ทดสอบ|\.srt|\.vtt|sales>/);
      for(const extra of ['?private=example#'+suffix.split('#')[1],suffix+'-private']){
        await p.goto('about:blank');
        await p.goto(canonical+extra);
        assert.equal(await p.locator('iframe.kit-analytics-frame').count(),0);
      }
    }
    await p.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>true}));
    for(const [path,suffix] of cases){
      await p.goto(base+path+suffix);
      assert.equal(await p.locator('iframe.kit-analytics-frame').count(),0);
    }
    assert.deepEqual(posts,[]);
    console.log('PASS: four canonical views only; unknown queries/fragments and GPC suppressed. Analytics intercepted.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
