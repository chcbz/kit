'use strict';
const {deflateRawSync}=require('node:zlib');
const container=path=>'<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="'+path+'" media-type="application/oebps-package+xml"/></rootfiles></container>';
module.exports=function(opf,{stored=false,path='EPUB/package.opf',listed=path,duplicate=false,shortSize=false,wrongCRC=false,mimeSecond=false,members=[]}={}){
  const member=[['mimetype','application/epub+zip',0],['META-INF/container.xml',container(listed),stored?0:8],[path,opf,stored?0:8],...members];
  if(duplicate)member.push(member[2]);
  if(mimeSecond)[member[0],member[1]]=[member[1],member[0]];
  return zipMembers(member,{path,shortSize,wrongCRC});
};
function zipMembers(member,{path,shortSize=false,wrongCRC=false,dosDate=0}={}){
  const body=[],directory=[];
  let offset=0,length=0;
  for(const [name,src,method,flags=0x800] of member){
    const key=Buffer.from(name),raw=Buffer.from(src),data=method?deflateRawSync(raw):raw;
    let crc=-1;
    for(const byte of raw){crc^=byte;for(let b=0;b<8;b++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    crc=((crc^-1)>>>0)^(name===path&&wrongCRC?1:0);crc>>>=0;
    const size=name===path&&shortSize?raw.length-1:raw.length;
    const h=Buffer.alloc(30),d=Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50);d.writeUInt32LE(0x02014b50);
    h.writeUInt16LE(20,4);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);
    h.writeUInt16LE(flags,6);d.writeUInt16LE(flags,8);
    h.writeUInt16LE(method,8);d.writeUInt16LE(method,10);
    h.writeUInt16LE(dosDate,12);d.writeUInt16LE(dosDate,14);
    h.writeUInt32LE(crc,14);d.writeUInt32LE(crc,16);
    h.writeUInt32LE(data.length,18);d.writeUInt32LE(data.length,20);
    h.writeUInt32LE(size,22);d.writeUInt32LE(size,24);
    h.writeUInt16LE(key.length,26);d.writeUInt16LE(key.length,28);
    d.writeUInt32LE(offset,42);body.push(h,key,data);directory.push(d,key);
    offset+=h.length+key.length+data.length;length+=d.length+key.length;
  }
  const end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(member.length,8);end.writeUInt16LE(member.length,10);
  end.writeUInt32LE(length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...body,...directory,end]);
}
module.exports.zipMembers=zipMembers;
