'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {PDFDocument,PDFName}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const {chromium}=require(process.argv[2]||'playwright');
const folder=path.join(__dirname,'../public/receipt-gap-review');

(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const page=await browser.newPage({offline:true});
    page.setDefaultTimeout(10000);
    const remote=[];
    page.on('request',req=>{if(/^https?:/.test(req.url()))remote.push(req.url());});
    const artifacts=[];
    for(const [part,omit,title] of [
      ['worksheet','#answer-key','Month-end receipt review — classroom worksheet'],
      ['answer-key','article','Month-end receipt review — answer key']
    ]){
      await page.goto(pathToFileURL(path.join(folder,'month-end-receipt-exercise.html')).href);
      assert.equal(await page.locator('script,iframe,form').count(),0);
      await page.evaluate(({omit,title})=>{
        document.querySelector(omit).remove();
        document.title=title;
      },{omit,title});
      assert.equal(await page.locator(omit).count(),0);
      assert.equal(await page.getByText('Prepared by Hugh Chen, Kit maintainer.',{exact:true}).count(),1);
      await page.addStyleTag({content:'@media print{.answer{break-before:auto}}'});
      for(const format of ['Letter','A4']){
        const bytes=await page.pdf({format,preferCSSPageSize:true,tagged:true});
        const pdf=await PDFDocument.load(bytes,{updateMetadata:false});
        assert.equal(pdf.getPageCount(),1,part+' '+format);
        assert.equal(pdf.getTitle(),title);
        assert.ok(pdf.catalog.has(PDFName.of('StructTreeRoot')));
        artifacts.push([part+'-'+format.toLowerCase()+'.pdf',bytes]);
      }
    }
    assert.deepEqual(remote,[]);
    for(const [name,bytes] of artifacts)await fs.writeFile(path.join(folder,'receipt-exercise-'+name),bytes);
    console.log('Rendered four tagged one-page PDFs; worksheet excludes answer DOM; no network requests.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
