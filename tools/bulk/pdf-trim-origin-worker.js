/* Extract raw page-box readings only; never render or inspect artwork. */
'use strict';
(() => {
 const {PDFDocument,PDFName,PDFNumber,PDFArray}=globalThis.PDFLib;
 const limit=12*1024*1024,name=PDFName.of;
 const number=obj=>obj instanceof PDFNumber?obj.asNumber():NaN;
 const point=n=>{
  if(!Number.isFinite(n)||Math.abs(n)>99999999||Number(n.toFixed(6))!==n)return '?';
  return n===0?'0':n.toFixed(6).replace(/\.?0+$/,'');
 };
 function box(obj,context){
  if(obj===undefined)return '-';
  if(!(obj instanceof PDFArray)||obj.size()!==4)return '?';
  const cells=[0,1,2,3].map(i=>point(number(context.lookup(obj.get(i)))));
  return cells.includes('?')?'?':cells.join(' ');
 }
 async function inventory(bytes){
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<8||bytes.byteLength>limit)throw Error('file_size');
  if(new Uint8Array(bytes,0,5).join(',')!=='37,80,68,70,45')throw Error('not_pdf');
  const doc=await PDFDocument.load(bytes,{ignoreEncryption:false,throwOnInvalidObject:true,updateMetadata:false});
  const count=doc.getPageCount();
  if(count<2||count>150)throw Error('page_limit');
  return ['page\trotation\tuser_unit\tmedia_box\ttrim_box',...doc.getPages().map(({node},i)=>{
   const ctx=node.context;
   const safe=fn=>{try{return fn();}catch{return '?';}};
   const rotation=safe(()=>{
    const raw=node.getInheritableAttribute(name('Rotate'));
    const angle=raw===undefined?0:number(ctx.lookup(raw));
    return Number.isSafeInteger(angle)&&angle%90===0?(angle%360+360)%360:'?';
   });
   const unit=safe(()=>{
    const raw=node.get(name('UserUnit'),true);
    return raw===undefined||number(ctx.lookup(raw))===1?'1':'?';
   });
   const media=safe(()=>box(ctx.lookup(node.getInheritableAttribute(name('MediaBox'))),ctx));
   const trim=safe(()=>box(ctx.lookup(node.get(name('TrimBox'),true)),ctx));
   return [i+1,rotation,unit,media,trim].join('\t');
  })].join('\n');
 }
 const errors=new Set(['file_size','not_pdf','page_limit']);
 self.onmessage=async ({data})=>{
  try{self.postMessage({id:data.id,text:await inventory(data.bytes)});}
  catch(e){self.postMessage({id:data.id,error:errors.has(e?.message)?e.message:'unreadable_pdf'});}
 };
 self.postMessage({ready:true});
})();
