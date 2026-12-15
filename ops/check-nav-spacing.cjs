'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net';
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(u.pathname==='/spacing-exercise.css')return r.fulfill({contentType:'text/css',body:'*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-block-end:2em!important}'});
   if(process.argv[4]&&u.pathname==='/portal-assets/main.css')return r.fulfill({path:process.argv[4]});
   return r.continue();
  });
  let runs=0;
  for(const lang of ['/','/zh/'])for(const section of ['','collections/commerce/','collections/print/','collections/media/']){
   const url=host+lang+section;
   await p.goto(url);
   for(const spaced of [false,true]){
    if(spaced)await p.addStyleTag({url:'/spacing-exercise.css'});
    for(const width of [320,375,768,1280]){
     await p.setViewportSize({width,height:720});
     const info=await p.evaluate(()=>{
      const anchors=[...document.querySelectorAll('header .bar a')];
      const boxes=anchors.map(a=>a.getBoundingClientRect());
      const overlap=boxes.some((a,i)=>boxes.slice(i+1).some(b=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom));
      return {width:document.documentElement.scrollWidth,overlap,count:anchors.length,reachable:boxes.every((b,i)=>b.width>0&&b.height>0&&b.left>=0&&b.right<=innerWidth&&document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('a')===anchors[i])};
     });
     assert(info.count>=3&&info.width===width&&!info.overlap&&info.reachable,JSON.stringify({url,width,spaced,info}));
     runs++;
    }
   }
  }
  console.log(runs+' navigation checks passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
