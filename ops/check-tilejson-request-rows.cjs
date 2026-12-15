'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net',stage=process.argv[4];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:360,height:680},extraHTTPHeaders:{DNT:'1'}});
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||/analytics|\/api\//.test(u.pathname))return r.abort();
   const path=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&require('node:fs').existsSync(path)?r.fulfill({path}):r.continue();
  });
  await p.goto(origin+'/tools/tilejson-scheme-request-row-readback/#example');
  await p.waitForFunction(()=>document.querySelector('#f-requested').value==='3/2/1');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.real=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.real++);});
  await p.click('a[href="#f-observed"]');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'f-observed');
  for(const [y,text] of [[2,'neither'],[1,'opposite'],[6,'declared']]){
   await p.fill('#f-observed','3/2/'+y);
   await p.click('#tool-run');
   assert((await p.inputValue('#tool-output')).includes(text));
  }
  assert.equal(await p.evaluate(()=>window.real),0);
  const bad='{"scheme":"xyz",'+(await p.inputValue('#f-capture')).slice(1);
  await p.fill('#f-capture',bad);
  await p.click('#tool-run');
  assert.match(await p.innerText('#tool-status'),/repeats scheme/);
  assert(await p.isHidden('#tool-output'));
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  console.log('Offline 360px TileJSON three outcomes, sample exclusion, duplicate rejection and result clearing passed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
