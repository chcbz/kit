'use strict';
exports.dbf=()=>{
 const b=Buffer.alloc(76);
 b.set([3,126,12,6,1,0,0,0,65,0,10,0]);
 b[29]=0x57;
 b.write('PLACE',32,'ascii');
 b[43]=0x43;
 b[48]=9;
 b[64]=0x0d;
 b.fill(32,65,75);
 b.write('Café',66,'utf8');
 b[75]=0x1a;
 return b;
};
