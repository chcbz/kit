'use strict';
// Static examples only. Run after the bulk build so the sample tables exist.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../public');
const file=f=>path.join(root,f);
const read=f=>fs.readFileSync(file('tools/bank-confirmed-ledger-split-check/fictional-'+f+'.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(line=>line.split(','));
const bank=read('bank'),ledger=read('ledger');
const amounts=bank.map(([key,,amount])=>{
 const cents=Number(amount.replace('.',''));
 const posted=ledger.filter(row=>row[0]===key).reduce((n,row)=>n+Number(row[3].replace('.','')),0);
 return [key,cents,posted,posted-cents];
});
assert.deepEqual(amounts,[['B-10',8410,8410,0],['B-20',3480,3470,-10],['B-30',14800,14810,10]]);
require('../tools/bulk/free-spatial-package.js');
const wms=KitPack.find(t=>t.id==='wms-epsg4326-bbox-axis-preview');
const result=wms.run(Object.fromEntries(wms.fields.map(([key,,value])=>[key,value])));
assert.ok(result.includes('BBOX=-74.1,40.5,-73.7,40.9')&&result.includes('BBOX=40.5,-74.1,40.9,-73.7'));
const usd=n=>(n/100).toFixed(2);
const bankHtml='<h1>Two errors, one balanced batch</h1><div class="grid"><b>Key</b><b>Bank</b><b>Ledger</b><b>Gap</b>'+
 amounts.map(([key,a,b,d])=>'<span>'+key+'</span><span>'+usd(a)+'</span><span>'+usd(b)+'</span><strong class="'+(d<0?'red':'green')+'">'+(d>0?'+':'')+usd(d)+'</strong>').join('')+
 '<b>Total</b><b>266.90</b><b>266.90</b><b>0.00</b></div><footer>USD · Gap = posted ledger minus bank</footer>';
const lon='<span class="green">−74.1</span>',lat='<span class="red">40.5</span>';
const mapHtml='<h1>EPSG:4326 · BBOX axis order</h1><div class="grid axis"><b>WMS 1.1.1</b><b>Longitude</b><b>Latitude</b><span>SRS</span>'+lon+lat+
 '</div><svg width="560" height="78" viewBox="0 0 560 78"><path stroke="#146b5d" stroke-width="5" fill="none" d="M280 0 L465 70 M445 72 L465 70 L454 53"/><path stroke="white" stroke-width="16" d="M465 0 L280 70"/><path stroke="#ab4014" stroke-width="5" fill="none" d="M465 0 L280 70 M300 72 L280 70 L291 53"/></svg>'+
 '<div class="grid axis"><span>CRS</span>'+lat+lon+'<b>WMS 1.3.0</b><b>Latitude</b><b>Longitude</b></div><footer>Swap both coordinate pairs in BBOX.</footer>';
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await b.newPage({viewport:{width:600,height:410},deviceScaleFactor:2});
  await page.route('**/*',r=>r.abort());
  for(const [p,body] of [['receipt-gap-review/offsetting-ledger-splits.png',bankHtml],['collections/print/wms-bbox-axis-order.png',mapHtml]]){
   await page.setContent('<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{background:#f3f6ef;color:#123936;padding:20px;font:25px "DejaVu Sans"}h1{font-size:29px;letter-spacing:-1px;margin-bottom:16px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:3px}.axis{grid-template-columns:repeat(3,1fr)}svg{display:block}.grid>*{font-variant-numeric:tabular-nums;background:#fff;text-align:center;padding:10px 0;border-radius:5px}b{background:#153d39!important;color:#fff;font-size:23px}.green{background:#cbede2;color:#135e52;font-weight:bold}.red{background:#ffe0ca;color:#903711;font-weight:bold}footer{margin-top:16px;font-size:23px}</style>'+body);
   assert.ok(await page.evaluate(()=>document.querySelector('footer').getBoundingClientRect().bottom<=410&&[...document.querySelectorAll('.grid>*,h1')].every(x=>x.scrollWidth<=x.clientWidth)),p);
   await page.screenshot({path:file(p)});
   if(process.argv[4])await page.screenshot({path:path.join(process.argv[4],path.basename(p)),scale:'css'});
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
