'use strict';
(()=>{
 const unsupported='Choose an uncompressed single-face TTF or OTF (not TTC, OTC, WOFF or WOFF2).';
 const invalid='Invalid or unsupported OpenType name table.';
 const utf16=new TextDecoder('utf-16be',{fatal:true,ignoreBOM:true});
 async function read(file,cancelled=()=>false){
  async function span(at,len){
   if(cancelled()||at<0||len<0||at+len>file.size)throw Error(invalid);
   const view=new DataView(await file.slice(at,at+len).arrayBuffer());
   if(cancelled()||view.byteLength!==len)throw Error(invalid);
   return view;
  }
  if(!Number.isSafeInteger(file.size)||file.size<12)throw Error(unsupported);
  const header=await span(0,12),kind=header.getUint32(0),count=header.getUint16(4);
  if(kind!==0x10000&&kind!==0x4f54544f)throw Error(unsupported);
  if(!count||count>512)throw Error(invalid);
  const dir=await span(12,count*16);
  let table;
  for(let at=0;at<dir.byteLength;at+=16){
   if(dir.getUint32(at)!==0x6e616d65)continue;
   if(table)throw Error(invalid);
   table=[dir.getUint32(at+8),dir.getUint32(at+12)];
  }
  if(!table)throw Error(invalid);
  const [start,length]=table;
  if(start<12+dir.byteLength||length<6||length>262144)throw Error(invalid);
  const names=await span(start,length),version=names.getUint16(0),records=names.getUint16(2),storage=names.getUint16(4),end=6+records*12;
  if(version>1||end>storage||storage>length)throw Error(invalid);
  if(version===1){
   if(end+2>storage||end+2+names.getUint16(end)*4>storage)throw Error(invalid);
  }
  const result=new Set();
  for(let at=6;at<end;at+=12){
   const platform=names.getUint16(at),encoding=names.getUint16(at+2),id=names.getUint16(at+6);
   if(![1,16].includes(id)||!(platform===0||platform===3&&[1,10].includes(encoding)))continue;
   const len=names.getUint16(at+8),offset=storage+names.getUint16(at+10);
   if(!len||len>1024||len%2||offset+len>length)throw Error(invalid);
   let value;
   try{value=utf16.decode(new Uint8Array(names.buffer,offset,len)).trim();}catch{throw Error(invalid);}
   if(!value||/[\x00-\x1f\x7f\u2028\u2029]/u.test(value)||value==='-')throw Error(invalid);
   result.add(value);
   if(result.size>128)throw Error(invalid);
  }
  if(!result.size)throw Error('No supported Unicode family records (name IDs 1 or 16). Use a reviewed text list instead.');
  return [...result];
 }
 globalThis.KitSfntFamilies={read};
 if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.KitSfntFamilies;
})();
