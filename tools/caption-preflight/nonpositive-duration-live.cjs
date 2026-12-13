'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net',base=site+'/caption-preflight/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:730},acceptDownloads:true});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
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
  const demo=await ctx.newPage();
  demo.setDefaultTimeout(5500);
  await demo.setViewportSize({width:320,height:640});
  const href=await p.locator('a[href*="example=duration-errors"]').getAttribute('href');
  await demo.goto(new URL(href,p.url()).href);
  const save=async(id='download-filtered')=>{
   const [file]=await Promise.all([demo.waitForEvent('download'),demo.click('#'+id)]);
   const text=await fs.readFile(await file.path(),'utf8');
   assert.doesNotMatch(text,/Review\.|Check\.|SECRET/);
   return text.trim().split('\r\n').slice(1);
  };
  await ctx.setOffline(true);
  const select=rule=>demo.selectOption('#finding-filter',rule);
  assert.equal(await demo.locator('#rows tr').count(),2);
  await select('duration-zero');
  const zero=await save();
  assert.equal(zero.length,1);assert.match(zero[0],/Timing line 6: start and end are equal/);
  await select('duration-reversed');
  const reversed=await save();
  assert.equal(reversed.length,1);assert.match(reversed[0],/Timing line 10: end is earlier than start by 100 ms/);
  assert.deepEqual(await save('download'),[...zero,...reversed]);
  assert.ok(await demo.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await demo.click('#own-paste');
  const many=Array.from({length:163},(_,i)=>(i+1)+'\n00:00:03,000 --> 00:00:0'+(i%2?'2':'3')+',000\nSECRET').join('\n\n');
  await demo.fill('#paste',many);await demo.click('#run');
  await select('duration-reversed');
  assert.equal((await save()).length,81);
  await demo.click('#finding-next');
  assert.equal(await demo.locator('#rows tr').count(),1);
  await select('duration-zero');
  assert.equal(await demo.locator('#rows tr').count(),80);
  assert.equal((await save()).length,82);
  assert.equal((await save('download')).length,163);
  await demo.close();await ctx.setOffline(false);
  await p.locator('#zero-duration-srt + p').getByRole('link',{name:'Caption Preflight'}).click();
  assert.equal(p.url(),base);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
  await p.locator('main').evaluate(main=>{window.runEvents=0;main.addEventListener('kit:real-tool-run',()=>window.runEvents++);});
  await ctx.setOffline(true);
  const importFile=buffer=>p.locator('#file').setInputFiles({name:'local.srt',mimeType:'application/x-subrip',buffer});
  await importFile(files[0]);
  await p.locator('#rows').getByText(/Timing line 6: start and end are equal/).waitFor();
  assert.equal(await p.locator('#rows tr').count(),1);
  assert(await p.isHidden('#finding-controls'));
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
