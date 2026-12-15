const test=require('node:test'),assert=require('node:assert/strict');
const read=require('./webp-vp8x-local.js');
function header(wm=5,hm=3){
  const b=Buffer.alloc(30);
  b.write('RIFF');b.writeUInt32LE(22,4);b.write('WEBPVP8X',8);b.writeUInt32LE(10,16);
  b[20]=18;b.writeUIntLE(wm,24,3);b.writeUIntLE(hm,27,3);
  return b;
}
test('only 30 bytes; decode little endian fields at and beyond the limit',async()=>{
  for(const [w,h,area] of [[65534,65536,4294967295],[65534,65537,4295032830],[16777215,16777215,281474976710656]]){
    const result=await read({size:30,slice:(i,j)=>{assert.deepEqual([i,j],[0,30]);return new Blob([header(w,h)]);}});
    assert.deepEqual(result,{wm:w,hm:h,flags:['alpha','animation'],warning:''});
    assert.equal((result.wm+1)*(result.hm+1),area);
  }
});
test('ignore reserved bits; report only flags, not inferred chunks',async()=>{
  const b=header();b.fill(255,20,24);
  assert.deepEqual((await read(new Blob([b]))).flags,['ICC profile','alpha','Exif','XMP','animation']);
  b[20]=193;assert.deepEqual((await read(new Blob([b]))).flags,[]);
});
test('reject non-WebP, simple streams, truncated first chunk and incorrect length',async()=>{
  for(const tag of ['VP8 ','VP8L','ANMF']){
    const b=header();b.write(tag,12);await assert.rejects(read(new Blob([b])),/VP8X/);
  }
  for(const [pos,n] of [[0,0],[8,0],[4,20],[4,23],[16,12]]){
    const b=header();b.writeUInt32LE(n,pos);await assert.rejects(read(new Blob([b])));
  }
  for(let i=0;i<30;i++)await assert.rejects(read(new Blob([header().subarray(0,i)])));
});
test('length warnings do not hide intact canvas fields',async()=>{
  const b=header();
  assert.match((await read(new Blob([b,b]))).warning,/Trailing/);
  b.writeUInt32LE(100,4);
  assert.match((await read(new Blob([b]))).warning,/shorter/);
});
