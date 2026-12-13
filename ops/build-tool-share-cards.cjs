'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const out=path.join(process.env.KIT_PORTAL_OUT||path.join(__dirname,'../public'),'portal-assets');
const cards=require('./tool-share-cards.cjs');
(async()=>{
 const browser=await require(process.argv[2]||'playwright').chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
  await page.route('**/*',r=>r.abort());
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0}body{background:#102f31;color:#fffdf3;font-family:"DejaVu Sans",sans-serif;padding:60px 68px}
  header,section,footer{display:flex;align-items:center;justify-content:space-between}
  header{font-size:29px;color:#a4efcd;font-weight:bold}
  b{background:#a4efcd;border-radius:14px;padding:9px 19px;color:#102f31;font-size:32px}
  h1{font-size:58px;letter-spacing:-2.5px;margin:42px 0 34px}
  section{color:#102f31;background:#f9f6eb;padding:42px 48px;border-radius:24px;font-size:56px;letter-spacing:-2px;font-weight:bold}
  span{color:#086750}i{color:#c45629;font-style:normal}
  p{margin-top:28px;font-size:32px;letter-spacing:-.6px}
  footer{position:absolute;bottom:48px;left:68px;right:68px;border-top:1px solid #547273;padding-top:20px;color:#c2d9d1;font-size:23px}
  header,section,p,h1{white-space:nowrap}
  </style><header><b>Kit</b><div id="tag"></div></header><h1 id="title"></h1>
  <section><div id="left"></div><i>→</i><span id="right"></span></section><p id="note"></p>
  <footer>Worked example<div>kit.chcbz.net</div></footer>`);
  fs.mkdirSync(out,{recursive:true});
  for(const c of Object.values(cards)){
   assert.ok(await page.evaluate(c=>{
    for(const e of document.querySelectorAll('[id]'))e.textContent=c[e.id];
    return [...document.body.children].every(e=>e.scrollWidth<=e.clientWidth)&&
     document.querySelector('footer').offsetTop-document.querySelector('p').getBoundingClientRect().bottom>20;
   },c),c.file);
   const file=path.join(out,c.file);
   await page.screenshot({path:file+'.tmp',type:'png'});
   fs.renameSync(file+'.tmp',file);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
