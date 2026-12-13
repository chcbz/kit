'use strict';
const assert = require('node:assert/strict'), path = require('node:path');
const host='https://kit.chcbz.net', base='/caption-preflight/', guide=base+'webvtt-for-html-video.html';
const assets=[guide,base+'italics-literal.vtt',base+'italics-markup.vtt',base+'webvtt-italics-v1.js','/portal-assets/tool-analytics-v1.js'];
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try {
  const p=await browser.newPage({viewport:{width:320,height:700},serviceWorkers:'block'});
  p.setDefaultTimeout(6000);
  const requests=[];
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(u.origin===host&&assets.includes(u.pathname)&&process.argv[4]){
    const rel=u.pathname===assets[4]?'portal/tool-analytics-v1.js':'public'+u.pathname;
    return r.fulfill({path:path.join(process.argv[4],rel),contentType:rel.endsWith('.vtt')?'text/vtt':rel.endsWith('.js')?'application/javascript':'text/html; charset=utf-8'});
   }
   if([host,'https://metrics.chcbz.net'].includes(u.origin))return r.continue();
   if(u.origin==='https://www.googletagmanager.com')return r.fulfill({contentType:'application/javascript',body:'/* intercepted */'});
   return r.abort();
  });
  await p.goto(host+guide+'#webvtt-italic-tags');
  const relay=await (await p.locator('.kit-analytics-frame').elementHandle()).contentFrame();
  await relay.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='page_view'),null,{polling:50});
  const pairs=await p.evaluate(async()=>{
   const load=async name=>new Promise((resolve,reject)=>{
    const v=document.createElement('video'),t=document.createElement('track');
    v.hidden=true;t.kind='captions';t.srclang='en';
    t.onload=()=>{
     const c=t.track.cues[0],f=c.getCueAsHTML();
     resolve([t.track.cues.length,c.startTime,c.endTime,f.textContent,f.querySelectorAll('i').length]);v.remove();
    };
    t.onerror=()=>reject(Error(name));t.src='italics-'+name+'.vtt';v.append(t);document.body.append(v);t.track.mode='hidden';
   });
   return Promise.all(['markup','literal'].map(load));
  });
  assert.deepEqual(pairs,[[1,1,3,'Quiet',1],[1,1,3,'<i>Quiet</i>',0]]);
  await p.context().setOffline(true);
  p.on('request',r=>requests.push(r.url()));
  const input=p.locator('#vtt-italic-input'),out=p.locator('#vtt-italic-result');
  const draft='<i>private marker</i> &lt;i&gt; <img src="/private-marker">';
  await input.fill(draft);await p.click('#vtt-italic-compare');
  assert.match(await out.innerText(),/elements: 1.*no\.[\s\S]*elements: 0.*yes\./);
  assert.equal(await input.inputValue(),draft);
  await p.click('#vtt-italic-run');
  assert.match(await out.innerText(),/^Your cue .*elements: 1.*yes\.$/);
  assert.equal(await p.locator('#vtt-italic-result *').count(),0);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await input.fill('00:01.000 --> 00:02.000\nText');
  assert.equal(await out.innerText(),'');await p.click('#vtt-italic-run');assert.match(await out.innerText(),/only the text/);
  await p.click('#vtt-italic-clear');assert.equal(await input.inputValue(),'');assert.equal(await out.innerText(),'');
  const events=await relay.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2]]));
  assert.deepEqual(events.map(x=>x[0]),['page_view']);assert.equal(events[0][1].page_location,host+guide);
  assert.doesNotMatch(JSON.stringify(events),/private|webvtt-italic-tags/);assert.deepEqual(requests,[]);
  console.log('320px: 2 native tracks, mixed cue, offline draft, invalid input, clear and isolated canonical page view passed');
 } finally {await browser.close()}
})();
