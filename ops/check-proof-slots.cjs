'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',base='/tools/proof-contact-sheet-index/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:660},serviceWorkers:'block'});
  p.setDefaultTimeout(4500);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true);
  });
  let offline=false;
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(offline||u.origin!==site||r.request().method()!=='GET'||u.pathname.startsWith('/api/')){
    errors.push(u.pathname);return r.abort();
   }
   if(process.argv[4]&&u.pathname.startsWith('/tools/')){
    const path=process.argv[4]+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
    if(fs.existsSync(path))return r.fulfill({path});
   }
   return r.continue();
  });
  await p.goto(site+base+'#example');
  offline=true;await p.context().setOffline(true);
  const find=async slots=>{
   await p.fill('#proof-slots',slots);await p.locator('#proof-find').press('Enter');
   return p.inputValue('#proof-names');
  };
  await p.click('#tool-run');
  assert.equal(await find('P2 R1 C1\np1 r1 c2'),'bay.jpg\njetty.jpg');
  await p.click('#proof-select');
  assert.equal(await p.locator('#proof-names').evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),'bay.jpg\njetty.jpg');
  assert.equal(await p.evaluate(()=>window.runs),0);
  for(const [slot,reason] of [['P2 R1 C2','no proof'],['P01 R1 C1','that position already'],['P0 R1 C1','no proof'],['R1 C2','use a position']]){
   assert.equal(await find('P1 R1 C1\n'+slot),'');
   assert((await p.innerText('#proof-status')).includes('Line 2: '+reason));
   assert(await p.isHidden('#proof-list'));
  }
  await p.fill('#f-names','Private — file.jpg\n<draft>.jpg');
  assert(await p.isHidden('#proof-lookup'));
  assert.equal(await p.inputValue('#proof-slots'),'');
  await p.click('#tool-run');
  assert.equal(await find('P1 R1 C2\nP1 R1 C1'),'<draft>.jpg\nPrivate — file.jpg');
  assert.equal(await p.evaluate(()=>window.runs),1);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(p.url(),site+base+'#example');
  await p.fill('#f-columns','1');assert(await p.isHidden('#proof-lookup'));
  await p.fill('#f-rows','1');
  await p.fill('#f-names',Array.from({length:200},(_,i)=>i+'.jpg').join('\n'));
  await p.click('#tool-run');assert.equal(await find('P200 R1 C1'),'199.jpg');
  await p.fill('#f-names','a\na');await p.click('#tool-run');assert(await p.isHidden('#proof-lookup'));
  assert.deepEqual(errors,[]);
  console.log('320px offline proof lookup: selection order, copy selection, invalid/duplicate, draft reset, 200 pages and demo exclusion passed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
