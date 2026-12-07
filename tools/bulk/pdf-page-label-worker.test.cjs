'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
const PDFLib=require('../vendor/pdf-lib-1.17.1/pdf-lib.min.js'),{PDFDocument,PDFName:n,PDFString,PDFHexString}=PDFLib;
const source=fs.readFileSync(require.resolve('./pdf-page-label-worker.js'),'utf8');
require('./free-pdf-package-handoff.js');
const tool=globalThis.KitPack.find(x=>x.id==='pdf-page-label-catalog-readback');
async function read(doc){
 const bytes=await doc.save({useObjectStreams:true}),messages=[];
 const self={postMessage:x=>messages.push(x)};
 vm.runInNewContext(source,{PDFLib,ArrayBuffer,self});
 await self.onmessage({data:{id:1,bytes:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)}});
 return messages.at(-1);
}
async function document(pages){
 const doc=await PDFDocument.create({updateMetadata:false});
 for(let i=0;i<pages;i++)doc.addPage();
 return doc;
}
test('custom labels and absence are distinct; preserves corresponding physical position',async()=>{
 const doc=await document(2),p=doc.context;
 const a=await read(doc);
 assert.match(tool.run({inventory:a.text}),/No PageLabels declared/);
 assert.equal(tool.fileExport({inventory:a.text}),'physical_page\tlabel\n1\t1\n2\t2\n');
 doc.catalog.set(n.of('PageLabels'),p.obj({Nums:[0,{S:'r'},1,{S:'D',P:PDFString.of('A-'),St:10}]}));
 const b=await read(doc);
 assert.equal(tool.run({inventory:b.text}),tool.expected);
 assert.equal(tool.fileExport({inventory:b.text}),'physical_page\tlabel\n1\ti\n2\tA-10\n');
});
test('sorted nested leaves, UTF-16 prefix, repeated alphabet letters and explicit blank',async()=>{
 const doc=await document(5),p=doc.context;
 const a=p.register(p.obj({Nums:[0,{S:'A',St:26},3,{P:PDFHexString.fromText('卷')},4,{}]}));
 doc.catalog.set(n.of('PageLabels'),p.obj({Kids:[a]}));
 const result=await read(doc);
 assert.deepEqual(JSON.parse(result.text).labels,['Z','AA','BB','卷','']);
 assert.match(tool.run({inventory:result.text}),/5: \(explicitly blank\)/);
 assert.match(tool.fileExport({inventory:result.text}),/5\t\n$/);
});
test('cycles, first key missing, label control characters and unknown styles fail closed',async()=>{
 const doc=await document(3),p=doc.context,root=p.obj({});
 root.set(n.of('Kids'),p.obj([p.register(root)]));doc.catalog.set(n.of('PageLabels'),root);
 assert.match((await read(doc)).error,/unsupported/);
 for(const nums of [[1,{S:'D'}],[0,{S:'X'}],[0,{P:PDFString.of('a\tb')}],[0,{S:'D'},0,{S:'D'}]]){
  doc.catalog.set(n.of('PageLabels'),p.obj({Nums:nums}));assert.match((await read(doc)).error,/unsupported/);
 }
});
