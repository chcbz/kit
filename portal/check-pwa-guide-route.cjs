'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const origin='https://kit.chcbz.net',guide='/collections/commerce/pwa-open-with-handoff.html';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:360,height:680},acceptDownloads:true});
  p.setDefaultTimeout(6500);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   return u.origin===origin&&!u.pathname.includes('analytics')&&!u.pathname.startsWith('/api/')?r.continue():r.abort();
  });
  for(const prefix of ['/zh','']){
   await p.goto(origin+prefix+'/collections/commerce/');
   await p.locator('a.guide[href="'+guide+'#declaration"]').press('Enter');
   await p.waitForURL(origin+guide+'#declaration');
   await p.waitForSelector('#declaration');
  }
  await p.locator('#declaration a[href$="#example"]').press('Enter');
  await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/\.html/);
  await p.locator('#open-with-retest a').press('Enter');
  await p.waitForURL(origin+guide+'#retest');
  const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#handoff a[download]').click()]);
  assert.equal(d.suggestedFilename(),'pwa-open-with-test-log.tsv');
  assert.deepEqual(await fs.readFile(await d.path()),await fs.readFile('public/collections/commerce/'+d.suggestedFilename()));
  console.log('PASS EN/ZH commerce → PWA guide → checker → desktop retest → TSV download');
 }finally{await b.close()}
})()
