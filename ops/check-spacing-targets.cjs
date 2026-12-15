'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const p=await context.newPage();
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  const path='/tools/wcag-text-spacing-test-value-review/';
  await p.goto(host+'/tools/wcag-reflow-overflow-readback/');
  await p.click('a[href="'+path+'"]');
  await p.waitForURL(host+path);
  const [dl]=stage?[]:await Promise.all([p.waitForEvent('download'),p.click('a[download][href="paragraph-spacing-test.css"]')]);
  const css=fs.readFileSync(stage?stage+path+'paragraph-spacing-test.css':await dl.path(),'utf8');
  assert.equal(css,await p.textContent('pre code'));
  await p.context().setOffline(true);
  const run=async()=>{await p.click('#tool-run');return p.inputValue('#tool-output')};
  await p.fill('#f-size','16px');
  assert.equal((await run()).match(/not measured/g)?.length,4);
  await p.fill('#f-size','16.000001px');await p.fill('#f-letter','1.92px');
  assert.match(await run(),/target 1.92000012 px; measured 1.92 px \(below target\)/);
  await p.click('#tool-example');assert.match(await run(),/target 32 px; measured 24 px \(below target\)/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const sample=await p.context().newPage();
  for(const n of [16,20]){
   await sample.setContent('<style>p{font-size:'+n+'px;margin:0}'+css+'</style><div class="spacing-test"><p>Test words</p><p>Second</p></div><p>Outside</p>');
   const measurements=await sample.evaluate(()=>{
    const [a,b,c]=document.querySelectorAll('p'),s=getComputedStyle(a);
    return [s.lineHeight,b.getBoundingClientRect().top-a.getBoundingClientRect().bottom,s.letterSpacing,s.wordSpacing,getComputedStyle(c).letterSpacing];
   });
   assert.deepEqual(measurements,[n*1.5+'px',n*2,n*0.12+'px',n*0.16+'px','normal']);
   for(const [i,key] of ['size','line','para','letter','word'].entries())await p.fill('#f-'+key,String([n,...measurements][i]));
   assert.equal((await run()).match(/at least target/g)?.length,4);
  }
  console.log('320px offline: targets only, fractional boundary, legacy demo and downloaded CSS at 16/20px passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
