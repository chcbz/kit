'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{test}=require('node:test');
const PDFLib=require('../vendor/pdf-lib-1.17.1/pdf-lib.min.js'),{PDFDocument,PDFName,PDFNumber}=PDFLib;
const {reproduction:{cases}}=require('../../outreach/pikepdf-trim-origin-show-and-tell-768-20261205.json');
const source=fs.readFileSync(require.resolve('./pdf-trim-origin-worker.js'),'utf8');
const toolSource=fs.readFileSync(require.resolve('./free-pdf-trim-origin-handoff.js'),'utf8');
const kit={};vm.runInNewContext(toolSource,kit);
async function read(data){
 const messages=[],self={postMessage:value=>messages.push(value)};
 vm.runInNewContext(source,{PDFLib,ArrayBuffer,self});
 assert.equal(messages[0].ready,true);
 const bytes=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
 await self.onmessage({data:{id:99,bytes}});
 assert.equal(messages[1].id,99);return messages[1];
}
test('blank three-page PDF is exactly the existing synthetic inventory and excluded from analytics',async()=>{
 const bytes=fs.readFileSync(require('node:path').join(__dirname,'../../public/collections/print/fictional-trim-origin-three-pages.pdf'));
 const [tool]=kit.KitPack,{text}=await read(bytes);
 assert.equal(cases.length,3);
 assert.equal(text,tool.fixture);
 assert.equal(tool.isFictionalRun({inventory:text}),true);
 assert.match(tool.run({inventory:text,baseline:'1'}),/Page 3: equal trim size.*-2, 0 pt/);
});
test('published pdf-lib fixture keeps fallback geometry distinct from a direct declaration',async()=>{
 const bytes=fs.readFileSync(require('node:path').join(__dirname,'../../public/collections/print/fictional-explicit-trim-vs-crop-fallback.pdf'));
 const doc=await PDFDocument.load(bytes,{updateMetadata:false}), [author,fallback]=doc.getPages();
 assert.deepEqual(author.getTrimBox(),fallback.getTrimBox());
 assert.equal(author.node.has(PDFName.of('TrimBox')),true);
 assert.equal(fallback.node.has(PDFName.of('TrimBox')),false);
 const [tool]=kit.KitPack,{text}=await read(bytes);
 assert.equal(text,tool.trimDeclarationExample);
 assert.equal(tool.isFictionalRun({inventory:'\uFEFF'+text.replace(/\n/g,'\r\n')+'\r\n'}),true);
 assert.equal(tool.reviewCsv({inventory:text,baseline:'1'}),'physical_page,issue,shift_x_pt,shift_y_pt\r\n2,unavailable_box,,\r\n');
});
test('inherits the MediaBox, never substitutes CropBox, and rejects unsupported scale and excess precision',async()=>{
 const doc=await PDFDocument.create({updateMetadata:false}),p=doc.addPage([630,810]),q=doc.addPage([630,810]),
   r=doc.addPage([630,810]),s=doc.addPage([630,810]),n=PDFName.of;
 const parent=p.node.Parent();
 parent.set(n('MediaBox'),doc.context.obj([0,0,630,810]));
 parent.set(n('Rotate'),PDFNumber.of(-90));p.node.delete(n('MediaBox'));
 p.setTrimBox(18,18,594,774);
 q.setCropBox(18,18,594,774);
 r.setTrimBox(18,18,594,774);r.node.set(n('UserUnit'),PDFNumber.of(2));
 s.node.set(n('TrimBox'),doc.context.obj([18.0000001,18,612,792]));
 const {text}=await read(await doc.save());
 assert.deepEqual(text.split('\n').slice(1),[
  '1\t270\t1\t0 0 630 810\t18 18 612 792',
  '2\t270\t1\t0 0 630 810\t-',
  '3\t270\t?\t0 0 630 810\t18 18 612 792',
  '4\t270\t1\t0 0 630 810\t?'
 ]);
 assert.match(kit.KitPack[0].reviewCsv({inventory:text,baseline:'1'}),/2,unavailable_box,,\r\n3,unknown_user_unit,,\r\n4,invalid_box/);
});
test('rejects non-PDF files and PDFs outside the inventory workflow',async()=>{
 assert.equal((await read(Buffer.from('not a PDF'))).error,'not_pdf');
 const doc=await PDFDocument.create();doc.addPage();
 assert.equal((await read(await doc.save())).error,'page_limit');
});
