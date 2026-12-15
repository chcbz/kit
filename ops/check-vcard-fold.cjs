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
  await p.goto(host+'/tools/vcard-folded-line-octet-readback/');
  await p.context().setOffline(true);
  for(const [line,bytes,expected] of [
   ['NOTE:'+'あ'.repeat(24),77,'NOTE:'+'あ'.repeat(23)+'\r\n あ\r\n'],
   ['FN:'+'a'.repeat(70)+'李',76,'FN:'+'a'.repeat(70)+'\r\n 李\r\n']
  ]){
   await p.fill('#f-data',line);
   await p.click('#tool-run');
   assert((await p.inputValue('#tool-output')).includes(String(bytes)));
   const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#vcard-refold')]);
   assert.equal(fs.readFileSync(await dl.path(),'utf8'),expected);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.fill('#f-data',' orphan');
  await p.click('#tool-run');
  await p.click('#vcard-refold');
  assert.match(await p.innerText('#vcard-refold-status'),/orphan/);
  await p.click('#tool-example');
  await p.click('#tool-run');
  assert(await p.isEnabled('#vcard-refold'));
  console.log('Offline UTF-8 downloads, orphan guard and 320px layout passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
