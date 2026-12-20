'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const config={playwright:process.argv[3]||'playwright',executable:process.argv[4]};
const origin='https://kit.chcbz.net';
const stage=process.argv[2];
(async()=>{
 const browser=await require(config.playwright).chromium.launch({executablePath:config.executable});
 try{
  const page=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(r.request().method()!=='GET'||u.origin!==origin||/analytics|^\/api\//.test(u.pathname))return r.abort();
   if(stage){
    const path=stage+'/public'+u.pathname+(u.pathname.endsWith("/")?'index.html':'');
    if(fs.existsSync(path))return r.fulfill({path});
   }
   return r.continue();
  });
 page.setDefaultTimeout(4500);
 await page.goto(origin+'/caption-preflight/webvtt-for-html-video.html#get-cue-by-id');
 await page.click('#cue-lookup-check');await page.waitForSelector('#cue-lookup-result p');
 const samples=await page.innerText('#cue-lookup-result');assert(samples.includes('ID 2: no match')&&samples.includes('Part B caption at 1 s'));
 await page.context().setOffline(true);
 const input=page.locator('#local-lookup input[type=file]'),id=page.locator('#local-lookup input[type=text]'),status=page.locator('#local-lookup [role=status]');
 const run=async(buffer,key,part)=>{
  await id.fill(key);await input.setInputFiles({name:'test.vtt',mimeType:'text/vtt',buffer});
  await page.click('#local-lookup button');
  await page.waitForFunction(()=>!document.querySelector('#local-lookup button').disabled);
  const result=await status.innerText();console.log(result);
  assert(result.includes(part)&&!result.includes('Private'));
 };
 const file=x=>fs.readFileSync('public/caption-preflight/joined-webvtt-'+x+'-cue-ids.vtt');
 await run(file('repeated'),'1','Exact matches: 2. Positions: 1, 2.');
 await run(file('renumbered'),'2','Exact matches: 1. Positions: 2.');
 await run(file('repeated'),'2','no match. Exact matches: 0.');
 const many=Buffer.from('WEBVTT\n\n'+Array.from({length:22},(_,i)=>(i?'A':'a')+'\n00:00.000 --> 00:01.000\nPrivate\n\n').join(''));
 await run(many,'A','Exact matches: 21. Positions (first 20): 2, 3');
 await run(many,'a','Exact matches: 1. Positions: 1.');
 await run(Buffer.from('not VTT'),'z','Could not read');
 await run(Buffer.from([255]),'z','Could not read');
 await run(Buffer.alloc(1048577),'z','1 MiB');
 await id.fill('next');assert.equal(await status.innerText(),'');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
