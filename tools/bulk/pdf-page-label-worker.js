/* Read the catalog number tree and physical page count; never render the PDF. */
;(()=>{
 'use strict';
 const {PDFDocument,PDFName,PDFNumber,PDFDict,PDFArray,PDFString,PDFHexString}=globalThis.PDFLib,n=PDFName.of;
 const fail=()=>{throw Error('Invalid or unsupported PDF page-label number tree.');};
 function integer(x,low,high){
  const y=x instanceof PDFNumber?x.asNumber():NaN;
  if(!Number.isSafeInteger(y)||y<low||y>high)fail();return y;
 }
 function rom(x){
  if(x>3999)fail();
  let s='';
  for(const [value,c] of [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])
   while(x>=value){x-=value;s+=c;}
  return s;
 }
 function render(style,x){
  if(style==='D')return String(x);
  if(style==='r'||style==='R'){const s=rom(x);return style==='r'?s.toLowerCase():s;}
  if(style==='a'||style==='A'){
   if(x>26*120)fail();
   return String.fromCharCode((style==='a'?97:65)+(x-1)%26).repeat(Math.ceil(x/26));
  }
  return '';
 }
 async function inspect(bytes){
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<8||bytes.byteLength>12*1024*1024)throw Error('Choose a PDF up to 12 MiB.');
  if(new Uint8Array(bytes,0,5).join(',')!=='37,80,68,70,45')throw Error('This file has no PDF header.');
  const doc=await PDFDocument.load(bytes,{ignoreEncryption:false,throwOnInvalidObject:true,updateMetadata:false});
  const count=doc.getPageCount();
  if(!Number.isSafeInteger(count)||count<1||count>2000)throw Error('Use a PDF with 1 to 2,000 physical pages.');
  const rootRaw=doc.catalog.get(n('PageLabels'));
  if(rootRaw===undefined)return JSON.stringify({declared:false,labels:Array.from({length:count},(_,i)=>String(i+1))});
  const resolve=x=>doc.context.lookup(x),root=resolve(rootRaw),seen=new Set(),ranges=[];
  function walk(node,depth){
   if(!(node instanceof PDFDict)||seen.has(node)||seen.size>=4096||depth>24)fail();
   seen.add(node);
   const nums=node.get(n('Nums')),kids=node.get(n('Kids'));
   if((nums===undefined)===(kids===undefined))fail();
   const a=resolve(nums??kids);
   if(!(a instanceof PDFArray)||!a.size()||a.size()>4000)fail();
   if(kids!==undefined){
    for(let i=0;i<a.size();i++)walk(resolve(a.get(i)),depth+1);
    return;
   }
   if(a.size()%2)fail();
   for(let i=0;i<a.size();i+=2){
    const key=integer(resolve(a.get(i)),0,count-1),value=resolve(a.get(i+1));
    if(key<=(ranges.at(-1)?.key??-1)||!(value instanceof PDFDict))fail();
    const prop=name=>value.get(n(name));
    const raw=prop('S'),prefixRaw=prop('P'),start=prop('St'),s=raw===undefined?undefined:resolve(raw),prefix=prefixRaw===undefined?undefined:resolve(prefixRaw);
    const style=s instanceof PDFName?s.decodeText():undefined;
    if(raw!==undefined&&!['D','r','R','a','A'].includes(style))fail();
    if(prefixRaw!==undefined&&!(prefix instanceof PDFString)&&!(prefix instanceof PDFHexString))fail();
    const p=prefix?.decodeText()??'';
    if(p.length>120||/[\u0000-\u001f\u007f]/.test(p))fail();
    ranges.push({key,p,style,start:start===undefined?1:integer(resolve(start),1,2147483647)});
   }
  }
  walk(root,0);
  if(ranges[0]?.key!==0)fail();
  let idx=0;
  const labels=Array.from({length:count},(_,i)=>{
   if(ranges[idx+1]?.key===i)idx++;
   const {key,p,style,start}=ranges[idx],label=p+render(style,start+i-key);
   if(label.length>120)fail();
   return label;
  });
  return JSON.stringify({declared:true,labels});
 }
 const safe=new Set(['Invalid or unsupported PDF page-label number tree.','Choose a PDF up to 12 MiB.',
  'This file has no PDF header.','Use a PDF with 1 to 2,000 physical pages.']);
 self.onmessage=async e=>{
  const {id,bytes}=e.data;
  try{self.postMessage({id,text:await inspect(bytes)});}
  catch(error){self.postMessage({id,error:safe.has(error?.message)?error.message:'Could not read this PDF. It may be malformed, encrypted or unsupported.'});}
 };
 self.postMessage({ready:true});
})();
