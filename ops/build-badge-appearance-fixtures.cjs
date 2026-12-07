'use strict';
// Synthetic teaching PDFs; never reads or uses attendee data.
const fs=require('node:fs'),path=require('node:path');
const {PDFDocument,StandardFonts,rgb}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const folder=path.resolve(__dirname,'../public/collections/print');
const fixedDate=new Date('2026-12-05T00:00:00Z');
async function build(name,color){
  const pdf=await PDFDocument.create();
  pdf.setTitle('Kit example: fictional event badge');
  pdf.setAuthor('Kit');
  pdf.setCreationDate(fixedDate);
  pdf.setModificationDate(fixedDate);
  const page=pdf.addPage([288,216]),font=await pdf.embedFont(StandardFonts.Helvetica);
  page.drawRectangle({x:12,y:12,width:264,height:192,color:rgb(1,1,1),borderColor:rgb(0,0,0),borderWidth:1});
  page.drawText('FICTIONAL EVENT', {x:64,y:160,size:12,font,color:rgb(0,0,0)});
  page.drawText('Mira North', {x:64,y:95,size:22,font,color});
  const bytes=await pdf.save({useObjectStreams:false});
  fs.writeFileSync(path.join(folder,name),bytes);
}
(async()=>{
  await build('fictional-badge-name-visible.pdf',rgb(0,0,0));
  await build('fictional-badge-name-white.pdf',rgb(1,1,1));
})().catch(error=>{console.error(error);process.exitCode=1;});
