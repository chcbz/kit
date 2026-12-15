'use strict';
// node ops/check-docx-width-local.cjs <playwright module> <chromium path> [built public directory]
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]),{xml,pack}=require('./docx-width-fixture.cjs');
const origin='https://kit.chcbz.net',stage=process.argv[4];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:690},serviceWorkers:'block'});
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||r.request().method()!=='GET'||!/^\/(tools|portal-assets)\//.test(u.pathname))return r.abort();
   return stage?r.fulfill({path:stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'')}):r.continue();
  });
  const run=async expected=>{
   await p.click('#tool-run');
   const actual=await p.inputValue('#tool-output');
   assert(actual.includes(expected),actual);
  };
  const load=async(buffer,expected,name='case.docx')=>{
   await p.setInputFiles('#width-file',{name,mimeType:'application/octet-stream',buffer});
   await p.waitForFunction(s=>document.getElementById('width-read').textContent.includes(s),expected);
  };
  for(const grid of [false,true]){
   const slug=grid?'docx-table-grid-width-tieout':'docx-section-body-twip-budget';
   await p.context().setOffline(false);
   const url=origin+'/tools/'+slug+'/';
   await p.goto(url);await p.locator('#width-file:enabled').waitFor();
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=320));
   const link=new URL(await p.getAttribute('#width-import a[download]','href'),url);
   assert.equal(link.href,url+'fictional-grid-overage.docx');
   const bytes=stage?fs.readFileSync(stage+link.pathname):await (await p.request.get(link.href)).body();
   assert.deepEqual(bytes,pack());
   await p.context().setOffline(true);
   await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
   await load(bytes,'loaded');
   await run(grid?'Grid minus supplied width: 10 twips.':'9360 × 13680 twips');
   if(grid){
    await p.fill('#f-widths','3200,3060,3100');await run('Grid total matches');
   }
   assert.equal(await p.evaluate(()=>window.runs),0);
   const changed=xml.replace('12240','12241');
   await load(pack(changed,'word/alternate.xml'),'loaded');
   await run(grid?'Grid minus supplied width: 9 twips.':'9361 × 13680 twips');
   assert.equal(await p.evaluate(()=>window.runs),1);
   await load(Buffer.from(xml.replace('<w:p/>','<w:p><w:pPr><w:sectPr/></w:pPr></w:p>')),'one section','case.xml');
   assert.equal(await p.inputValue('#tool-output'),'');
   assert(await p.evaluate(()=>Array.from(document.querySelectorAll('[data-field]')).every(e=>!e.value)));
   if(grid){
    await load(pack(xml.replace('<w:p/>','<w:tbl/>')),'one body table');
    await load(pack(xml.replace('gutter="0"','gutter="123"')),'manual reference');
    await load(pack(xml.replace('<w:gridCol w:w="3200"/>','<w:gridCol/>')),'explicit');
    await load(pack(xml.replace('<w:sectPr>','<w:sectPr><w:cols w:num="2"/>')),'manual reference');
   }
   await load(Buffer.from(xml.replace('http://schemas.openxmlformats.org/wordprocessingml/2006/main','http://purl.oclc.org/ooxml/wordprocessingml/main')),'loaded','strict.xml');
   console.log(slug,'OK');
  }
 }finally{await b.close();}
})();
