'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]),fs=require('node:fs');
const site='https://kit.chcbz.net/caption-preflight/',stage=process.env.STAGE;
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:660},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
  p.setDefaultTimeout(4500);
  const errors=[],external=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),f=u.pathname.split('/').pop()||'index.html';
   if(!u.href.startsWith(site)||r.request().method()!=='GET'){if(u.href.includes('private'))external.push(u.href);return r.abort();}
   if(stage&&['index.html','ui.js','checklist-sample.html'].includes(f))return r.fulfill({path:stage+'/'+f});
   return r.continue();
  });
  await p.goto(site+'checklist-sample.html#burned-in-shorts');
  await p.locator('#burned-in-shorts a[href="./?example=srt-overlap#results"]').click();
  await p.locator("#portrait-preview summary").waitFor();
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.events=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.events++)});
  const open=()=>p.click('#portrait-preview summary'),text=()=>p.textContent('#portrait-caption');
  const verdict=pattern=>p.locator('#portrait-verdict').filter({hasText:pattern}).waitFor();
  const move=(id,value)=>p.locator('#portrait-'+id).evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},value);
  const download=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download'),p.click('#download')]);
   return fs.readFileSync(await d.path(),'utf8');
  };
  const before=await download();
  const jump=async(rule,expected)=>{
   const button=p.getByRole('button',{name:'View block 2 for '+rule,exact:true});
   await button.press('Enter');
   await p.press('#block-portrait','Enter');
   assert.equal(await p.inputValue('#portrait-index'),'2');
   assert.equal(await text(),expected);
   assert.ok(await p.locator('#portrait-return:focus').count());
   await p.fill('#portrait-index','1');
   await p.press('#portrait-return','Enter');
   assert.ok(await button.evaluate(x=>x===document.activeElement));
   assert.equal(await p.locator('#portrait-preview').evaluate(x=>x.open),false);
   assert.ok(await p.locator('#block-preview').isHidden());
  };
  await jump('Time overlap','Set it here.');
  await open();await verdict(/bottom strip/);
  await p.fill('#portrait-index','2');
  assert.equal(await text(),'Set it here.');
  await move('lift',25);await verdict(/clears/);
  await move('rail',35);await verdict(/right strip/);
  await move('rail',0);await move('foot',25);await verdict(/clears/);
  assert.equal(await download(),before);
  assert.equal(await p.evaluate(()=>window.events),0);
  await p.fill('#portrait-index','3');await verdict(/Choose a block/);assert.equal(await text(),'');
  const input='1\n00:00:00,000 --> 00:00:06,000\n<i>私有</i>\n<img src=private>\n';
  const load=async s=>p.setInputFiles('#file',{name:'private.srt',mimeType:'text/plain',buffer:Buffer.from(s)});
  await load('7\n00:00:00,000 --> 00:00:03,000\nFirst\n\n7\n00:00:04,000 --> 00:00:07,000\nSecond');
  await jump('Repeated cue number','Second');
  await load(input);
  assert.ok(await p.locator('#portrait-return').isHidden());
  await p.locator('#summary').filter({hasText:'1 cues checked'}).waitFor();
  assert.equal(await text(),'');
  await open();await verdict(/clears/);
  assert.equal(await text(),'私有\n<img src=private>');
  assert.equal(await p.locator('#portrait-preview img').count(),0);
  for(const width of [320,390,768,1024]){
   await p.setViewportSize({width,height:670});
   const box=await p.locator('#portrait-frame').boundingBox();
   assert.ok(Math.abs(box.width/box.height-9/16)<0.001);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.click('#clear-input');assert.equal(await text(),'');
  assert.equal(await p.textContent('#portrait-time'),'');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('9:16 local preview: sample and user file, strips, exact boundary, no HTML injection, clear, same QA download, no preview events, 320–1024 passed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
