'use strict';
const path=require('node:path');
const assert=require('node:assert/strict');
const math=require('../public/print-size-check/calc.js');
const pixels=(a,b,u)=>{
 const minimum=math.pixelTarget(a,b,u,300);
 const {width,height}=math.lockedTarget(a,b,minimum)||minimum;
 assert.equal(width*4,height*3);
 return [width,height].map(v=>v.toLocaleString('en-US')).join(' × ');
};
(async()=>{
 const browser=await require(process.argv[2]||'playwright').chromium.launch({executablePath:process.argv[3]});
 try {
  const p=await browser.newPage({viewport:{width:1200,height:630}});
  await p.route('**/*',r=>r.abort());
  await p.setContent(`<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;padding:52px 60px;background:#faf5e9;color:#133d36;font-family:"DejaVu Sans",sans-serif}
  header,footer,section{display:flex;align-items:center;justify-content:space-between}
  header{letter-spacing:2px;font-size:24px;font-weight:bold}
  h1{font-size:57px;letter-spacing:-2.2px;margin:35px 0}
  article{border-radius:18px;background:#10493f;color:#fffdf6;padding:38px;width:526px}
  article+article{background:#883b27}
  h2{font-size:38px;margin:0 0 21px}strong{font-size:54px;letter-spacing:-2px}
  span{display:block;font-size:24px;margin-top:10px}
  footer{margin-top:42px;border-top:2px solid #b5bbb2;padding-top:23px;font-size:26px}
  </style><header>KIT / PRINT SIZE CHECK <b>300 PPI</b></header>
  <h1>Same 3:4 ratio, different pixel sizes</h1>
  <section><article><h2>30 × 40 cm</h2><strong>${pixels(30,40,'cm')}</strong><span>pixels</span></article>
  <article><h2>12 × 16 in</h2><strong>${pixels(12,16,'in')}</strong><span>pixels</span></article></section>
  <footer>Minimum exact 3:4 exports before bleed <b>kit.chcbz.net</b></footer>`);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth===1200&&document.querySelector('footer').getBoundingClientRect().bottom<610));
  await p.screenshot({path:path.join(__dirname,'../public/print-size-check/locked-ratio.png')});
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
