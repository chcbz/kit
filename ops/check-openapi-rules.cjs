'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.route('**/*',r=>new URL(r.request().url()).origin===site&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 const path='/tools/openapi-operation-parameter-override-review/#query-required';
 await p.goto(site+path);await p.locator('#query-required').waitFor();
 await p.context().setOffline(true);
 const [base,op]=await p.locator('#query-required pre').allTextContents();
 const run=async()=>{await p.click('#tool-run');return p.inputValue('#tool-output')};
 await p.fill('#f-base',base);
 for(const [value,alert] of [[op,true],[base,false],['[]',false],[op.replace('query','header'),false],[op.replace('"region"','"region","required":false'),true]]){
  await p.fill('#f-op',value);assert.equal((await run()).includes('optional on Operation'),alert);
 }
 await p.context().setOffline(false);await p.click('#query-required a[href$="#status-range"]');
 await p.locator('#status-range').waitFor();await p.context().setOffline(true);
 await p.fill('#f-declared','["default","4XX","404"]');
 for(const [code,key] of [['404','404'],['409','4XX'],['503','default']]){
  await p.fill('#f-status',code);assert((await run()).includes('"'+key+'"'));
 }
 await p.fill('#f-declared','["4XX","404"]');assert((await run()).includes('no supplied response'));
 await p.fill('#f-declared','["4xx"]');await p.click('#tool-run');
 assert((await p.locator('body').innerText()).includes('Use uppercase XX'));
 assert(await p.locator('#tool-result').isHidden());
 console.log('10 checks: override, inheritance, alternate location, precedence, missing and invalid keys');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
