'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{crc32}=require('node:zlib');
const root=path.resolve(__dirname,'../public');
const control=fs.readFileSync(path.join(root,'tools/apng-animation-control-frame-count-review/fictional-default-in-animation.png'));
const variant=Buffer.from(control);
assert.equal(control.toString('ascii',12,16),'IHDR');
assert.deepEqual([control.readUInt32BE(16),control.readUInt32BE(20)],[1,1]);
let at=8;
for(;at+12<=control.length;at+=12+control.readUInt32BE(at)){
 const name=control.toString('ascii',at+4,at+8);
 assert.notEqual(name,'IDAT','Expected default-image fcTL before IDAT');
 if(name==='fcTL')break;
}
assert.equal(control.readUInt32BE(at),26);
assert.equal(control.readUInt32BE(at+12),1);
assert.equal(crc32(control.subarray(at+4,at+34)),control.readUInt32BE(at+34));
variant.writeUInt32BE(2,at+12);
variant.writeUInt32BE(crc32(variant.subarray(at+4,at+34)),at+34);
assert.deepEqual(variant.subarray(0,at+12),control.subarray(0,at+12));
assert.deepEqual(variant.subarray(at+16,at+34),control.subarray(at+16,at+34));
assert.deepEqual(variant.subarray(at+38),control.subarray(at+38));
const target=path.join(root,'collections/media/fictional-apng-default-width-mismatch.png');
if(process.argv.includes('--check'))assert.deepEqual(fs.readFileSync(target),variant);
else fs.writeFileSync(target,variant,{flag:'wx'});
console.log('Default canvas 1×1; first fcTL width 1→2 at byte '+(at+12)+'; stored CRC recomputed; all other bytes identical.');
