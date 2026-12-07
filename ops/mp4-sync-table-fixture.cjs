'use strict';
const box=(type,...parts)=>{
  const data=Buffer.concat(parts),head=Buffer.alloc(8);
  head.writeUInt32BE(data.length+8);head.write(type,4,'ascii');
  return Buffer.concat([head,data]);
};
function fixture(points,{count=12,compact=false,audio=false,media=8,timing=null}={}){
  const size=Buffer.alloc(12);size.writeUInt32BE(compact?8:1,4);size.writeUInt32BE(count,8);
  const handler=type=>{const p=Buffer.alloc(12);p.write(type,8);return box('hdlr',p);};
  const pointRows=points===null?null:Buffer.alloc(8+points.length*4);
  if(pointRows){pointRows.writeUInt32BE(points.length,4);points.forEach((v,i)=>pointRows.writeUInt32BE(v,8+i*4));}
  const sizes=compact?box('stz2',size,Buffer.alloc(count)):box('stsz',size);
  const timingCounts=Array.isArray(timing)?timing:[timing];
  const timingRows=timing===null?null:Buffer.alloc(8+timingCounts.length*8);
  if(timingRows){
    timingRows.writeUInt32BE(timingCounts.length,4);
    timingCounts.forEach((n,i)=>{timingRows.writeUInt32BE(n,8+i*8);timingRows.writeUInt32BE(1,12+i*8);});
  }
  const stts=timingRows?[box('stts',timingRows)]:[];
  const video=box('trak',box('mdia',handler('vide'),box('minf',box('stbl',sizes,...(pointRows?[box('stss',pointRows)]:[]),...stts))));
  const mov=box('moov',...(audio?[box('trak',box('mdia',handler('soun')))]:[]),video);
  // Table-only practice files. The placeholder mdat is not encoded video.
  return Buffer.concat([box('ftyp',Buffer.from('isom\0\0\0\0isom','ascii')),box('mdat',Buffer.alloc(media)),mov]);
}
module.exports={box,fixture};
