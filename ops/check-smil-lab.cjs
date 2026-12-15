'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const dir=path.resolve(process.argv[2]);
(async()=>{
 const browser=await require(process.argv[3]||'playwright').chromium.launch({executablePath:process.argv[4]});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:320,height:680},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.setDefaultTimeout(4000);
  await page.goto(pathToFileURL(path.join(dir,'index.html')).href);
  const open=name=>page.setInputFiles('#epub-smil-continuity-file',path.join(dir,'fictional-'+name));
  async function run(pattern){
   await page.click('#tool-run');
   assert.match(await page.inputValue('#tool-output'),pattern);
  }
  await open('overlay-selection.epub');
  await page.selectOption('#epub-smil-member','0');
  await run(/0\.2 s gap[\s\S]*0\.25 s overlap/);
  const download=page.waitForEvent('download');
  await page.click('#tool-review-csv');
  const csv=fs.readFileSync(await (await download).path(),'utf8').replace(/^\uFEFF/,'').trim();
  assert.deepEqual(csv.split(/\r?\n/),['prior_par,current_par,issue','1,2,gap','2,3,overlap']);
  await page.click('#smil-next');
  assert(await page.isHidden('#tool-result'));
  await run(/findings: 0/);
  assert.match(await page.innerText('#smil-progress'),/^2 of 2/);
  for(const [file,pattern] of [['missing-end',/unsupported boundaries: 1; findings: 0/],['contiguous',/findings: 0/],['timing',/findings: 2/]]){
   await open('clip-'+file+'.smil');
   await run(pattern);
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('Offline file:// 320px: two members, CSV, three SMIL files, no remote requests.');
 }finally{await browser.close()}
})();
