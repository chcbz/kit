'use strict';
const assert=require('node:assert/strict');
require('../tools/bulk/free-csv-delivery-handoff.js');
const t=KitPack.find(t=>t.id==='csv-record-physical-line-locator'),demo=t.quickDemos.pandasError;
assert.equal(demo.data,'day,notes\n1,"top\nbottom"\n2,done,extra');
assert.match(t.run(demo),/line=3 → Source record 2: physical lines 2–3. Fields counted: 2.\nrecord=3 → Source record 3: physical line 4. Fields counted: 3./);
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await b.newPage({viewport:{width:600,height:420},deviceScaleFactor:2});
  await page.route('**/*',r=>r.abort());
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;padding:20px 24px;background:#f4f6f4;color:#163738;font:24px "DejaVu Sans"}
  h1{font-size:31px;margin:0 0 15px;letter-spacing:-1px}
  section{display:grid;grid-template-columns:80px 274px 1fr;gap:3px}
  div{display:flex;align-items:center;justify-content:center;background:white;min-height:60px;border-radius:7px}
  header{text-align:center;background:#183c3d;color:white;padding:9px 0;font-weight:bold;font-size:21px;border-radius:7px}
  code{padding:0 14px;background:white;display:flex;align-items:center;border-radius:7px;font:28px "DejaVu Sans Mono"}
  .wrap{background:#c8efe3;color:#145347}.last{background:#ffe2c7;color:#743300}
  .wide{grid-row:span 2;font-weight:bold;flex-direction:column;gap:5px}
  small{font-weight:normal;font-size:20px}
  strong{text-decoration:underline;text-underline-offset:5px}
  footer{font-size:21px;margin-top:14px}
  </style>
  <h1>4 physical lines, 3 CSV records</h1>
  <section><header>Line</header><header>CSV text</header><header>Record</header>
  <div>1</div><code>day,notes</code><div>1 · header</div>
  <div class="wrap">2</div><code class="wrap">1,"top</code><div class="wrap wide">2 · two fields<small>quoted newline</small></div>
  <div class="wrap">3</div><code class="wrap">bottom"</code>
  <div class="last">4</div><code class="last">2,done,<strong>extra</strong></code><div class="last">3 · three fields</div></section>
  <footer>The extra field is in record 3, on line 4.</footer>`);
  assert.equal(await page.evaluate(()=>document.querySelector('footer').getBoundingClientRect().bottom<420&&[...document.querySelectorAll('section>*')].every(x=>x.scrollWidth<=x.clientWidth)),true);
  await page.screenshot({path:__dirname+'/../public/collections/commerce/csv-line-vs-record.png'});
  if(process.argv[4])await page.screenshot({path:process.argv[4],scale:'css'});
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
