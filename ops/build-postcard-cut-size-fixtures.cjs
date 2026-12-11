'use strict';
const {PDFDocument,StandardFonts,rgb}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const fs=require('node:fs/promises'),path=require('node:path');
const samples=[
 ['postcard-cut-metric.pdf',100*72/25.4,150*72/25.4,'100 x 150 mm'],
 ['postcard-cut-inch.pdf',4*72,6*72,'4 x 6 in (101.6 x 152.4 mm)'],
];
(async()=>{
 const out=process.argv[2];
 if(!out)throw Error('Provide the output directory explicitly.');
 for(const [file,w,h,label] of samples){
  const doc=await PDFDocument.create({updateMetadata:false});
  doc.setTitle('Fictional postcard cut size: '+label);
  const p=doc.addPage([w,h]),font=await doc.embedFont(StandardFonts.Helvetica);
  p.setTrimBox(0,0,w,h);
  p.drawRectangle({x:14,y:14,width:w-28,height:h-28,borderWidth:0.75,borderColor:rgb(0.25,0.25,0.25)});
  for(const [i,line] of ['Fictional cut-size sample',label,'No bleed or image. Not a production file.'].entries())
   p.drawText(line,{font,size:i===1?15:9,x:23,y:h-36-i*22});
  await fs.writeFile(path.join(out,file),await doc.save({useObjectStreams:false}));
 }
})().catch(error=>{console.error(error.message);process.exitCode=1;});
