'use strict';
const {writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {PDFDocument,PDFName,PDFString,StandardFonts}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const dir=join(__dirname,'../public/collections/print');
const original=['A','B','C'],reordered=['C','A','B'];
const labels={A:'i',B:'A-40',C:'B-7'};
const tsv=values=>'physical_page\tlabel\n'+values.map((v,i)=>(i+1)+'\t'+v).join('\n')+'\n';
(async()=>{
 const originalPdf=await PDFDocument.create({updateMetadata:false});
 const font=await originalPdf.embedFont(StandardFonts.Helvetica);
 for(const id of original){
  const p=originalPdf.addPage([360,240]);
  p.drawText('Synthetic sheet '+id,{x:32,y:180,font,size:22});
  p.drawText('Body identity: '+id,{x:32,y:116,font,size:16});
 }
 async function make(name,order,numberTree){
  const pdf=await PDFDocument.create({updateMetadata:false});
  pdf.setTitle('Synthetic PDF label reorder exercise');
  for(const page of await pdf.copyPages(originalPdf,order.map(id=>original.indexOf(id))))pdf.addPage(page);
  pdf.catalog.set(PDFName.of('PageLabels'),pdf.context.obj({
   Nums:numberTree.flatMap((label,i)=>[i,{P:PDFString.of(label)}])
  }));
  writeFileSync(join(dir,'pdf-reorder-label-'+name+'.pdf'),await pdf.save({useObjectStreams:false}));
 }
 await make('source',original,original.map(id=>labels[id]));
 await make('position',reordered,original.map(id=>labels[id]));
 await make('sheet',reordered,reordered.map(id=>labels[id]));
 writeFileSync(join(dir,'pdf-reorder-label-approved.tsv'),tsv(reordered.map(id=>labels[id])));
 writeFileSync(join(dir,'pdf-reorder-label-position.tsv'),tsv(original.map(id=>labels[id])));
})().catch(error=>{console.error(error);process.exitCode=1;});
