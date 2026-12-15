'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  const path='/tools/voided-label-credit-followup/';
  p.on("pageerror",console.error);
  await p.goto(host+path);
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  async function check(linked){
   assert.match(await p.inputValue("#tool-output"),/L8: 7.00 outstanding, 1 day \(not yet due\)/);
   const dl=p.waitForEvent('download');
   await p.click('#tool-review-csv');
   const data=fs.readFileSync(await (await dl).path(),'utf8').trim().replaceAll('\r','');
   assert.equal(data,'source,physical_line,issue\n'+(linked?'void,3,outstanding_not_due':'void,2,outstanding_follow_up\nvoid,3,outstanding_not_due\ncredit,3,missing_label'));
   assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
  }
  for(const width of [320,360]){
   await p.setViewportSize({width,height:720});
   for(const linked of [false,true]){
    await p.click('[data-kit-demo="'+(linked?'creditLinked':'creditUnlinked')+'"]');
    await check(linked);
   }
  }
  const file=async(key,name)=>{
   const buffer=fs.readFileSync((stage||'public')+path+'fictional-'+name+'.tsv');
   await p.setInputFiles('#label-'+key,{name:name+'.tsv',mimeType:'text/plain',buffer});
   await p.waitForFunction(([k,v])=>document.querySelector('#f-'+k).value===v,[key,buffer.toString()],{timeout:3000});
  };
  await file('voids','voids');
  for(const linked of [false,true]){
   await file('credits',linked?'linked':'credits');
   await p.click('#tool-run');
   await check(linked);
  }
  await p.setInputFiles('#label-credits',{name:'bad.tsv',mimeType:'text/plain',buffer:Buffer.from('bad')});
  await p.waitForFunction(()=>document.querySelector('#tool-status').textContent.includes('replace or edit'),null,{timeout:2500});
  assert(await p.isHidden('#tool-result'));
  await p.click('[data-kit-demo="creditLinked"]');
  await p.setInputFiles('#label-voids',{name:'other.tsv',mimeType:'text/plain',buffer:Buffer.from('label\tvoid_date\texpected_credit\nOTHER\t2026-11-27\t1.00')});
  await p.waitForFunction(()=>!document.querySelector('#f-credits').value,null,{timeout:2500});
  console.log('Offline demos, local TSV pair, replacement, redacted CSV, invalid header and peer clearing passed.');
 }finally{await browser.close()}
})();
