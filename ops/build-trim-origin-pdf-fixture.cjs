'use strict';
const {PDFDocument}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const fs=require('node:fs'),path=require('node:path');
const data=require('../outreach/pikepdf-trim-origin-show-and-tell-768-20261205.json');
(async()=>{
 const doc=await PDFDocument.create({updateMetadata:false});
 for(const {media_box:m,trim_box:t} of data.reproduction.cases){
  const p=doc.addPage([630,810]);
  p.setMediaBox(m[0],m[1],m[2]-m[0],m[3]-m[1]);
  p.setTrimBox(t[0],t[1],t[2]-t[0],t[3]-t[1]);
 }
 fs.writeFileSync(path.join(__dirname,'../public/collections/print/fictional-trim-origin-three-pages.pdf'),await doc.save());
})().catch(e=>{console.error(e.message);process.exitCode=1;});
