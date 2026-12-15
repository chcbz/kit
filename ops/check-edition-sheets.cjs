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
  await p.goto(host+'/tools/delivery-serial-audit/');
  const path='/tools/edition-number-slips/';
  await p.click('a[href="'+path+'"]');
  await p.waitForURL(host+path);
  await p.goto(host+path+'#example');
  await p.context().setOffline(true);
  const requests=[];
  p.on('request',r=>requests.push(r.url()));
  const save=async(paper,file)=>{
    const [item]=await Promise.all([p.waitForEvent('download'),p.click('#edition-'+paper)]);
    assert.equal(item.suggestedFilename(),(file==='demo'?'sample-':'')+'edition-slips-'+paper+'.pdf');
    await item.saveAs(process.argv[5]+'/'+file+'.pdf');
  };
  await p.click('#tool-run');
  await save('A4','demo');
  for(const [size,start,copies,paper,file] of [[66,3,19,'A4','two'],[1000000,999801,200,'Letter','max'],[66,66,1,'Letter','last']]){
    await p.fill('#f-edition',String(size));
    assert(await p.isHidden('#edition-paper'));
    await p.fill('#f-start',String(start));await p.fill('#f-copies',String(copies));await p.click('#tool-run');
    await save(paper,file);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.fill('#f-copies','2');await p.click('#tool-run');
  assert(await p.isHidden('#edition-paper'));assert.deepEqual(requests,[]);
  console.log('320px offline: sample, 19, 200 and final serial PDF downloads. Invalid batch blocked.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
