'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.argv[2]),origin='https://kit.chcbz.net';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({viewport:{width:320,height:660},acceptDownloads:true,serviceWorkers:'block'});
 p.setDefaultTimeout(8000);
 const media=[];
 await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
  if(u.pathname.endsWith('csv-apostrophe.webm'))media.push(u.pathname);
  return r.continue();
 });
 await p.goto(origin+'/collections/commerce/spreadsheet-export-readback.html#new-negative-apostrophe');
 const v=p.locator('video[src="csv-apostrophe.webm"]');
 assert.equal(media.length,0);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await v.evaluate(async el=>{el.muted=true;await el.play()});
 await p.waitForFunction(()=>document.querySelector('video[src="csv-apostrophe.webm"]').currentTime>0.1);
 const [w,h,t]=await v.evaluate(el=>{el.pause();return [el.videoWidth,el.videoHeight,el.duration]});
 assert.deepEqual([w,h],[540,960]);assert(Math.abs(t-20)<0.15);
 for(const time of [2,7,12,17]){
  await v.evaluate((el,t)=>new Promise(resolve=>{el.onseeked=()=>resolve();el.currentTime=t}),time);
  assert.equal(await v.evaluate(el=>el.currentTime),time);
  if(process.env.KIT_FRAMES)await v.screenshot({path:path.join(process.env.KIT_FRAMES,time+'.png')});
 }
 await p.locator('#prefix-python summary').click();
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 for(const href of ['csv-apostrophe.webm','fictional-before.csv','fictional-after.csv','fictional-repaired.csv']){
  const a=p.locator('section[aria-labelledby="new-negative-apostrophe"] a[download][href$="'+href+'"]').first();
  const file=new URL(await a.getAttribute('href'),p.url()).pathname;
  const [download]=await Promise.all([p.waitForEvent('download'),a.click()]);
  assert.deepEqual(await fs.readFile(await download.path()),await fs.readFile(path.join(__dirname,'../public',file)));
 }
 await p.locator('section[aria-labelledby="new-negative-apostrophe"] a[href*="via=kit-csv-guide"]').click();
 await p.waitForURL(origin+'/tools/csv-negative-apostrophe-roundtrip-review/?via=kit-csv-guide#example');
 console.log({w,h,t,downloads:4,seekPoints:4});
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
