'use strict';
// node ops/check-launch-files.cjs PLAYWRIGHT_MODULE CHROMIUM [STAGE_ROOT]
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block'});
  page.setDefaultTimeout(4000);
  const host='https://kit.chcbz.net',slug='/tools/web-manifest-start-url-resolution/';
  const errors=[],attempts=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==host||u.pathname.startsWith('/api/')||/analytics/.test(u.pathname)||r.request().method()!=='GET')return r.abort();
   const file='public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   if(!process.argv[4])return r.continue();
   const f=process.argv[4]+'/'+file;
   return r.fulfill({path:fs.existsSync(f)?f:file});
  });
  await page.goto(host+slug);
  await page.context().setOffline(true);
  page.on('request',r=>attempts.push(new URL(r.url()).origin));
  const el=id=>page.locator('#'+id),data=el('f-data'),note=el('launch-note');
  const upload=(id,raw)=>el('launch-'+id).setInputFiles({name:'local.webmanifest',
   mimeType:'application/manifest+json',buffer:Buffer.from(raw)});
  async function prepare(valid=true){
   await el('launch-prepare').click();
   await page.waitForFunction(ok=>document.querySelector('#launch-note').textContent.startsWith(ok?'Ready':'Cannot'),valid);
   if(!valid)assert.equal(await data.inputValue(),'');
  }
  async function run(){
   await el('tool-run').click();await el('tool-result').waitFor();
   return el('tool-output').inputValue();
  }
  await page.locator('#manifest-files summary').click();
  await el('launch-doc').fill('https://app.example/install');
  await el('launch-base').fill('https://app.example/v1/m');
  await upload('file','\uFEFF{"icons":[{"src":"not-copied"}],"start_url":"home"}');
  await prepare();
  assert.doesNotMatch(await data.inputValue(),/icons|not-copied/);
  assert.match(await run(),/v1\/home/);
  await el('launch-next').fill('https://cdn.example/v2/m');
  assert.equal(await data.inputValue(),'');assert.ok(await el('tool-result').isHidden());
  await prepare();
  assert.match(await run(),/install \(document fallback\)[\s\S]*Different origin/);
  await upload('other','{"start_url":"https://app.example/v1/home"}');
  await prepare();assert.match(await run(),/URL unchanged/);
  await upload('other','{"name":"renamed"}');await prepare();
  assert.equal(JSON.parse(await data.inputValue()).next_start_url,null);
  assert.match(await run(),/document fallback[\s\S]*Missing/);
  await upload('other','{"start_url":"bad","start_url":"https://app.example/good"}');
  await prepare();assert.match(await run(),/app.example\/good/);
  for(const bad of ['[1]','{',Buffer.from([255]),Buffer.alloc(1048577),'{"start_url":"https://u:p@app.example/"}']){
   await upload('other',bad);await prepare(false);
  }
  await upload('other','{}');
  await page.evaluate(()=>{
   const original=File.prototype.arrayBuffer;
   File.prototype.arrayBuffer=async function(){await new Promise(r=>setTimeout(r,250));return original.call(this);};
   document.querySelector('#launch-prepare').click();
  });
  await data.fill('manual edit');await page.waitForTimeout(650);
  assert.equal(await data.inputValue(),'manual edit');assert.equal(await note.textContent(),'');
  await el('tool-example').click();assert.equal(await el('launch-doc').inputValue(),'');
  assert.match(await run(),/document fallback/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=320));
  assert.deepEqual(errors,[]);assert.deepEqual(attempts,[]);
  console.log('Local PWA manifest comparisons passed, 320px, offline.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
