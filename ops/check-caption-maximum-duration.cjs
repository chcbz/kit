'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
  p.setDefaultTimeout(5000);
  await p.addInitScript(()=>{Object.defineProperty(navigator,'doNotTrack',{value:'1'});window.real=0;document.addEventListener('kit:real-tool-run',()=>window.real++,true)});
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!=='https://kit.chcbz.net'||u.pathname.startsWith('/api/')||r.request().method()!=='GET')return r.abort();
   if(process.argv[4]&&/^\/caption-preflight\/(?:(?:checker|ui)\.js)?$/.test(u.pathname))
    return r.fulfill({path:process.argv[4]+'/'+(u.pathname.split('/').pop()||'index.html')});
   return r.continue();
  });
  await p.goto('https://kit.chcbz.net/caption-preflight/?example=long-cue#results');
  await p.context().setOffline(true);
  assert.match(await p.innerText('#rows'),/Over by 1 ms/);
  assert.match(await p.innerText('#summary'),/2 cues checked · 1 findings/);
  const save=async id=>{
    const [d]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)]);
    return fs.readFileSync(await d.path(),'utf8');
  };
  assert.match(await save('download'),/"max_cue_duration_ms"\r\n.*,"7000"\r\n$/);
  await p.locator('#reusable-limits summary').click();
  const json=await save('save-limits');assert.equal(JSON.parse(json).maxDuration,7000);
  await p.fill('#min-duration','7001');assert(await p.isHidden('#results'));
  assert.match(await p.innerText('#error'),/at least/);
  await p.click('#reset-limits');assert.equal(await p.inputValue('#max-duration'),'0');
  const load=async (data,n)=>{await p.setInputFiles('#load-limits',{name:'limits.json',mimeType:'application/json',buffer:Buffer.from(data)});
    await p.locator('#profile-status').filter({hasText:'Loaded '+n}).waitFor()};
  await load(json,'seven');assert.match(await p.innerText('#rows'),/Over by 1 ms/);
  await load(fs.readFileSync('public/caption-preflight/fictional-delivery-limits.json'),'six');
  assert.equal(await p.inputValue('#max-duration'),'0');
  assert.doesNotMatch(await p.innerText('#rows'),/Cue duration too long/);
  assert.equal(await p.evaluate(()=>window.real),0);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('PASS: 320px offline ceiling, CSV, conflict, reset, v2/v1 and example exclusion');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
