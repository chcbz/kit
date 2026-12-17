'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]||'playwright'),base='https://kit.chcbz.net',scope='/caption-preflight/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:640},acceptDownloads:true,serviceWorkers:'block'});
  const errors=[],attempts=[];
  let offline=false;
  p.setDefaultTimeout(5000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(offline){attempts.push(u.pathname);return r.abort();}
   if(u.origin!==base||req.method()!=='GET'||!u.pathname.startsWith(scope))return r.abort();
   const file=process.argv[4]+'/public'+u.pathname+(u.pathname===scope?'index.html':'');
   return process.argv[4]&&fs.existsSync(file)?r.fulfill({path:file}):r.continue();
  });
  await p.goto(base+scope+'checklist-sample.html#cps-character-budget');
  await p.click('#cps-character-budget a');
  await p.waitForURL(base+scope+'?example=delivery-gap#results');
  await p.waitForLoadState('load');
  offline=true;await p.context().setOffline(true);
  const preview=async (block,rule='Fast reading')=>{
   await p.getByRole('button',{name:'View block '+block+' for '+rule,exact:true}).click();
   return p.textContent('#reading-budget');
  };
  const read=await preview(2);
  assert.match(read,/20.00 CPS \(limit 16\).*9 counted characters \(3 fewer\).*750 ms \(150 ms more\)/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await p.click('#block-preview-close');
  assert.equal(await p.textContent('#reading-budget'),'');
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#download')]);
  const csv=fs.readFileSync(await file.path(),'utf8');
  assert.match(csv,/12 characters \/ 0.600 s exceeds 16 CPS/);
  assert.doesNotMatch(csv,/Check Bay|Keep timing/);
  await p.fill('#speed','20');
  await p.fill('#max-duration','4500');
  await p.evaluate(()=>document.getElementById('srt-paste').open=true);
  await p.fill('#paste','7\n00:00:00,000 --> 00:00:04,999\n'+'x'.repeat(100)+'\n\n7\n00:00:05,500 --> 00:00:06,500\nFine.');
  await p.click('#run');
  assert.match(await preview(1,'Long line'),/just over 20 CPS.*99 counted characters.*5000 ms \(1 ms more\).*exceeds the maximum/);
  await p.click('#block-preview-close');
  assert.equal(await preview(2,'Repeated cue number'),'');
  assert(await p.isHidden('#reading-budget'));
  await p.fill('#speed','21');
  assert(await p.isHidden('#block-preview'));
  await p.fill('#speed','10');
  await p.fill('#gap','150');
  await p.fill('#video-end','2.199');
  await p.fill('#paste','7\n00:00:01,000 --> 00:00:02,000\nabcdefghijkl\n\n8\n00:00:02,300 --> 00:00:03,000\nOk');
  await p.click('#run');
  assert.match(await preview(1),/leave 100 ms before block 2.*Short by 50 ms.*1 ms past the video end/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.deepEqual(errors,[]);assert.deepEqual(attempts,[]);
  console.log('PASS 320px CPS demo, rounding, max duration, duplicate ID, offline and stable CSV.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
