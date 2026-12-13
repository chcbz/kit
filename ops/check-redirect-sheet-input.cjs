'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net',path='/redirect-desk/check.html';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block'});
  p.setDefaultTimeout(5000);
  const errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    Object.defineProperty(navigator,'doNotTrack',{value:'1'});
    window.runs=0;
    document.addEventListener('kit:real-tool-run',()=>window.runs++,true);
  });
  let offline=false;
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(offline){requests.push(u.pathname);return r.abort();}
    if(u.origin!==site||u.pathname.startsWith('/api/')||r.request().method()!=='GET')return r.abort();
    if(process.argv[4]&&[path,'/redirect-desk/signoff/signoff.js'].includes(u.pathname))
      return r.fulfill({path:process.argv[4]+'/public'+u.pathname});
    return r.continue();
  });
  await p.goto(site+path+'#paste-csv');
  offline=true;await p.context().setOffline(true);
  const text=p.locator('#pasted-map'),fmt=p.locator('#paste-format'),run=()=>p.locator('#check-pasted').press('Enter');
  const runs=()=>p.evaluate(()=>window.runs);
  const result=p.locator('#result');
  await text.fill('Redirect from\tRedirect to\n/a,b\t/x;y\n/a,b\t/y,z');
  await run();
  assert.match(await p.innerText('#notice'),/Spreadsheet cells/);
  assert.ok(await result.isHidden());
  await fmt.selectOption('tabs');
  await run();
  assert.match(await p.innerText('#summary'),/Pasted spreadsheet cells · 2 records · 2 flagged/);
  assert.ok(await p.locator('#offer').isVisible());
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#signoff-download')]);
  const sheet=fs.readFileSync(await download.path(),'utf8');
  for(const fragment of ['/a,b','/x;y','/y,z'])assert.ok(sheet.includes(fragment));
  assert.equal(await runs(),1);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await fmt.selectOption('semi');
  for(const id of ['result','offer','signoff-next'])assert.ok(await p.isHidden('#'+id));
  await run();
  assert.match(await p.innerText('#notice'),/Cannot split/);
  await text.fill('Redirect from;Redirect to\n/a;"/b;c"\n"/b;c";/a');
  await run();
  assert.match(await p.innerText('#rows'),/loop/i);
  assert.equal(await runs(),2);
  await text.fill('Redirect from;Redirect to\n/old;/new;unexpected');
  await run();
  assert.match(await p.innerText('#notice'),/record 2 has 3 fields/);
  assert.ok(await result.isHidden());
  await fmt.selectOption('tabs');
  await text.fill('Redirect from\tRedirect to\n/old-rug\t/products/rug\n/old-rug\t/collections/rugs');
  await run();
  assert.match(await p.innerText('#summary'),/Fictional example/);
  assert.ok(await p.isHidden('#offer'));
  assert.equal(await runs(),2);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log('320px offline: pasted tabs, semicolon cycle, exact URL punctuation, sign-off export, invalidation and demo exclusions passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
