'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net', path='/tools/json-schema-tuple-tail-migration-check/';
(async()=>{
 const stage=process.env.KIT_TUPLE_PAGE&&await fs.readFile(process.env.KIT_TUPLE_PAGE,'utf8');
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const c=await b.newContext({viewport:{width:360,height:640}});
  await c.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url());
   if(url.origin!==origin||req.method()!=='GET'||url.pathname.startsWith('/api/'))return r.abort();
   if(stage&&url.pathname===path&&req.isNavigationRequest())return r.fulfill({body:stage,contentType:'text/html'});
   return r.continue();
  });
  const p=await c.newPage(),legacy=p.locator('#f-legacy'),modern=p.locator('#f-modern');
  await p.goto(origin+path);
  assert.equal(await legacy.inputValue(),'');
  assert.equal(await modern.inputValue(),'');
  const start=p.getByRole('link',{name:'Compare my tuple schemas'});
  assert.ok((await start.boundingBox()).y<640,'own-input shortcut must be in the first viewport');
  await start.click();
  assert.equal(new URL(p.url()).hash,'#f-legacy');
  const source='{"items":[{"type":"integer"}],"additionalItems":false}';
  const strict='{"prefixItems":[{"type":"integer"}],"items":false}';
  await legacy.fill(source);
  // The demo is isolated in a new tab and cannot replace personal inputs.
  const opened=p.waitForEvent('popup');
  await p.getByRole('link',{name:'Try a fictional migration (new tab)'}).click();
  const demo=await opened;await demo.locator('#tool-run:enabled').waitFor();
  assert.equal(new URL(demo.url()).hash,'#example');
  assert.notEqual(await demo.locator('#f-legacy').inputValue(),'');
  assert.equal(await legacy.inputValue(),source);
  assert.equal(await modern.inputValue(),'');
  await c.setOffline(true);
  await demo.locator('#tool-run').click();
  assert.match(await demo.locator('#tool-output').inputValue(),/Tail rule changed/i);
  await modern.fill(strict);await p.locator('#tool-run').click();
  const result=await p.locator('#tool-output').inputValue();
  assert.match(result,/forbidden → forbidden/);
  assert.doesNotMatch(result,/Tail rule changed/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('360px: shortcut, isolated example, offline changed/unchanged tail outcomes verified.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
