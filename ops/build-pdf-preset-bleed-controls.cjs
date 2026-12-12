'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PDFDocument,PDFName,decodePDFRawStream}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const out=path.resolve(__dirname,'../public/collections/print');
const trim=[12,12,180,120];
const controls=[
 ['fictional-preset-declared-bleed.pdf',[3,3,198,138]],
 ['fictional-preset-zero-bleed.pdf',trim]
];
const commands='q 0 0.45 0.65 rg 12 12 180 120 re f Q\n';
const rect=box=>[box.x,box.y,box.width,box.height];
(async()=>{
 for(const [filename,box] of controls){
  const pdf=await PDFDocument.create({updateMetadata:false});
  const page=pdf.addPage([198,138]);
  page.setMediaBox(...box);
  page.setCropBox(...box);
  page.setTrimBox(...trim);
  page.setBleedBox(...box);
  page.node.set(PDFName.of('Contents'),pdf.context.register(pdf.context.flateStream(commands)));
  const bytes=Buffer.from(await pdf.save());
  const p=(await PDFDocument.load(bytes,{updateMetadata:false})).getPages()[0];
  for(const key of ['MediaBox','CropBox','TrimBox','BleedBox']) assert.ok(p.node.has(PDFName.of(key)));
  assert.deepEqual(rect(p.getTrimBox()),trim);
  for(const key of ['MediaBox','CropBox','BleedBox']) assert.deepEqual(rect(p['get'+key]()),box);
  assert.equal(Buffer.from(decodePDFRawStream(p.node.Contents()).decode()).toString(),commands);
  if(process.argv.includes('--check'))assert.deepEqual(fs.readFileSync(path.join(out,filename)),bytes);
  else fs.writeFileSync(path.join(out,filename),bytes,{flag:'wx'});
 }
 console.log('Two synthetic PDFs share artwork and trim; declared bleed is 9 pt per edge versus 0.');
})().catch(error=>{console.error(error);process.exitCode=1;});
