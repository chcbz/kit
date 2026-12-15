'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  await p.goto(host+'/tools/cbor-sequence-item-boundary-review/');
  await p.context().setOffline(true);
  const tail='#cbor-tail',field='#f-data';
  const run=async data=>{await p.fill(field,data);await p.click('#tool-run');};
  for(const [prefix,bad,count] of [
   ['  0 1\n82 02 03  ','62 C3',2],['','FF 01',0],
   ['01 '.repeat(101),'BF 01 FF',101],['9F 00 FF\t','18',1]
  ]){
   await run(prefix+bad+'  ');
   assert((await p.innerText('#tool-status')).includes('Complete items: '+count+'.'));
   assert(await p.isHidden('#tool-result'));
   await p.click(tail);
   assert.equal(await p.$eval(field,e=>e.value.slice(e.selectionStart,e.selectionEnd)),bad);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await p.fill(field,'01');
   assert(await p.isHidden(tail));
  }
  await run('01 82 02 03 62 C3 A9');
  assert.match(await p.inputValue('#tool-output'),/3: \[4, 7\) text string/);
  assert(await p.isHidden(tail));
  await run('0');
  assert(await p.isHidden(tail));
  await run('62 C3');
  await p.click('#tool-example');
  assert(await p.isHidden(tail));
  console.log('Offline CBOR 320px: exact tail selections, reset and complete sequence passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
