'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {PDFDocument,PDFName,decodePDFRawStream}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const out=path.resolve(process.env.KIT_ARTWORK_CONTROL_OUT||path.join(__dirname,'../public/collections/print'));
const check=process.argv.includes('--check');

(async()=>{
 for(const [state,width] of [['extends-to-bleed',441],['stops-at-trim',432]]){
  const pdf=await PDFDocument.create({updateMetadata:false});
  const page=pdf.addPage([441,666]), ctx=pdf.context;
  page.setCropBox(0,0,441,666);
  page.setBleedBox(0,0,441,666);
  page.setTrimBox(0,9,432,648);
  const operations='q 0.1 0.4 0.6 rg 0 0 '+width+' 666 re f Q\n';
  page.node.set(PDFName.of('Contents'),ctx.register(ctx.flateStream(operations)));
  const bytes=Buffer.from(await pdf.save());
  const [reopened]=(await PDFDocument.load(bytes,{updateMetadata:false})).getPages();
  const full={x:0,y:0,width:441,height:666};
  assert.deepEqual(reopened.getMediaBox(),full);
  assert.deepEqual(reopened.getCropBox(),full);
  assert.deepEqual(reopened.getBleedBox(),full);
  assert.deepEqual(reopened.getTrimBox(),{x:0,y:9,width:432,height:648});
  assert.equal(Buffer.from(decodePDFRawStream(reopened.node.Contents()).decode()).toString(),operations);
  const target=path.join(out,'fictional-book-band-'+state+'.pdf');
  if(check)assert.deepEqual(fs.readFileSync(target),bytes);
  else fs.writeFileSync(target,bytes);
 }
 console.log('Two deterministic book PDFs: identical production boxes, different rightmost 9 pt of artwork.');
})().catch(error=>{console.error(error);process.exitCode=1;});
