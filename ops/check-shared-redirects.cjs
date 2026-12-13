'use strict';
const A=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
const base='https://kit.chcbz.net',href='/redirect-desk/check.html#shared-help';
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:620},serviceWorkers:'block'});
  p.setDefaultTimeout(5500);
  await p.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true);
  });
  const requests=[];let offline=false;
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(offline)requests.push(u.pathname);
   if(req.method()!=='GET'||u.origin!==base||u.pathname.includes('analytics')||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&(u.pathname==='/portal-assets/filter.js'||u.pathname.startsWith('/redirect-desk/')))
    return r.fulfill({path:path.join(process.argv[4],u.pathname)});
   return r.continue();
  });
  for(const route of ['/','/zh/','/collections/commerce/','/zh/collections/commerce/']){
   await p.goto(base+route);
   await p.getByRole('searchbox').fill(route.includes('zh')?'多个旧网址重定向到首页':'Shopify redirect all old URLs to homepage');
   A.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),href);
  }
  await p.click('#related-worked-guides a');await p.waitForURL(base+href);
  await p.context().setOffline(true);offline=true;
  await p.click('#shared-demo');
  A.equal(await p.locator('#shared-items li').count(),2);
  A.match(await p.innerText('#shared-items'),/Homepage.*2 distinct old paths/);
  const first=p.locator('#shared-items details').first();
  await first.locator('summary').press('Enter');
  A.deepEqual(await first.locator('div').allInnerTexts(),['Record 2: /retired-lamp','Record 3: /old-returns']);
  A.ok(await first.locator('code').first().isVisible());
  A.ok(await p.isHidden('#offer')&&await p.isHidden('#download'));
  A.equal(await p.evaluate(()=>window.runs),0);
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('#shared-download')]);
  const report=await fs.readFile(await d.path(),'utf8');
  A.ok(report.includes('"/","2","2","/retired-lamp",""'));
  await p.locator('#paste-csv summary').click();
  const run=async text=>{await p.fill('#pasted-map',text);await p.click('#check-pasted')};
  await run(report);
  A.match(await p.innerText('#notice'),/shared destination review worksheet/);
  A.ok(await p.isHidden('#shared-panel'));
  const header='Redirect from,Redirect to\n';
  await run(header+'/old,/\n/old,/\n/other,/');
  A.match(await p.innerText('#shared-items'),/2 distinct old paths/);
  A.equal(await p.evaluate(()=>window.runs),1);
  await first.locator('summary').click();
  A.deepEqual(await first.locator('div').allInnerTexts(),['Record 2: /old','Record 4: /other']);
  const many=Array.from({length:12},(_,i)=>'/item-'+i+'-'+('x'.repeat(80))+',/new');
  await run(header+many.join('\n'));
  await first.locator('summary').click();
  A.equal(await first.locator('code').count(),10);
  A.match(await first.innerText(),/Not shown: 2/);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const [full]=await Promise.all([p.waitForEvent('download'),p.click('#shared-download')]);
  const csv=await fs.readFile(await full.path(),'utf8');
  A.ok(csv.includes('/item-11-'));
  await run(header+'/old,/new');
  A.ok(await p.isHidden('#shared-panel'));
  A.equal(await p.innerText('#shared-items'),'');
  A.deepEqual(requests,[]);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  console.log('EN/ZH search, shared-target demo, worksheet download/rejection, duplicate count, no stale data or uploads.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
