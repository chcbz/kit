'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const base='https://kit.chcbz.net/caption-preflight/';
const pageUrl=base+'worked-example.html#resolve-srt-blink';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
  p.setDefaultTimeout(5000);
  const blocked=[];
  await p.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if (u.origin==='https://kit.chcbz.net'&&u.pathname==='/portal-assets/tool-analytics-v1.js')return route.abort();
   if(!u.href.startsWith(base)||req.method()!=='GET'||u.pathname.endsWith('.webm')){
    blocked.push(u.pathname);return route.abort();
   }
   if(process.argv[4]&&/\/(worked-example\.html|gap-compare-v1\.js)$/.test(u.pathname))
    return route.fulfill({path:process.argv[4]+'/'+u.pathname.split('/').pop()});
   return route.continue();
  });
  await p.goto(pageUrl);
  const panel=p.locator('#compare-cue-gaps'), field=panel.locator('input'), results=panel.locator('tbody td:last-child');
  await panel.waitFor();
  const box=await field.boundingBox();
  assert.ok(box.y>=0&&box.y+box.height<640);
  for(const [name,key] of [['overlap','overlapSample'],['touching','touchingSample'],['40ms-gap','blinkGapSample']]){
    const file=await p.request.get(base+'fictional-'+name+'.srt');
    assert.equal((await file.text()).trimEnd(),await p.evaluate(k=>CaptionPreflight[k],key));
  }
  await p.context().setOffline(true);
  const overlap='Time overlap', short='Short cue gap';
  assert.deepEqual(await results.allTextContents(),[overlap,short,short]);
  for(const [v,expected] of [[40,[overlap,short,'Meets gap']],[0,[overlap,'Gap check off','Gap check off']],[41,[overlap,short,short]]]){
    await panel.locator('button[value="'+v+'"]').press('Enter');
    assert.deepEqual(await results.allTextContents(),expected);
    assert.equal(await field.inputValue(),String(v));
  }
  for (const v of ['','-1','0.5','10001']){
    await field.fill(v);
    assert.equal(await field.getAttribute('aria-invalid'),'true');
    assert.deepEqual(await results.allTextContents(),['—','—','—']);
  }
  await field.fill('1');
  assert.deepEqual(await results.allTextContents(),[overlap,short,'Meets gap']);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.deepEqual(blocked,[]);
  console.log('320px: live SRT fixtures match, 0/1/40/41 ms, invalid input recovery, offline keyboard, no tracking or video request.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
