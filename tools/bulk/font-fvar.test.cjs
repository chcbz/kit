'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {KitPack}=vm.runInNewContext(fs.readFileSync(require.resolve('./free-font-delivery.js'),'utf8')+'\nglobalThis');
const tool=KitPack.find(t=>t.id==='variable-font-instance-coordinate-review');
function fixture(magic=0x00010000){
  const b=Buffer.alloc(84);
  b.writeUInt32BE(magic,0);b.writeUInt16BE(1,4);
  b.write('fvar',12);b.writeUInt32BE(28,20);b.writeUInt32BE(56,24);
  b.writeUInt32BE(0x00010000,28);b.writeUInt16BE(16,32);b.writeUInt16BE(2,34);
  b.writeUInt16BE(2,36);b.writeUInt16BE(20,38);
  b.write('GRAD',44);b.writeInt32BE(-65537,48);b.writeInt32BE(65536,56);
  b.write('wght',64);for(const [p,n] of [[68,100],[72,400],[76,900]])b.writeInt32BE(n*65536,p);
  return b;
}
test('local TTF and OTF load exact signed 16.16 limits, not requested values',async()=>{
  for(const magic of [0x00010000,0x4f54544f]){
    const axes=await tool.readSfntAxes(new Blob([fixture(magic)]));
    assert.equal(axes,'GRAD\t-1.0000152587890625\t0\t1\t\nwght\t100\t400\t900\t');
    assert.match(tool.run({axes}),/GRAD: not requested; use default 0/);
  }
});
test('local fvar rejects incompatible containers, missing fvar and bad tables',async()=>{
  const check=(mutate,re)=>{const b=fixture();mutate(b);return assert.rejects(tool.readSfntAxes(new Blob([b])),re);};
  await check(b=>b.write('wOF2',0),/single uncompressed/);
  await check(b=>b.write('head',12),/No fvar/);
  await check(b=>b.writeUInt32BE(55,24),/incomplete/);
  await check(b=>b.writeUInt32BE(3000,20),/Invalid fvar/);
  await check(b=>b.write('GRAD',64),/repeated axis/);
  await check(b=>b.writeInt32BE(65537,52),/out of order/);
});
