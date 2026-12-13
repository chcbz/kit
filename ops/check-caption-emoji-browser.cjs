'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]),origin='https://kit.chcbz.net';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({viewport:{width:320,height:680},acceptDownloads:true,serviceWorkers:'block'});
 p.setDefaultTimeout(6000);
 await p.addInitScript(()=>{
  Object.defineProperty(navigator,'doNotTrack',{value:'1'});
  window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true);
 });
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
  return r.continue();
 });
 const get=async el=>{
  const [file]=await Promise.all([p.waitForEvent('download'),el.click()]);
  return fs.readFile(await file.path());
 };
 await p.goto(origin+'/caption-preflight/worked-example.html#japanese-line-break');
 const files=[];
 for(const k of ['split','joined'])files.push(await get(p.locator('a[href="fictional-emoji-'+k+'.srt"]')));
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.getByText('Open each file in Caption Preflight',{exact:true}).click();
 await p.waitForURL(origin+'/caption-preflight/#caption-input-heading');
 await p.context().setOffline(true);
 for(const [i,buffer] of files.entries()){
  await p.locator('#file').setInputFiles({name:'private.srt',mimeType:'application/x-subrip',buffer});
  await p.waitForFunction(n=>document.querySelector('#rows').innerText.includes('Split character')===!n,i);
  const csv=(await get(p.locator('#download'))).toString();
  assert.equal(csv.includes('Split character'),!i);
  assert.doesNotMatch(csv,/Lin:|💻|private\.srt|新品/);
  assert.equal(await p.evaluate(()=>window.runs),0);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 console.log('PASS: 320px guide, both SRT downloads, offline recheck, CSV privacy and sample exclusion');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
