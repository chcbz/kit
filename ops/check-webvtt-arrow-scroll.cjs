'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.route('**/*',r=>new URL(r.request().url()).origin===site&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 await p.goto(site+'/tools/webvtt-cue-payload-arrow-review/');
 await p.context().setOffline(true);
 for(const width of [320,1024]){
  await p.setViewportSize({width,height:740});
  const line='🎙️ '+('Long line <b>text</b> 中文 '.repeat(12))+'\n';
  const source='WEBVTT\n\n00:00.000 --> 00:01.000\nFirst --> here\n'+line.repeat(100)+'Middle --> here\n'+line.repeat(100)+'Last --> here';
  const field=p.locator('#f-source');
  await field.fill(source);await p.click('#tool-run');
  for(const [id,key] of [['next','First'],['next','Middle'],['next','Last'],['next','First'],['prev','Last']]){
   await p.click('#arrow-'+id);
   const state=await field.evaluate(el=>({top:el.scrollTop,height:el.clientHeight,max:el.scrollHeight,
    selected:el.selectionStart,end:el.selectionEnd,value:el.value,focus:document.activeElement===el}));
   assert.equal(state.selected,source.indexOf('-->',source.indexOf(key)));
   assert.equal(state.end,state.selected+3);assert.equal(state.value,source);assert(state.focus);
   const expected={First:0,Middle:(state.max-state.height)/2,Last:state.max-state.height}[key];
   assert(Math.abs(state.top-expected)<state.height/2,JSON.stringify([width,key,state.top,expected]));
  }
  console.log(width,'offline wrapped text: first, middle, last, wrap and reverse passed');
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
