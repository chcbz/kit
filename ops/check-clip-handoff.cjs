'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net',guide=site+'/caption-preflight/',tool=site+'/tools/clip-subtitle-extract/';
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const c=await b.newContext({viewport:{width:320,height:660},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
  await c.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||r.request().method()!=='GET'||/^\/api\/|analytics/.test(u.pathname))return r.abort();
   return r.continue();
  });
  const p=await c.newPage(),qa=await c.newPage();
  c.setDefaultTimeout(6500);
  const source=await c.request.get(guide+'checklist-sample.srt');
  assert.equal(source.status(),200);
  await p.goto(guide+'checklist-sample.html#trim-srt-last-cue');
  assert.ok(await p.locator('#trim-srt-last-cue').isVisible());
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const fixtures={};
  for(const ms of [11800,11920]){
   const name='fictional-clip-out-'+ms+'.srt';
   assert.equal(await p.locator('a[download][href="'+name+'"]').count(),1);
   const response=await c.request.get(guide+name);
   assert.equal(response.status(),200);fixtures[ms]=await response.body();
  }
  await p.goto(tool);await qa.goto(guide);
  await c.setOffline(true);
  await p.setInputFiles('#clip-srt-file',{name:'checklist-sample.srt',mimeType:'text/plain',buffer:await source.body()});
  await p.waitForFunction(()=>document.querySelector('#f-src').value.includes('Check Bay 4.'));
  await p.fill('#f-start','8.5');
  await qa.fill('#min-duration','500');
  for(const [end,duration] of [['11.8','300'],['11.92','420']]){
   await p.fill('#f-end',end);await p.click('#tool-run');
   const [file]=await Promise.all([p.waitForEvent('download'),p.click('#tool-download')]);
   const buffer=fs.readFileSync(await file.path());
   assert.match(buffer.toString(),new RegExp('00:00:02,820 --> 00:00:03,'+duration));
   assert.deepEqual(buffer,fixtures[Math.round(Number(end)*1000)]);
   await qa.setInputFiles('#file',{name:'trim-'+end+'.srt',mimeType:'text/plain',buffer});
   await qa.waitForFunction(name=>document.body.innerText.includes(name),'trim-'+end+'.srt');
   const expected=end==='11.8'?2:0;
   await qa.locator('#summary').filter({hasText:'2 cues checked · '+expected+' findings'}).waitFor();
   if(expected)assert.match(await qa.innerText('#rows'),/480 ms on screen; minimum 500 ms[\s\S]+12 characters \/ 0.480 s exceeds 20 CPS/);
   console.log(end,await qa.innerText('#summary'));
  }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
