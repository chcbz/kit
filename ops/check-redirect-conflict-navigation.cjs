'use strict';
const {chromium}=require(process.argv[2]),assert=require('node:assert/strict');
const site='https://kit.chcbz.net',url=site+'/redirect-desk/check.html';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 for(const width of [320,1100]){
  const p=await browser.newPage({viewport:{width,height:740},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  p.setDefaultTimeout(6000);
  const failures=[];
  p.on('pageerror',e=>failures.push(e.message));
  await p.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.method()!=='GET'||u.origin!==site||/analytics|^\/api\//.test(u.pathname))return r.abort();
    if(process.argv[4]&&/^\/redirect-desk\/(preflight\.js|check\.html)$/.test(u.pathname))return r.fulfill({path:process.argv[4]+u.pathname});
    return r.continue();
  });
  await p.goto(url);assert.deepEqual(failures,[]);await p.context().setOffline(true);
  const rows=['/incoming,/mid','/mid,/sale','/sale,/a','/Sale,/A','/Sale,/B',
    ...Array.from({length:100},(_,i)=>'/sale,/to-'+i),'/sale,/a'];
  await p.click('#paste-csv summary');
  await p.fill('#pasted-map','Redirect from,Redirect to\n'+rows.join('\n'));await p.click('#check-pasted');
  const summary=await p.innerText('#summary');
  await p.selectOption('#by-rule','Another hop');
  await p.getByRole('button',{name:'Show blocking conflict for record 2',exact:true}).press('Enter');
  const range=()=>p.innerText('#finding-range');
  assert.match(await range(),/1–100 of 102 findings.*101 distinct destinations for \/sale\./);
  assert.equal(await p.evaluate(()=>document.activeElement.id),'finding-range');
  assert.equal(await p.inputValue('#by-record'),'');
  await p.click('#next-page');assert.match(await range(),/101–102 of 102/);
  assert.equal(await p.locator('#rows tr').count(),2);
  assert.equal(await p.innerText('#summary'),summary);
  await p.fill('#by-record','5');
  await p.getByRole('button',{name:'Compare targets for record 5',exact:true}).click();
  assert.match(await range(),/2 distinct destinations for \/Sale\./);
  await p.click('#reset-filters');assert.equal(await p.inputValue('#by-rule'),'');
  assert.doesNotMatch(await range(),/distinct/);
  await p.click('#demo');
  await p.getByRole('button',{name:'Compare targets for record 6',exact:true}).click();
  assert.match(await range(),/2 distinct destinations for \/old-rug\./);
  await p.click('#demo');assert.doesNotMatch(await range(),/distinct/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(failures,[]);console.log(width,'offline comparison passed');await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
