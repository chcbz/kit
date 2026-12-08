'use strict';
// Pass a local pdfjs-dist package directory, with its optional @napi-rs/canvas.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const directory=path.resolve(process.argv[2]||'node_modules/pdfjs-dist');
const publicDir=path.resolve(__dirname,'../public/collections/print');
const createCanvas=require(require.resolve('@napi-rs/canvas',{paths:[directory]})).createCanvas;
(async()=>{
 const {getDocument,version}=await import(pathToFileURL(path.join(directory,'legacy/build/pdf.mjs')).href);
 async function inspect(file){
  const loading=getDocument({data:new Uint8Array(fs.readFileSync(path.join(publicDir,file))),useSystemFonts:true});
  try{
   const doc=await loading.promise;
   assert.equal(doc.numPages,1);
   const page=await doc.getPage(1),tree=await page.getStructTree();
   const table=tree.children[0].children[0];
   assert.equal(table.role,'Table');
   const rows=table.children.map(row=>{
    assert.equal(row.role,'TR');
    return row.children.map(cell=>[cell.role,cell.children[0].id]);
   });
   const text=(await page.getTextContent()).items.map(item=>item.str);
   const viewport=page.getViewport({scale:2}),canvas=createCanvas(viewport.width,viewport.height);
   const context=canvas.getContext('2d');
   await page.render({canvas,canvasContext:context,viewport}).promise;
   const pixels=Buffer.from(context.getImageData(0,0,viewport.width,viewport.height).data);
   return {rows,text,pixels};
  }finally{await loading.destroy();}
 }
 const a=await inspect('fictional-table-first-row-data.pdf'),b=await inspect('fictional-table-column-headers.pdf');
 assert.deepEqual(a.text,b.text);
 assert.deepEqual(a.text.map(x=>x.trim()).filter(Boolean),['Item','Units','Blue folder','3','Gray pouch','8']);
 assert.deepEqual(a.pixels,b.pixels);
 assert.equal(a.pixels.length,640*372*4);
 let darkPixels=0;
 for(let i=0;i<a.pixels.length;i+=4)if(a.pixels[i]<128&&a.pixels[i+3]===255)darkPixels++;
 assert.ok(darkPixels>1500,'Grid and text must actually be rendered.');
 assert.deepEqual(a.rows,[[0,1],[2,3],[4,5]].map(row=>row.map(id=>['TD','p3R_mc'+id])));
 assert.deepEqual(b.rows,[[0,1],[2,3],[4,5]].map(row=>row.map(id=>[id<2?'TH':'TD','p3R_mc'+id])));
 console.log('PDF.js '+version+': identical rendered pixels and extracted text; first row TD/TD versus TH/TH.');
})().catch(e=>{console.error(e);process.exitCode=1;});
