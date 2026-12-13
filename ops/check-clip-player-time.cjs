'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const site='https://kit.chcbz.net',base=site+'/tools/clip-subtitle-extract/',stage=process.argv[4];
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'},viewport:{width:320,height:640}});
  p.setDefaultTimeout(5500);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||r.request().method()!=='GET'||/^\/api\/|analytics/.test(u.pathname))return r.abort();
   if(stage&&u.href===base)return r.fulfill({path:path.join(stage,'new.html')});
   if(stage&&u.pathname.startsWith('/portal-assets/kit-media-'))return r.fulfill({path:path.join(stage,'raw',u.pathname)});
   return r.continue();
  });
  await p.goto(base+'#worked-example');
  await p.context().setOffline(true);
  await p.evaluate(()=>{
   window.clipRuns=0;
   document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.clipRuns++);
  });
  await p.click('#tool-run');
  const demo=await p.inputValue('#tool-output');
  assert.match(demo,/00:00:06,000 --> 00:00:07,000/);
  await p.fill('#f-start','12');await p.fill('#f-end','+7');await p.click('#tool-run');
  assert.equal(await p.inputValue('#tool-output'),demo);
  assert.equal(await p.evaluate(()=>window.clipRuns),0);
  const source='1\n00:00:11,000 --> 00:00:13,000\nOpening.\n\n2\n00:00:18,000 --> 00:00:20,000\nCafé.\n';
  await p.locator('#clip-srt-file').setInputFiles({name:'fixture.srt',mimeType:'text/plain',buffer:Buffer.from(source)});
  await p.waitForFunction(()=>document.querySelector('#f-src').value.includes('Café'));
  const run=async(start,end)=>{
   await p.fill('#f-start',start);await p.fill('#f-end',end);await p.click('#tool-run');
   return p.inputValue('#tool-output');
  };
  assert.equal(await run('12','19'),'1\n00:00:00,000 --> 00:00:01,000\nOpening.\n\n2\n00:00:06,000 --> 00:00:07,000\nCafé.');
  assert.equal(await p.evaluate(()=>window.clipRuns),1);
  const wanted='1\n00:00:00,000 --> 00:00:00,999\nOpening.\n\n2\n00:00:05,999 --> 00:00:06,499\nCafé.';
  assert.equal(await run('0:12.001','18,5'),wanted);
  assert.equal(await run('0:12.001','+0:06,499'),wanted);
  assert.equal(await run('12','+0'),'');
  assert.ok(await p.locator('#tool-result').isHidden());
  assert.equal(await run('12.001','+6.499'),wanted);
  assert.match(await p.innerText('#clip-boundary-summary'),/Shortened at clip in: 1. Shortened at clip out: 1/);
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#tool-download')]);
  assert.equal(fs.readFileSync(await file.path(),'utf8').trim(),wanted);
  assert.equal(await run('0:60','19'),'');
  assert.equal(await p.textContent('#clip-boundary-summary'),'');
  assert.ok(await p.locator('#tool-result').isHidden());
  assert.equal(await run('00:00:12,001','00:00:18.500'),wanted);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  console.log('320px offline: seconds, player clock, exact SRT download, invalid time clearing and recovery passed.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
