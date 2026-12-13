'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]);
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});p.setDefaultTimeout(4000);
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!=='https://kit.chcbz.net'||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&['/print-size-check/','/print-size-check/ui.js'].includes(u.pathname))
    return r.fulfill({path:process.argv[4]+(u.pathname.endsWith('/')?'/index.html':'/ui.js')});
   return r.continue()
  });
  await p.goto('https://kit.chcbz.net/print-size-check/');
  for(const [width,height] of [[320,568],[360,640],[390,844],[1280,720]]){
   await p.setViewportSize({width,height});
   const box=await p.locator('#dims button').boundingBox();
   assert.ok(box.y+box.height<=height);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  }
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.runs++)});
  const drop=(mode)=>p.evaluate(async mode=>{
   const d=new DataTransfer(),canvas=document.createElement('canvas');
   canvas.width=501;canvas.height=701;
   const png=await new Promise(resolve=>canvas.toBlob(resolve));
   if(mode==='text')d.setData('text/plain','320 x 600');
   else for(let i=0;i<(mode==='multi'?2:1);i++)d.items.add(new File([mode==='bad'?'broken':png],i+'.png',{type:'image/png'}));
   const zone=document.querySelector('#artwork');
   const send=type=>zone.dispatchEvent(new DragEvent(type,{dataTransfer:d,cancelable:true,bubbles:true}));
   send('dragover');const highlight=zone.classList.contains('drag-over');
   return [highlight,send('drop'),zone.classList.contains('drag-over')];
  },mode);
  assert.deepEqual(await drop('text'),[false,true,false]);
  assert.deepEqual(await drop('one'),[true,false,false]);
  await p.locator('#crop-photo:visible').waitFor();
  assert.equal(await p.inputValue('#width'),'501');assert.equal(await p.inputValue('#height'),'701');
  await drop('multi');assert.match(await p.innerText('#artwork-file-status'),/just one/);
  assert.equal(await p.inputValue('#height'),'701');
  await drop('bad');await p.locator('#error').getByText(/Choose a JPEG/).waitFor();
  assert.ok(await p.isHidden('#result'));assert.equal(await p.inputValue('#width'),'');
  assert.equal(await p.evaluate(()=>window.runs),0);
  console.log('First-screen button at four sizes. Offline single, multiple, invalid and text drops; no synthetic runs.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
