'use strict';
// Exercise the actual file inputs without analytics or any uploads.
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
const tools=['caption-drift-two-anchor','audacity-label-ranges','delivery-hash-compare',
 'clip-subtitle-extract','srt-paper-edit','srt-webvtt-export','lyric-lrc-subtitles'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try {
  const ctx=await browser.newContext({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   return u.origin===origin&&r.request().method()==='GET'&&!/analytics|^\/api\//.test(u.pathname)?r.continue():r.abort();
  });
  let failures=0,inputs=0;
  for(const tool of tools){
   const page=await ctx.newPage();
   await page.goto(origin+'/tools/'+tool+'/');
   for(const picker of await page.locator('input[type=file]').all()){
    inputs++;
    const id=await picker.getAttribute('id');
    const field=page.locator(id==='manifest-dst'?'#f-dst':'#f-src');
    const sample=await field.getAttribute('data-guide-value')||(tool==='lyric-lrc-subtitles'?'[00:01.00]First':'1\n00:00:01,000 --> 00:00:03,000\nFirst');
    assert.ok(sample,tool);
    const status=page.locator('#tool-status');
    async function open(text){
     await picker.setInputFiles({name:'check.'+(await picker.getAttribute('accept')).split(',')[0].slice(1),mimeType:'text/plain',buffer:Buffer.from(text)});
     await page.waitForFunction(()=>! /^(Reading|Opening) /.test(document.querySelector('#tool-status').textContent));
     return status.innerText();
    }
    const msg=await open(sample);
    console.log(tool,id,Buffer.byteLength(sample),msg);
    if(await field.inputValue()!==sample||!msg.includes('opened locally')){failures++;continue;}
    const limit=Number(await field.getAttribute('data-kit-text-limit'));
    assert.equal(limit,160000);
    if(tool==='clip-subtitle-extract'){
     const exact=sample.padEnd(limit,'x');
     assert.match(await open(exact),/opened locally/);
     assert.equal(await field.inputValue(),exact);
    }
    assert.match(await open('a'.repeat(limit+1)),/160,000/);
    assert.match(await open('a'.repeat(limit*4+4)),/too large|smaller/);
    assert.match(await open(sample),/opened locally/);
    assert.equal(await field.inputValue(),sample);
   }
   await page.close();
  }
  assert.equal(inputs,8);assert.equal(failures,0);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
