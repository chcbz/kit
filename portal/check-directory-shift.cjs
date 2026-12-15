'use strict';
// Hold the real filter until after the first paint; measure the same links twice.
const {chromium}=require(process.argv[2]),assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const routes=['','/zh'].flatMap(lang=>['/','/collections/commerce/','/collections/print/','/collections/media/'].map(path=>lang+path));
 for(const [width,height] of [[360,800],[1280,900]]){
  const c=await b.newContext({viewport:{width,height},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const p=await c.newPage();p.setDefaultTimeout(8000);
  let ready;
  await p.addInitScript(()=>{
   window.shifts=[];
   new PerformanceObserver(list=>list.getEntries().forEach(e=>{if(!e.hadRecentInput)window.shifts.push(e.value)})).observe({type:'layout-shift',buffered:true});
  });
  await p.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|^\/api\//.test(u.pathname))return r.abort();
   if(u.pathname==='/portal-assets/main.css'&&process.argv[4])return r.fulfill({path:process.argv[4]});
   if(u.pathname==='/portal-assets/filter.js')await ready;
   return r.continue();
  });
  for(const route of routes){
   let release;ready=new Promise(resolve=>{release=resolve});
   const paint=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   const pos=()=>p.evaluate(()=>['.directory-start','#directory-grid'].map(q=>document.querySelector(q).getBoundingClientRect().top));
   await p.goto(site+route,{waitUntil:'commit'});
   await p.waitForFunction(()=>document.readyState==='interactive');
   await paint();
   const before=await pos();
   release();
   await p.waitForLoadState('domcontentloaded');
   await p.getByRole('searchbox').waitFor();await paint();
   const after=await pos();
   const delta=after.map((n,i)=>Math.round(n-before[i]));
   const shifts=await p.evaluate(()=>window.shifts.reduce((a,b)=>a+b,0));
   console.log(JSON.stringify({width,route,delta,shiftSum:+shifts.toFixed(4)}));
   if(!process.env.KIT_SHIFT_BASELINE)assert(delta.every(n=>Math.abs(n)<=1),JSON.stringify({width,route,delta}));
  }
  await c.close();
 }
 const plain=await b.newPage({javaScriptEnabled:false,viewport:{width:360,height:800},extraHTTPHeaders:{DNT:'1'}});
 await plain.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==site||/analytics|^\/api\//.test(u.pathname))return r.abort();
  if(u.pathname==='/portal-assets/main.css'&&process.argv[4])return r.fulfill({path:process.argv[4]});
  return r.continue();
 });
 for(const route of ['/','/zh/']){
  await plain.goto(site+route);
  assert(await plain.evaluate(()=>['.search','.filters','#directory-count'].every(s=>document.querySelector(s).getBoundingClientRect().height===0)));
  assert(await plain.locator('#directory-grid a.go').last().isVisible());
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
