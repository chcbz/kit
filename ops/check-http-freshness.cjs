'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net',path='/tools/http-shared-cache-freshness-precedence/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try {
  const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
  p.setDefaultTimeout(5000);
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  const unexpected=[];
  let offline=false;
  await p.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(offline||r.request().method()!=='GET'||url.origin!==origin||url.pathname.startsWith('/api/')){
    unexpected.push(url.pathname);return r.abort();
   }
   if(process.argv[4]&&url.pathname===path)return r.fulfill({path:process.argv[4],contentType:'text/html'});
   return r.continue();
  });
  await p.goto(origin+path+'#example');
  assert.equal(await p.inputValue('#f-age'),'90');await p.click('#tool-run');
  await p.locator('#tool-output').waitFor({state:'visible'});
  offline=true;
  await p.context().setOffline(true);
  const read=()=>p.inputValue('#tool-output');
  const expected=(shared,priv)=>'Shared cache: '+shared+' by age.\nPrivate cache: '+priv+' by age.';
  const value=(age)=>expected('60 s via s-maxage; '+(age<60?'fresh':'stale'),'120 s via max-age; '+(age<120?'fresh':'stale'));
  assert.equal(await read(),value(90));
  assert.equal(await p.inputValue('#f-expires'),'300');
  assert.match(await p.innerText('#freshness-boundary'),/60 through 119/);
  for(const age of [59,60,119,120,90]){
   await p.fill('#f-age',String(age));await p.click('#tool-run');
   assert.equal(await read(),value(age));
  }
  for(const [id,input,result] of [['shared','','120 s via max-age; fresh'],['all','','300 s via Expires; fresh']]){
   await p.fill('#f-'+id,input);await p.click('#tool-run');assert.equal(await read(),expected(result,result));
  }
  await p.fill('#f-shared','0');await p.click('#tool-run');
  assert.equal(await read(),expected('0 s via s-maxage; stale','300 s via Expires; fresh'));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(unexpected,[]);
  console.log('320px offline: example, boundaries, fallback and explicit zero passed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
