'use strict';
const {PDFDocument}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const fs=require('node:fs/promises'),path=require('node:path');
(async()=>{
  // Synthetic two-page reproduction from pdf-lib's official Show and tell #1804.
  const doc=await PDFDocument.create({updateMetadata:false});
  doc.addPage([630,810]).setTrimBox(18,18,594,774);
  doc.addPage([630,810]).setCropBox(18,18,594,774);
  await fs.writeFile(path.join(__dirname,'../public/collections/print/fictional-explicit-trim-vs-crop-fallback.pdf'),await doc.save());
})().catch(e=>{console.error(e.message);process.exitCode=1;});
