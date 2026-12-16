'use strict';
module.exports=function(density,allTags=false){
  const pixels=Buffer.from([0,51,102,153,204,255]);
  const orientations=density?[1,1,1,1]:allTags?[1,2,3,4,5,6,7,8]:[1,6,7],entries=11,dir=2+(density?14:entries)*12+4,first=8;
  const rats=first+orientations.length*dir,strip=rats+(density?48:0);
  const file=Buffer.alloc(strip+orientations.length*pixels.length);
  file.write('II');file.writeUInt16LE(42,2);file.writeUInt32LE(first,4);
  orientations.forEach((orientation,page)=>{
    const at=first+page*dir,where=strip+page*pixels.length;
    const tags=[[256,3,3],[257,3,2],[258,3,8],[259,3,1],[262,3,1],[273,4,where],
      [274,3,orientation],[277,3,1],[278,3,2],[279,4,pixels.length],[284,3,1]];
    if(density&&page<3){
      const r=rats+16*page,[x,y,unit]=[[300,300,2],[120,100,3],[1,1,1]][page];
      file.writeUInt32LE(x,r);file.writeUInt32LE(1,r+4);
      file.writeUInt32LE(y,r+8);file.writeUInt32LE(1,r+12);
      tags.push([282,5,r],[283,5,r+8],[296,3,unit]);tags.sort((a,b)=>a[0]-b[0]);
    }
    file.writeUInt16LE(tags.length,at);
    tags.forEach(([tag,type,value],i)=>{
      const p=at+2+i*12;
      file.writeUInt16LE(tag,p);file.writeUInt16LE(type,p+2);file.writeUInt32LE(1,p+4);
      if(type===3)file.writeUInt16LE(value,p+8);
      else file.writeUInt32LE(value,p+8);
    });
    file.writeUInt32LE(page===orientations.length-1?0:at+dir,at+2+tags.length*12);
    pixels.copy(file,where);
  });
  return file;
};
