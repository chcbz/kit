'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const site='https://kit.chcbz.net';
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
  p.setDefaultTimeout(5500);
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  let offline=false;const requests=[];
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(offline)requests.push(u.pathname);
   if(req.method()!=='GET'||u.origin!==site||u.pathname.includes('analytics')||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4])return r.fulfill({path:path.join(process.argv[4],u.pathname)});
   return r.continue();
  });
  await p.goto(site+'/redirect-desk/check.html#paste-csv');
  const paste=async data=>{await p.fill('#pasted-map',data);await p.click('#check-pasted')};
  const valid='Redirect from,Redirect to\n/old,/new';
  const sheet='Approved target,Old path,Candidate destinations,Source CSV records,Merchant notes\n/new,/old,/new,2,PRIVATE_MARKER';
  offline=true;await p.context().setOffline(true);
  await paste(valid);assert.ok(await p.isVisible('#result'));
  await paste(sheet);
  assert.match(await p.innerText('#notice'),/merchant sign-off worksheet/);
  assert.ok(await p.isVisible('#worksheet-next'));
  for(const id of ['#result','#offer'])assert.ok(await p.isHidden(id));
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await paste('Rule,Level,Record,From,To,Detail\nissue,warn,1,/a,/b,detail');
  assert.match(await p.innerText('#notice'),/findings report/);
  assert.ok(await p.isHidden('#worksheet-next'));
  await paste(valid);assert.ok(await p.isVisible('#result'));
  assert.ok(await p.isHidden('#worksheet-next'));
  await paste(sheet);
  assert.deepEqual(requests,[]);
  offline=false;await p.context().setOffline(false);
  await p.click('#worksheet-next a');
  assert.equal(p.url(),site+'/redirect-desk/verify-signoff.html');
  assert.equal(await p.inputValue('#sheet'),'');
  await p.context().setOffline(true);offline=true;
  for(const [id,text] of [['sheet',sheet],['revised',valid]])
   await p.setInputFiles('#'+id,{name:id+'.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
  await p.click('#audit button');
  await p.waitForSelector('#results:visible');
  await p.selectOption('#filter','all');
  assert.match(await p.innerText('#rows'),/Matches worksheet/);
  assert.deepEqual(requests,[]);
  console.log('320px offline: map → reordered worksheet → report → map, clean verifier link, matching revision.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
