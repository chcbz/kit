'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const {PDFDocument, PDFName, decodePDFRawStream}=require('../tools/vendor/pdf-lib-1.17.1/pdf-lib.min.js');
const out=path.resolve(__dirname,'../public/collections/print');
const designs=[
  ['fictional-bleed-art-to-edge.pdf','0 0 192 132 re f'],
  ['fictional-bleed-art-stops-at-trim.pdf','6 6 180 120 re f'],
];
const cut='q /CutContour CS 1 SCN 0.25 w 6 6 180 120 re S Q';
(async()=>{
  for(const [filename, art] of designs){
    const pdf=await PDFDocument.create({updateMetadata:false});
    const page=pdf.addPage([192,132]);
    page.setTrimBox(6,6,180,120);
    page.setBleedBox(0,0,192,132);
    const ctx=pdf.context;
    const tint=ctx.register(ctx.obj({FunctionType:2, Domain:[0,1], C0:[0,0,0,0], C1:[0,1,0,0], N:1}));
    const colors=ctx.obj({CutContour:[PDFName.of('Separation'),PDFName.of('CUT_CONTOUR'),PDFName.of('DeviceCMYK'),tint]});
    page.node.set(PDFName.of('Resources'),ctx.obj({ColorSpace:colors}));
    const operations=`q 0.45 0 0.12 0 k ${art} Q\n${cut}\n`;
    page.node.set(PDFName.of('Contents'),ctx.register(ctx.flateStream(operations)));
    const bytes=await pdf.save();
    const [parsed]=(await PDFDocument.load(bytes,{updateMetadata:false})).getPages();
    assert.deepEqual(parsed.getBleedBox(),{x:0,y:0,width:192,height:132});
    assert.deepEqual(parsed.getTrimBox(),{x:6,y:6,width:180,height:120});
    assert.equal(Buffer.from(decodePDFRawStream(parsed.node.Contents()).decode()).toString(),operations);
    if(process.argv.includes('--check'))assert.deepEqual(fs.readFileSync(path.join(out,filename)),Buffer.from(bytes));
    else fs.writeFileSync(path.join(out,filename),bytes);
  }
  console.log('Identical page boxes and spot cut strokes; process fill differs; two fixtures verified.');
})().catch(e=>{console.error(e);process.exitCode=1;});
