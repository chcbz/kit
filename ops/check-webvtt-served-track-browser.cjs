'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const base='https://kit.chcbz.net/caption-preflight/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const fixture=base+'renamed-subrip-example.vtt';
  const source=await fetch(fixture);
  assert.equal(source.status,200);
  assert.match(await source.text(),/^1\r?\n00:00:01,000/);
  const p=await browser.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
  p.setDefaultTimeout(11000);
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  const tracks=[],blocked=[];
  p.on('request',q=>{if(q.resourceType()==='texttrack')tracks.push(q.url());});
  await p.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url());
   if(q.method()==='GET'&&u.origin===new URL(base).origin&&!u.pathname.startsWith('/api/')){
    return r.continue();
   }
   blocked.push([q.method(),u.origin]);return r.abort();
  });
  const guide=base+'webvtt-for-html-video.html';
  const plain=await browser.newPage({javaScriptEnabled:false,viewport:{width:360,height:640}});
  try{
   await plain.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
   assert.equal((await plain.goto(guide)).status(),200);
   const triage=plain.getByRole('region',{name:'WebVTT captions not showing? Find the first failing step'});
   for(const [name,hash] of [['Compare with a minimal native player','#classroom-starter'],['Compare a disabled track with the same track enabled for reading','#disabled-text-track'],['Try three 200 responses side by side','#served-vtt-check'],['check cross-origin permissions','#cdn-captions']]){
    await triage.getByRole('link',{name,exact:true}).click();
    assert.equal(plain.url(),guide+hash);
    assert.equal(await plain.locator(hash).count(),1);
   }
   assert.equal(await plain.evaluate(()=>document.documentElement.scrollWidth),360);
   assert.equal(await plain.locator('link[rel=canonical]').getAttribute('href'),guide);
   assert.equal(await plain.locator('link[type="application/rss+xml"][href$="/caption-field-notes.rss"]').count(),1);
  }finally{await plain.close();}
  await p.goto(guide);
  const modeLink=p.getByRole('link',{name:'Compare a disabled track with the same track enabled for reading'});
  await modeLink.focus();
  await p.keyboard.press('Enter');
  assert.equal(p.url(),guide+'#disabled-text-track');
  const mode=p.locator('#track-mode-check'), modeResult=p.locator('#track-mode-result');
  const good=base+'captions-example.vtt';
  for(const status of [200,404,200]){
   const before=tracks.length;
   await mode.focus();
   await p.keyboard.press('Enter');
   await modeResult.filter({hasText:'Disabled mode: not loaded; cue list unavailable.'}).waitFor();
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   assert.equal(tracks.length,before,'the disabled control must not fetch a track');
   assert.deepEqual(await p.locator('#track-mode-fixture track').evaluate(e=>[e.track.mode,e.readyState,e.track.cues]),['disabled',0,null]);
   if(status===404)await p.route(good,r=>r.fulfill({status,contentType:'text/vtt',body:'Missing'}),{times:1});
   const [response]=await Promise.all([
    p.waitForResponse(r=>r.url()===good&&r.request().resourceType()==='texttrack'),
    p.keyboard.press('Enter'),
   ]);
   assert.equal(response.status(),status);
   await modeResult.filter({hasText:status===200?/Hidden mode: loaded 1 cue.*does not show captions/:/Hidden mode: the track request or parse failed/}).waitFor();
   assert.equal(tracks.length,before+1);
   assert.equal(await p.locator('#track-mode-fixture > *').count(),0);
   assert.equal(await mode.textContent(),'Attach the disabled sample');
   assert.equal(await mode.evaluate(e=>document.activeElement===e),true);
  }
  tracks.length=0;
  await p.getByRole('link',{name:'Compare a working WebVTT response',exact:true}).click();
  assert.equal(p.url(),guide+'#served-vtt-check');
  assert.deepEqual(tracks,[]);
  const button=p.getByRole('button',{name:'Compare the three track responses'});
  const result=p.locator('#served-track-results');
  for(let i=0;i<2;i++){
   const [vtt,html,renamed]=await Promise.all([
    p.waitForResponse(r=>r.url()===base+'captions-example.vtt'&&r.request().resourceType()==='texttrack'),
    p.waitForResponse(r=>r.url()===guide&&r.request().resourceType()==='texttrack'),
    p.waitForResponse(r=>r.url()===fixture&&r.request().resourceType()==='texttrack'),
    button.click(),
   ]);
   assert.equal(vtt.status(),200);
   assert.match(vtt.headers()['content-type'],/^text\/vtt\b/);
   assert.equal(html.status(),200);
   assert.match(html.headers()['content-type'],/^text\/html\b/);
   assert.equal(renamed.status(),200);
   assert.match(renamed.headers()['content-type'],/^text\/vtt\b/);
   await p.waitForFunction(()=>/WebVTT file: loaded 1 cue\. HTML page: rejected by the browser\. Renamed SRT: rejected by the browser\./.test(document.querySelector('#served-track-results').textContent));
   assert.match(await result.textContent(),/not a playback test/);
   assert.equal(await p.locator('#served-track-fixtures > *').count(),0);
  }
  assert.equal(tracks.length,6);
  const mislabeled=base+'captions-example.vtt?type=srt';
  await p.goto(base+'srt-upload-troubleshooting.html');
  await p.getByRole('link',{name:'check the actual response before selecting the parser'}).click();
  assert.equal(p.url(),guide+'#served-format-not-url');
  const servedButton=p.getByRole('button',{name:'Check the response labeled type=srt'});
  const servedResult=p.locator('#served-format-results');
  await p.route(mislabeled,route=>route.fulfill({
   status:200,contentType:'text/vtt',body:'1\n00:00:01,000 --> 00:00:03,000\nSynthetic mismatch\n',
  }),{times:1});
  await servedButton.click();
  await servedResult.filter({hasText:/does not have the expected WebVTT/}).waitFor();
  assert.equal(tracks.length,6,'a mismatched body must not be passed to the track test');
  await servedButton.click();
  await servedResult.filter({hasText:/200 text\/vtt.*first line starts with WEBVTT.*loaded 1 cue/}).waitFor();
  assert.equal(tracks.at(-1),mislabeled);
  assert.equal(await p.locator('#served-track-fixtures > *').count(),0);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.deepEqual(blocked,[]);
  const handoff=p.getByRole('region',{name:'After the track loads, check the format you deliver'});
  await handoff.getByRole('link',{name:/check written line limits/}).click();
  assert.equal(new URL(p.url()).hash,'#written-line-budget');
  await handoff.getByRole('link',{name:/check the original SRT locally/}).click();
  assert.equal(p.url(),base+'?via=kit-webvtt-guide#caption-input-heading');
  await p.waitForLoadState('load');
  await p.waitForFunction(()=>typeof document.querySelector('#file')?.onchange==='function');
  await p.locator('#file').setInputFiles({name:'fictional-handoff.srt',mimeType:'text/plain',
   buffer:Buffer.from('1\n00:00:01,000 --> 00:00:03,000\nFictional handoff.\n')});
  await p.locator('#summary').filter({hasText:/^1 cues checked/}).waitFor();
  await p.goto(guide+'#caption-handoff');
  await handoff.getByRole('link',{name:/preview the reusable checklist/}).click();
  assert.equal(p.url(),base+'checklist-sample.html#checklist-pilot');
  const pilot=p.locator('#checklist-pilot');
  assert.match(await pilot.innerText(),/US\$19[\s\S]*one English(?:-language)? SRT delivery (?:brief|spec)/);
  await pilot.getByRole('link',{name:/Ask about the US\$19 checklist pilot/}).click();
  assert.equal(p.url(),new URL('/inquire/?tool=caption-preflight',base).href);
  await p.waitForLoadState('domcontentloaded'); // Inquiry presets are applied by the DOMContentLoaded handler.
  assert.equal(await p.locator('#inquiry-tool').inputValue(),'caption-preflight');
  assert.equal(await p.locator('input[type=email]').inputValue(),'');
  assert.equal(await p.locator('textarea').inputValue(),'');
  assert.ok(blocked.every(([method])=>method==='GET'));
  console.log('Live 360px Chromium: disabled/hidden request control, load failure and retry, native tracks, format mismatch, free SRT input and blank US$19 inquiry verified; no submission.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
