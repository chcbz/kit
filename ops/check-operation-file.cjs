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
  await p.goto(host+'/tools/openapi-equivalent-path-template-review/');
  const path='/tools/openapi-operation-id-uniqueness-review/';
  await p.click('a[href="'+path+'"]');
  await p.waitForURL(host+path);
  await p.context().setOffline(true);
  const requests=[];
  p.on('request',r=>requests.push(r.url()));
  const select=text=>p.setInputFiles('#oas-file',{name:'local.json',mimeType:'application/json',buffer:Buffer.from(text)});
  const doc=JSON.stringify({openapi:'3.1.0',paths:{'/tasks':{post:{operationId:'changeTasks'},delete:{operationId:'changeTasks'}},'/other':{get:{operationId:'ChangeTasks'},trace:{}},'/skip':{$ref:'https://example.org/docs'}},webhooks:{}});
  await select(doc);
  await p.locator('#oas-status').filter({hasText:'Path Items: 1'}).waitFor();
  await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/Operations checked: 4; repeated IDs: 1.*\n"changeTasks": "POST \/tasks", "DELETE \/tasks".\nMissing ID \(optional\): "TRACE \/other"./);
  const before=await p.inputValue('#f-rows');
  await select('{"paths":{},"paths":{}}');
  await p.locator('#oas-status').filter({hasText:'Repeated JSON'}).waitFor();
  assert.equal(await p.inputValue('#f-rows'),before);
  assert(await p.isDisabled('#tool-run'));
  assert(await p.isHidden('#tool-result'));
  const sample=await p.locator('#same-path code').first().textContent();
  await p.fill('#f-rows',sample.replace('DELETE /tasks","changeTasks','DELETE /tasks","clearTasks'));
  await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/repeated IDs: 0/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(requests,[]);
  console.log('Offline 320px: method collision, case, missing ID, skipped ref, rejected duplicate JSON, corrected example. No requests.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
