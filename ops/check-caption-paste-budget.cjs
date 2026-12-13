'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net',url=origin+'/caption-preflight/';
const stage=process.env.KIT_TEST_PORTAL_OUT;
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
  p.setDefaultTimeout(8000);
  await p.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true);
  });
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(r.request().method()!=='GET'||u.origin!==origin||u.pathname.startsWith('/api/'))return r.abort();
   if(stage&&['/caption-preflight/','/caption-preflight/ui.js'].includes(u.pathname))
    return r.fulfill({path:stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'')});
   return r.continue();
  });
  await p.goto(url);
  await p.context().setOffline(true);
  await p.click('#srt-paste summary');
  const box=p.locator('#paste'),meter=p.locator('#paste-size'),run=p.locator('#run');
  const first='1\n00:00:00,000 --> 00:00:02,000\nGood.';
  const second='2\n00:00:01,000 --> 00:00:03,000\nOverlap.';
  const exact=first.padEnd(524286,' ')+'\n\n';
  const check=async text=>{
   await box.fill('');await box.focus();await p.keyboard.insertText(text);
   assert.equal((await box.inputValue()).length,text.length);
   await run.click();
  };
  await check(exact);
  assert.match(await meter.innerText(),/^524,288 \/ 524,288/);
  assert.match(await p.innerText('#summary'),/0 findings/);
  assert.equal(await p.evaluate(()=>window.runs),1);
  for(const text of [exact+second,first.padEnd(524286,' ')+'字']){
   await check(text);
   assert.match(await meter.innerText(),/Over 512 KiB/);
   assert.match(await p.innerText('#error'),/512 KiB/);
   assert.ok(await p.locator('#results').isHidden());
   assert.ok(await p.locator('#download').isHidden());
   assert.equal(await p.evaluate(()=>window.runs),1);
  }
  await check(first+'\n\n'+second);
  assert.match(await p.innerText('#rows'),/Time overlap/);
  assert.equal(await p.evaluate(()=>window.runs),2);
  await box.fill('字😀');
  assert.match(await meter.innerText(),/^7 \/ 524,288/);
  await p.click('#clear-input');
  assert.match(await meter.innerText(),/^Paste up to/);
  assert.equal(await box.inputValue(),'');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  console.log('320px offline: exact 512 KiB, tail cue, UTF-8 overflow, no stale results or extra run, recovery and reset passed.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
