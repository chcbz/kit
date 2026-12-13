'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]);
const base='https://kit.chcbz.net/caption-preflight/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:640}});
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const url=r.request().url();
   if(!url.startsWith(base)||r.request().method()!=='GET')return r.abort();
   const path=new URL(url).pathname;
   if(process.argv[4]&&(/\/$|checker\.js$|troubleshooting\.html$/.test(path)))
    return r.fulfill({path:process.argv[4]+path+(path.endsWith('/')?'index.html':'')});
   return r.continue();
  });
  await p.addInitScript(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  await p.goto(base+'srt-upload-troubleshooting.html#srt-clock-range');
  const bad=await p.locator('#srt-clock-range ~ pre').first().textContent();
  assert.match(bad,/00:60:00,000/);
  for(const converter of [false,true]){
   await p.goto(base+(converter?'utf8/':''));
   const input=p.locator(converter?'#source':'#file');
   const status=p.locator(converter?'#status':'#error');
   await input.setInputFiles({name:'hidden.srt',mimeType:'text/plain',buffer:Buffer.from(bad)});
   await status.filter({hasText:/Timing line 2: Start minutes must be 00–59. End seconds must be 00–59/}).waitFor();
   assert.doesNotMatch(await status.innerText(),/hidden|chapter/);
   assert.equal(await p.evaluate(()=>window.runs),0);
   assert(await p.locator('#download').isHidden());
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  }
  console.log('Guide fixture, SRT and UTF-8 copy: both fields diagnosed; no export, input echo or run.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
