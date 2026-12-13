'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net',path='/redirect-desk/signoff/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
  p.setDefaultTimeout(4000);
  await p.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true);
  });
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&[path,path+'signoff.js'].includes(u.pathname))
    return r.fulfill({path:process.argv[4]+'/public'+path+(u.pathname===path?'index.html':'signoff.js')});
   return r.continue();
  });
  await p.goto(origin+path);
  await p.context().setOffline(true);
  await p.click('#start-paste');
  const fmt=p.locator('#paste-format'),text=p.locator('#signoff-pasted-map'),check=()=>p.locator('#signoff-check-pasted').press('Enter');
  const runs=()=>p.evaluate(()=>window.runs);
  const map='Redirect from\tRedirect to\tNotes\n/a,b\t/x;y\t"split\nline"\n/a,b\t/y,z\ttwo';
  await text.fill(map);await check();
  assert.match(await p.innerText('#status'),/Spreadsheet cells/);
  assert.equal(await runs(),0);
  await fmt.selectOption('tabs');await check();
  assert.equal(await runs(),1);
  assert.match(await p.innerText('#status'),/decision: 1/);
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#download')]);
  const sheet=fs.readFileSync(await dl.path(),'utf8');
  for(const part of ['/a,b','/x;y','/y,z'])assert.ok(sheet.includes(part),part);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await fmt.selectOption('semi');
  assert(await p.isHidden('#output'));assert(await p.isHidden('#review-offer'));
  await check();assert.match(await p.innerText('#status'),/Cannot split/);
  await text.fill('Redirect from;Redirect to\n/a;"/b;c"\n/a;/d');
  await check();assert((await p.innerText('#choices')).includes('/b;c'));
  assert.equal(await runs(),2);
  await text.fill('Redirect from;Redirect to\n/a;/b;c');await check();
  assert.match(await p.innerText('#status'),/record 2 has 3/);
  await fmt.selectOption('tabs');
  await text.fill('Redirect from\tRedirect to\n/old-rug\t/products/rug\n/old-rug\t/collections/rugs');
  await check();assert.match(await p.innerText('#status'),/Fictional example/);
  assert(await p.isHidden('#review-offer'));assert.equal(await runs(),2);
  console.log('PASS offline spreadsheet paste, quoted fields, worksheet, stale state, wrong separator and example exclusion.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
