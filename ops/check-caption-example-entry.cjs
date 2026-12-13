'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net',url=origin+'/caption-preflight/',relay='https://metrics.chcbz.net';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
  p.setDefaultTimeout(6000);
  const stage=process.argv[4],blocked=[];
  await p.addInitScript(()=>{
   if(window.top===window&&sessionStorage.getItem('dnt'))Object.defineProperty(navigator,'doNotTrack',{value:'1'});
  });
  await p.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url());
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({contentType:'text/javascript',body:'/* stub */'});
   if(![origin,relay].includes(u.origin)||q.method()!=='GET'||u.pathname.startsWith('/api/')){blocked.push(u.pathname);return r.abort();}
   const file=new Map([[url,'public/caption-preflight/index.html'],[url+'ui.js','public/caption-preflight/ui.js'],[url+'checker.js','public/caption-preflight/checker.js'],
     [origin+'/portal-assets/tool-analytics-v1.js','portal/tool-analytics-v1.js']]).get(u.origin+u.pathname);
   if(stage&&file)return r.fulfill({path:stage+'/'+file});
   return r.continue();
  });
  const open=async suffix=>{await p.goto('about:blank');await p.goto(url+suffix)};
  const events=async n=>{
   const frame=await (await p.locator('.kit-analytics-frame').elementHandle()).contentFrame();
   await frame.waitForFunction(n=>window.dataLayer?.filter(x=>x[0]==='event').length>=n,n,{polling:50});
   const data=await frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],{...x[2]}]));
   assert.doesNotMatch(JSON.stringify(data),/PRIVATE|example=|#results/);
   for(const [,payload] of data){assert.equal(payload.page_location,url);assert.equal(payload.page_referrer,'');}
   assert.deepEqual(data.map(x=>x[0]),['page_view','kit_tool_run'].slice(0,n));
  };
  const raw='1\n00:00:00,000 --> 00:00:01,000\nPRIVATE\n';
  for(const name of ['srt-touching','srt-overlap','srt-nested-overlap','srt-stacked-overlap','srt-blink-gap','japanese-line','japanese-wrap','emoji-split','emoji-joined','duration-errors','long-cue']){
   await open('?example='+name+'#results');
   await events(1);
   assert(await p.isVisible('#example-next'),name);
   const pos=await p.locator('#own-paste').boundingBox();
   assert(pos.y>=0&&pos.y+pos.height<=568,JSON.stringify({name,pos}));
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await p.context().setOffline(true);
   if(name==='srt-blink-gap')assert.match(await p.innerText('#example-rules'),/41 ms gap/);
   if(name.startsWith('emoji-')){
    assert.equal((await p.innerText('#rows')).includes('Split character'),name==='emoji-split');
    assert.match(await p.innerText('#summary'),/^1 cues checked/);
   }
   if(name==='japanese-wrap')assert.match(await p.innerText('#example-rules'),/18 CPS/);
   await p.locator('#own-paste').press('Enter');
   assert.equal(await p.evaluate(()=>document.activeElement.id),'paste');
   await p.fill('#paste',raw);await p.click('#run');
   assert(await p.isHidden('#example-next'));
   await events(2);
   await p.context().setOffline(false);
  }
  for(const invalid of [false,true]){
   await open('?example=srt-stacked-overlap#results');
   await events(1);
   const [picker]=await Promise.all([p.waitForEvent('filechooser'),p.locator('#own-file').press('Enter')]);
   await picker.setFiles({name:'PRIVATE.srt',mimeType:'text/plain',buffer:Buffer.from(invalid?'bad':raw)});
   await p.waitForFunction(id=>document.activeElement.id===id,invalid?'error':'title');
   assert(await p.isHidden('#example-next'));
   if(invalid)assert(await p.isHidden('#results'));else assert.match(await p.innerText('#summary'),/^1 cues checked/);
  }
  for(const suffix of ['?example=duration-errors&private=1#results','?example=long-cue#other','?example=emoji-split&private=1#results','?example=emoji-joined#unknown','?example=srt-stacked-overlap&private=1#results','?example=srt-overlap#unknown','?example=srt-overlap-copy#results']){
   await open(suffix);assert.equal(await p.locator('.kit-analytics-frame').count(),0);
  }
  await p.evaluate(()=>sessionStorage.setItem('dnt','yes'));
  await open('?example=srt-stacked-overlap#results');
  assert.equal(await p.locator('.kit-analytics-frame').count(),0);
  assert.deepEqual(blocked,[]);
  console.log('PASS 11 demo entries at 320px, offline paste, active settings, file/error focus, canonical events, unknowns and DNT. Collection stubbed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
