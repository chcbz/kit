'use strict';
const {chromium}=require(process.argv[2]),assert=require('node:assert/strict'),fs=require('node:fs');
const stage=process.argv[4],host='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block'});
  p.setDefaultTimeout(6000);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||u.pathname.includes('analytics')||u.pathname.startsWith('/api/'))return route.abort();
   const path=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(path)?route.fulfill({path}):route.continue();
  });
  await p.goto(host+'/tools/postgres-sequence-setval-next-preview/');
  await p.waitForSelector('#tool-run:enabled');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.runs++)});
  const output=p.locator('#tool-output');
  for(const [id,re] of [['restoredSequence',/42 .*already exists/],['advanced',/43\. Beyond MAX/],['gap',/41\. MAX\(id\) alone cannot tell/],['wrap',/^First nextval: 2 \(cycle wrap\)\.$/]]){
   await p.locator('[data-kit-demo="'+id+'"]').click();
   assert.match(await output.inputValue(),re);
  }
  assert.equal(await p.inputValue('#f-edge'),'');
  assert.equal(await p.evaluate(()=>window.runs),0);
  await p.fill('#f-edge','2');await p.click('#tool-run');
  assert.match(await output.inputValue(),/cycle wrap.*Matches MAX/);
  assert.equal(await p.evaluate(()=>window.runs),1);
  await p.fill('#f-edge','42.1');await p.click('#tool-run');
  assert(await output.isHidden());
  assert.match(await p.innerText('#tool-status'),/integer/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px offline: restore, advance, unknown, wrap, invalid boundary and sample exclusions passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
