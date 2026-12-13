'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  for(const slug of ['/','/zh/collections/media/']){
   let previous;
   for(const supported of [false,true]){
    const page=await b.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
    try{
     const errors=[];
     page.on('pageerror',e=>errors.push(e.message));
     await page.addInitScript(supported=>{
      Object.defineProperty(navigator,'doNotTrack',{value:'1'});
      window.jobs=[];
      window.requestIdleCallback=supported?fn=>jobs.push(fn):undefined;
     },supported);
     await page.route('**/*',r=>{
      const q=r.request(),u=new URL(q.url());
      if(q.method()!=='GET'||u.origin!==site||u.pathname.startsWith('/api/'))return r.abort();
      if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({path:process.argv[4]});
      return r.continue();
     });
     await page.goto(site+slug);
     const result=await page.evaluate(supported=>{
      const input=document.querySelector('input[type=search]');
      const states=[jobs.length];
      input.focus();states.push(jobs.length);
      if(supported){
       jobs.shift()({timeRemaining:()=>0});states.push(jobs.length);
       input.blur();jobs.shift()({timeRemaining:()=>10});states.push(jobs.length);
       input.focus();states.push(jobs.length);
      }
      input.value='SRT';input.dispatchEvent(new Event('input'));
      if(supported)jobs.shift()({timeRemaining:()=>10});
      const ids=Array.from(document.querySelectorAll('.grid [data-tool]:not([hidden])'),el=>el.dataset.tool);
      input.value='';input.dispatchEvent(new Event('input'));input.blur();input.focus();
      states.push(jobs.length);
      return {ids,states};
     },supported);
     assert.deepEqual(result.states,supported?[0,1,1,0,1,0]:[0,0,0]);
     assert.ok(result.ids.length);
     previous??=result.ids;
     assert.deepEqual(result.ids,previous);
     assert.deepEqual(errors,[]);
    }finally{await page.close();}
   }
  }
  console.log('No idle API, zero deadline, blur, early paste and reset passed on home and Chinese media.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
