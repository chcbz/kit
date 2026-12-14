'use strict';
const {chromium}=require(process.argv[2]||'playwright'),assert=require('node:assert/strict');
const base=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
(async()=>{
 // Chromium headless uses a temporary profile and an in-memory clipboard.
 const b=await chromium.launch({executablePath:process.argv[3],headless:true});
 try{
 const p=await b.newPage({viewport:{width:320,height:640},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
 await p.context().grantPermissions(['clipboard-write'],{origin:base});
 await p.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===base&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 p.setDefaultTimeout(5000);
 await p.addInitScript(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
 await p.goto(base+'/print-size-check/');
 await p.context().setOffline(true);
 await p.focus('#width');
 await p.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=1234;c.height=1678;
   const blob=await new Promise(resolve=>c.toBlob(resolve));
   await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
 });
 await p.keyboard.press('Control+v');
 await p.locator('#summary').filter({hasText:'1234 × 1678'}).waitFor();
 assert.match(await p.textContent('#summary'),/clipboard copies may be resized/);
 assert(await p.isVisible('#crop-photo'));
 assert.equal(await p.evaluate(()=>window.runs),1);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.evaluate(()=>{
   const dt=new DataTransfer();
   for(const n of ['a','b'])dt.items.add(new File(['bad'],n,{type:'image/png'}));
   document.querySelector('#width').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,cancelable:true}));
 });
 assert.match(await p.textContent('#artwork-file-status'),/one image/);
 assert.equal(await p.inputValue('#width'),'1234');
 await p.fill('#height','');await p.fill('#width','');
 await p.evaluate(()=>navigator.clipboard.writeText('1801 × 2401'));
 await p.keyboard.press('Control+v');
 assert.equal(await p.inputValue('#width'),'1801 × 2401');
 await p.click('#dims button');
 assert.match(await p.textContent('#summary'),/1801 × 2401/);
 assert.equal(await p.evaluate(()=>window.runs),2);
 await p.evaluate(()=>{
   const dt=new DataTransfer();
   dt.items.add(new File(['bad'],'bad.png',{type:'image/png'}));
   document.querySelector('#width').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,cancelable:true}));
 });
 await p.locator('#error').filter({hasText:'JPEG'}).waitFor();
 assert(await p.isHidden('#result'));
 assert.equal(await p.evaluate(()=>window.runs),2);
 console.log(base,'320px offline keyboard paste PNG + text, multi-file rejection, invalid image, 2 local events OK');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
