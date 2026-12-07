'use strict';
const {fixture: streamInfo}=require('./flac-seektable-fixture.cjs');
function block(type,payload,last=false){
  const h=Buffer.alloc(4);
  h[0]=type|(last?0x80:0);
  h.writeUIntBE(payload.length,1,3);
  return Buffer.concat([h,payload]);
}
function comment(vendor='',tag=''){
  const little=value=>{const out=Buffer.alloc(4);out.writeUInt32LE(value);return out;};
  const v=Buffer.from(vendor),t=Buffer.from(tag);
  return Buffer.concat([little(v.length),v,little(t.length?1:0),...(t.length?[little(t.length),t]:[])]);
}
function fixture(duplicate){
  const stream=streamInfo(null);
  stream[4]=0;
  return Buffer.concat([stream,...(duplicate?[block(4,comment())]:[]),
    block(1,Buffer.alloc(9)),block(4,comment('kit-fiction','TITLE=Test tones'),true)]);
}
module.exports={fixture,block};
