'use strict';
function fixture(records,{kind=0x10000,version=0}={}){
 const encoded=records.map(([,,,text])=>Buffer.from(text,'utf16le').swap16());
 const storage=6+records.length*12+(version===1?2:0);
 const table=Buffer.alloc(storage+encoded.reduce((n,b)=>n+b.length,0));
 table.writeUInt16BE(version);table.writeUInt16BE(records.length,2);table.writeUInt16BE(storage,4);
 let cursor=0;
 records.forEach(([platform,encoding,id],i)=>{
  const pos=6+12*i;
  table.writeUInt16BE(platform,pos);table.writeUInt16BE(encoding,pos+2);
  table.writeUInt16BE(id,pos+6);table.writeUInt16BE(encoded[i].length,pos+8);
  table.writeUInt16BE(cursor,pos+10);encoded[i].copy(table,storage+cursor);cursor+=encoded[i].length;
 });
 const header=Buffer.alloc(28);
 header.writeUInt32BE(kind);header.writeUInt16BE(1,4);header.write('name',12,'ascii');
 header.writeUInt32BE(header.length,20);header.writeUInt32BE(table.length,24);
 return Buffer.concat([header,table]);
}
module.exports={fixture};
