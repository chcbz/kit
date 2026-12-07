'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net',base=site+'/caption-preflight/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:730},acceptDownloads:true});
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===site?r.continue():r.abort());
  const p=await ctx.newPage();p.setDefaultTimeout(8000);
  for(const [path,query] of [['/','SRT file has a cue with identical start and end times'],['/zh/','SRT 文件字幕开始和结束时间一样 怎么查']]){
   assert.ok((await p.goto(site+path)).ok());
   await p.locator('input[type=search]').fill(query);
   await p.locator('.grid [data-tool]:visible').first().waitFor();
   assert.equal(await p.locator('.grid [data-tool]:visible').first().getAttribute('data-tool'),'caption-preflight');
  }
  assert.ok((await p.goto(base+'srt-upload-troubleshooting.html#zero-duration-srt')).ok());
  const files=[];
  for(const name of ['fictional-equal-cue-times.srt','fictional-positive-cue-times.srt']){
   const [download]=await Promise.all([p.waitForEvent('download'),p.locator(`a[download][href="${name}"]`).click()]);
   assert.equal(download.suggestedFilename(),name);
   files.push(await fs.readFile(await download.path()));
  }
  assert.equal(files[0].toString().replace('--> 00:00:03,000','--> 00:00:04,000'),files[1].toString());
  await p.locator('#zero-duration-srt + p').getByRole('link',{name:'Caption Preflight'}).click();
  assert.equal(p.url(),base);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  await p.locator('main').evaluate(main=>{window.runEvents=0;main.addEventListener('kit:real-tool-run',()=>window.runEvents++);});
  await ctx.setOffline(true);
  const importFile=buffer=>p.locator('#file').setInputFiles({name:'local.srt',mimeType:'application/x-subrip',buffer});
  await importFile(files[0]);
  await p.locator('#rows').getByText(/Timing line 6: start and end are equal/).waitFor();
  assert.equal(await p.locator('#rows tr').count(),1);
  assert.equal(await p.locator('#title').textContent(),'Fictional example results');
  const [report]=await Promise.all([p.waitForEvent('download'),p.locator('#download').click()]);
  const csv=await fs.readFile(await report.path(),'utf8');
  assert.match(csv,/Timing line 6: start and end are equal/);
  assert.doesNotMatch(csv,/Start\.|Check\.|local\.srt/);
  await importFile(files[1]);
  await p.locator('#summary').getByText(/0 findings/).waitFor();
  assert.equal(await p.locator('#title').textContent(),'Fictional example results');
  assert.equal(await p.evaluate(()=>window.runEvents),0);
  await p.getByText('Or paste SRT text',{exact:true}).click();
  await p.locator('#paste').fill(files[0].toString().replace('Check.','Private.').replace('--> 00:00:03,000','--> 00:00:02,999'));
  await p.locator('#run').click();
  await p.locator('#rows').getByText(/Timing line 6: end is earlier than start/).waitFor();
  assert.equal(await p.evaluate(()=>window.runEvents),1);
 }finally{await browser.close();}
 console.log('SRT duration: live downloadable pair, mobile offline import, both timing directions, private CSV and sample exclusions passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
