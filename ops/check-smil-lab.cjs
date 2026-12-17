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
  async function summaryRows(expected){
    const [file]=await Promise.all([page.waitForEvent('download'),page.click('#smil-summary')]);
    const rows=fs.readFileSync(await file.path(),'utf8').trim().split(/\r?\n/);
    assert.deepEqual(rows,['manifest_position,status,audio_clips,compared_pairs,gaps,overlaps,nonpositive_intervals,unverified_boundaries,omitted_clip_ends',...expected]);
  }
  assert(await page.isDisabled('#smil-revisit'));
  await summaryRows(['1,checked,5,3,1,1,0,0,0','2,unchecked,,,,,,,']);
  await page.click('#smil-next');
  assert(await page.isHidden('#tool-result'));
  await run(/findings: 0/);
  assert.match(await page.innerText('#smil-progress'),/^2 of 2/);
  assert.match(await page.innerText('#smil-progress'),/Flagged: 1 of 2 checked/);
  await page.click('#smil-revisit');
  assert.equal(await page.inputValue('#epub-smil-member'),'0');
  assert(await page.isHidden('#tool-result'));
  await run(/0\.2 s gap/);
  assert(await page.isDisabled('#smil-revisit'));
  await summaryRows(['1,checked,5,3,1,1,0,0,0','2,checked,5,3,0,0,0,0,0']);
  for(const [file,pattern] of [['missing-end',/unsupported boundaries: 1; findings: 0/],['contiguous',/findings: 0/],['timing',/findings: 2/]]){
   await open('clip-'+file+'.smil');
   await run(pattern);
   assert(await page.isDisabled('#smil-revisit'));
   assert(await page.isDisabled('#smil-summary'));
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.locator('a[href^="mailto:"], #smil-review-pilot').count(),0);
  await page.setInputFiles('#epub-smil-continuity-file',path.join(dir,'stop-at-five.epub'));
  await page.selectOption('#epub-smil-member','0');
  await run(/audio clips: 3[\s\S]*same-source pairs compared: 1[\s\S]*findings: 0/);
  const [worksheet]=await Promise.all([page.waitForEvent('download'),page.click('a[href="seek-checks.csv"]')]);
  const sheet=fs.readFileSync(await worksheet.path(),'utf8');
  assert.equal(sheet,fs.readFileSync(path.join(dir,'seek-checks.csv'),'utf8'));
  assert.equal(sheet.trim().split(/\r?\n/).length,13);
  for(const [book,omitted] of [['both',0],['neither',2],['second',1]]){
   await page.setInputFiles('#epub-smil-continuity-file',path.join(dir,'seek-'+book+'.epub'));
   await page.selectOption('#epub-smil-member','0');
   await run(/audio clips: 2[\s\S]*same-source pairs compared: 0[\s\S]*findings: 0/);
   assert.ok((await page.inputValue('#tool-output')).includes('Omitted clipEnd attributes: '+omitted+'.'));
   await summaryRows(['3,checked,2,0,0,0,0,0,'+omitted]);
   const [positions]=await Promise.all([page.waitForEvent('download'),page.click('#tool-review-csv')]);
   const lines=fs.readFileSync(await positions.path(),'utf8').trim().split(/\r?\n/);
   assert.deepEqual(lines,['prior_par,current_par,issue',...Array.from({length:omitted},(_,i)=>','+(i+1)+',clip_end_omitted')]);
  }
  assert.deepEqual(errors,[]);
  console.log('Offline file:// 320px: two members, CSV, three SMIL files, no remote requests.');
 }finally{await browser.close()}
})();
