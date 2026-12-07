'use strict';
const {PDFDocument, StandardFonts, rgb}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const {writeFileSync}=require('node:fs');
const {join}=require('node:path');

const out=join(__dirname,'../public/collections/print');
const versions=[
 ['before','Edition A',[['North',[['001','10.00'],['002','5.00']]],['South',[['001','20.00'],['002','7.00']]]]],
 ['after','Edition B',[['South',[['002','7.00'],['001','18.00']]],['North',[['002','5.00'],['001','12.00']]]]]
];

(async()=>{
 for(const [suffix,edition,sections] of versions){
  const pdf=await PDFDocument.create({updateMetadata:false});
  pdf.setTitle('Fictional depot rates - '+edition);
  const page=pdf.addPage([450,460]);
  const regular=await pdf.embedFont(StandardFonts.Helvetica);
  const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const draw=(text,x,y,size=12,font=regular)=>page.drawText(text,{x,y,size,font});
  draw('Fictional depot rates - '+edition,44,411,19,bold);
  draw('Synthetic verification fixture. Not a real rate schedule.',44,383,10);
  let y=340;
  for(const [region,rows] of sections){
   draw(region+' depot',44,y,14,bold);
   draw('Local code',44,y-25,12,bold);
   draw('Rate (USD)',225,y-25,12,bold);
   page.drawLine({start:{x:44,y:y-31},end:{x:405,y:y-31},color:rgb(.3,.3,.3),thickness:.5});
   rows.forEach(([code,rate],i)=>{
    draw(code,44,y-51-18*i);
    draw(rate,225,y-51-18*i, i===1?13:12);
   });
   y-=115;
  }
  writeFileSync(join(out,'pdf-section-key-'+suffix+'.pdf'),await pdf.save());
  writeFileSync(join(out,'pdf-section-key-'+suffix+'.csv'),'section,local_code,rate_usd\n'+sections.flatMap(([section,rows])=>rows.map(row=>[section,...row].join(','))).join('\n')+'\n');
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
