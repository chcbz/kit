'use strict';
const {PDFDocument,PDFName,PDFString,degrees}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const samples=[
  ['pdf-trim-bleed-proof-example.pdf',[0,0,450,666],[9,9,432,648]],
  ['pdf-trim-bleed-final-example.pdf',[100,40,450,664],[109,49,432,648]]
 ];
 for(const [name,bleed,trim] of samples){
  const pdf=await PDFDocument.create({updateMetadata:false});
  const page=pdf.addPage([600,760]);
  page.setBleedBox(...bleed);
  page.setTrimBox(...trim);
  // Deliberately blank: tests measure the boxes, never infer artwork coverage.
  const bytes=await pdf.save();
  fs.writeFileSync(path.resolve(__dirname,'../public/collections/print',name),bytes);
 }
 const scan=await PDFDocument.create({updateMetadata:false});
 for(let i=0;i<4;i++){
  const page=scan.addPage([450,666]);
  if(i===2)continue;
  page.setTrimBox(9,9,432,648);
  page.setBleedBox(0,0,450,i===1?664:666);
  if(i===3)page.setCropBox(0,0,445,666);
 }
 fs.writeFileSync(path.resolve(__dirname,'../public/collections/print/pdf-all-page-bleed-example.pdf'),await scan.save());
 const units=await PDFDocument.create({updateMetadata:false});
 for(const height of [666,665.75]){
  const page=units.addPage([450,666]);
  page.setTrimBox(9,9,432,648);
  page.setBleedBox(0,0,450,height);
 }
 fs.writeFileSync(path.resolve(__dirname,'../public/collections/print/fictional-bleed-inch-vs-mm.pdf'),await units.save());
 const bound=await PDFDocument.create({updateMetadata:false});
 for(let i=0;i<4;i++){
  const page=bound.addPage([450,666]);
  if(i===3)continue;
  page.setBleedBox(0,0,450,666);
  if(i===2){
   page.setTrimBox(9,0,432,657);
   page.setRotation(degrees(90));
  }else page.setTrimBox(0,9,441,648);
 }
 fs.writeFileSync(path.resolve(__dirname,'../public/collections/print/pdf-bound-interior-bleed-example.pdf'),await bound.save());
 const intent=await PDFDocument.create({updateMetadata:false});
 intent.addPage([450,666]);
 // Deliberate stub: this fixture checks dictionary fields, not ICC validity or print conformance.
 const profile=intent.context.register(intent.context.stream(Uint8Array.of(0),{N:3}));
 const dictionary=intent.context.obj({Type:'OutputIntent',S:'GTS_PDFX',OutputConditionIdentifier:PDFString.of('Custom'),DestOutputProfile:profile});
 intent.catalog.set(PDFName.of('OutputIntents'),intent.context.obj([intent.context.register(dictionary)]));
 fs.writeFileSync(path.resolve(__dirname,'../public/collections/print/fictional-pdf-output-intent-example.pdf'),await intent.save());
})().catch(e=>{console.error(e.message);process.exitCode=1});
