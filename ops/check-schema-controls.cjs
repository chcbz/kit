'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.route('**/*',r=>new URL(r.request().url()).origin===site&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 for(const [slug,hash,checks] of [
 ['oneof-branch-outcome','oneof-number',[[{checks:'[true,true]'},'oneOf fails: 2'],[{checks:'[true,false]'},'oneOf passes: exactly one']]],
 ['contains-match-count','contains-bounds',[[{size:'3',indices:'[0,2]',min:'2',max:'1'},'no count can satisfy both'],[{max:'2'},'Match count fits.']]],
 ['prefixitem-type','tuple-length',[[{data:'["SKU-7"]',types:'["string","integer"]',tail:'forbid'},'checked: 1. Type findings: 0'],[{data:'["SKU-7",null]'},'Index 1: null is not integer'],[{data:'["SKU-7",3]'},'checked: 2. Type findings: 0']]]
 ]){
  await p.context().setOffline(false);
  await p.goto(site+'/tools/json-schema-'+slug+'-review/#'+hash);
  await p.locator('#'+hash+' a[download]').waitFor();
  await p.context().setOffline(true);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  for(const [fields,expected] of checks){
   for(const [key,value] of Object.entries(fields))await p.fill('#f-'+key,value);
   await p.click('#tool-run');const result=await p.inputValue('#tool-output');
   assert(result.includes(expected),result);console.log(slug,expected);
  }
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
