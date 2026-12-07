'use strict';
function glb(json,bin=Buffer.alloc(0)){
 const payload=Buffer.from(json),padding=Buffer.alloc((4-payload.length%4)%4,0x20);
 const header=Buffer.alloc(20),tail=bin.length?Buffer.alloc(8):Buffer.alloc(0);
 header.write('glTF');header.writeUInt32LE(2,4);
 header.writeUInt32LE(20+payload.length+padding.length+tail.length+bin.length,8);
 header.writeUInt32LE(payload.length+padding.length,12);header.write('JSON',16);
 if(bin.length){tail.writeUInt32LE(bin.length);tail.write('BIN\0',4);}
 return Buffer.concat([header,payload,padding,tail,bin]);
}
module.exports={glb};
