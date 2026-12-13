'use strict';
const assert=require('node:assert/strict');
const site='https://kit.chcbz.net', base=site+'/caption-preflight/', guide=base+'worked-example.html';
const relay='https://metrics.chcbz.net', jump='?via=kit-srt-timing#caption-input-heading';
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
  p.setDefaultTimeout(6500);
  const posts=[];
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(req.method()!=='GET'||u.pathname.startsWith('/api/')){posts.push(u.pathname);return r.abort();}
   if(process.argv[4]){
    const path=new Map([[guide,'public/caption-preflight/worked-example.html'],[base,'public/caption-preflight/index.html'],
      [site+'/portal-assets/tool-analytics-v1.js','portal/tool-analytics-v1.js'],
      [relay+'/kit/tool-analytics-frame-v1.js','portal/tool-analytics-frame-v1.js']]).get(u.origin+u.pathname);
    if(path)return r.fulfill({path:process.argv[4]+'/'+path});
   }
   if(u.origin===site||u.origin===relay)return r.continue();
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({contentType:'application/javascript',body:'/* intercepted */'});
   return r.abort();
  });
  async function events(n=1){
   const f=await p.frameLocator('.kit-analytics-frame').locator('html').elementHandle().then(h=>h.ownerFrame());
   await f.waitForFunction(n=>window.dataLayer?.filter(x=>x[0]==='event').length>=n,n,{polling:50,timeout:5000});
   assert.doesNotMatch(await f.evaluate(()=>JSON.stringify(window.dataLayer)),/private[.]srt|PERSONAL_TEST|EXAMPLE-HIDDEN|kit-srt-timing|#resolve-srt-blink/);
   return f.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2].page_location,x[2].page_referrer,x[2].kit_entry||null]));
  }
  const open=async (url,ref)=>{await p.goto('about:blank');await p.goto(url,{referer:ref});};
  await open(guide+'#resolve-srt-blink','https://github.com/EXAMPLE-HIDDEN/1234');
  const github=[['page_view',guide,'','github_origin']];
  assert.deepEqual(await events(),github);
  await p.locator('#gap-threshold').fill('3761');
  await p.locator('#compare-cue-gaps button[value="40"]').click();
  await p.waitForTimeout(180);
  assert.deepEqual(await events(),github);
  await p.locator('#compare-cue-gaps a').click();
  assert.equal(p.url(),base+jump);
  const view=['page_view',base,'','kit_srt_timing_guide'];
  assert.deepEqual(await events(),[view]);
  await p.locator('#file').setInputFiles({name:'private.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:01,000 --> 00:00:02,000\nPERSONAL_TEST\n')});
  await p.locator('#summary').filter({hasText:/^1 cues checked/}).waitFor();
  await p.getByText('Or paste SRT text',{exact:true}).click();
  await p.locator('#paste').fill('1\n00:00:01,000 --> 00:00:03,000\nPERSONAL_TEST\n');
  await p.locator('#run').click();
  assert.deepEqual(await events(2),[view,['kit_tool_run',base,'','kit_srt_timing_guide']]);
  for(const url of [guide+'#srt-overlap',guide+'#resolve-srt-blink']){
   await open(url,'https://github.com.example.org/');
   assert.deepEqual(await events(),[['page_view',guide,'',null]]);
  }
  for(const url of [guide+'#unknown',guide+'?x=123#resolve-srt-blink',base+jump.replace('#','&x=123#'),base+jump.replace('#caption-input-heading','#results')]){
   await open(url);assert.equal(await p.locator('.kit-analytics-frame').count(),0);
  }
  await p.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
  for(const url of [guide+'#resolve-srt-blink',base+jump]){
   await open(url);assert.equal(await p.locator('.kit-analytics-frame').count(),0);
  }
  assert.deepEqual(posts,[]);
  console.log('Timing guide: view-only demos, exact GitHub origin, fixed handoff and non-demo use, malformed links and privacy opt-out verified. Collector intercepted.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
