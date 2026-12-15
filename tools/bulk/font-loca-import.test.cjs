const test=require('node:test'),assert=require('node:assert/strict');
const read=require('./font-loca-import.js');
function font(format=0,entries=[0,2,2,5]){
  const b=Buffer.alloc(168),width=format?4:2;
  b.writeUInt32BE(65536);b.writeUInt16BE(4,4);
  for(const [index,[tag,start,size]] of [['head',76,54],['maxp',132,6],['loca',140,width*entries.length],['glyf',156,12]].entries()){
    const i=12+16*index;
    b.write(tag,i);b.writeUInt32BE(start,i+8);b.writeUInt32BE(size,i+12);
  }
  b.writeInt16BE(format,126);b.writeUInt16BE(3,136);
  entries.forEach((n,i)=>b.writeUIntBE(n,140+i*width,width));
  return b;
}
const lookup=(b,id='2')=>read(new Blob([b]),id);
test('short last glyph: raw pair preserved, file position scaled once',async()=>{
  assert.deepEqual(await lookup(font()),{format:0,lo:2,hi:5,size:12,start:160,end:166});
});
test('long last glyph and empty glyph',async()=>{
  assert.deepEqual(await lookup(font(1)),{format:1,lo:2,hi:5,size:12,start:158,end:161});
  const empty=await lookup(font(),'1');assert.equal(empty.start,empty.end);
});
test('bad ID or absent sentinel',async()=>{
  for(const id of ['','3','-1','1.2','0x1','1e1'])await assert.rejects(lookup(font(),id),/glyph ID/i);
  await assert.rejects(lookup(font(0,[0,2,2]),'0'),/loca/);
});
test('reject reversed and out-of-table positions, even if unsigned high bit set',async()=>{
  for(const b of [font(0,[0,2,5,4]),font(0,[0,2,2,7]),font(1,[0,2,2,0xffffffff])])
    await assert.rejects(lookup(b),/loca/);
});
test('reject unsupported containers, format, duplicate, overlap and truncation',async()=>{
  for(const tag of ['ttcf','OTTO','wOFF','wOF2']){
    const b=font();b.write(tag);await assert.rejects(lookup(b),/TrueType/);
  }
  const b=font();b.write('head',28);await assert.rejects(lookup(b),/Duplicate/);
  const c=font();c.writeUInt32BE(144,68);await assert.rejects(lookup(c),/Overlapping/);
  await assert.rejects(lookup(font(-1)),/indexToLocFormat/);
  await assert.rejects(lookup(font().subarray(0,166)),/bounds/);
});
test('bounded reads do not access outlines',async()=>{
  const b=new Blob([font()]),ranges=[];
  await read({size:b.size,slice:(a,z)=>{ranges.push([a,z]);return b.slice(a,z);}},'2');
  assert.deepEqual(ranges,[[0,12],[12,76],[126,128],[136,138],[144,148]]);
});
function withMetrics(count=2,size=10){
  const b=Buffer.alloc(246);
  font().copy(b,0,0,76);font().copy(b,32+76,76);b.writeUInt16BE(6,4);
  for(let i=20;i<76;i+=16)b.writeUInt32BE(b.readUInt32BE(i)+32,i);
  b.write('hhea',76);b.writeUInt32BE(200,84);b.writeUInt32BE(36,88);
  b.write('hmtx',92);b.writeUInt32BE(236,100);b.writeUInt32BE(size,104);
  b.writeUInt16BE(count,234);
  b.writeUInt16BE(500,236);b.writeInt16BE(-3,238);
  b.writeUInt16BE(651,240);b.writeInt16BE(0,242);b.writeInt16BE(-18,244);
  return b;
}
test('an empty outline can have a nonzero advance',async()=>{
  const r=await lookup(withMetrics(),'1');
  assert.equal(r.start,r.end);
  assert.deepEqual(r.metric,{advance:651,bearing:0,advanceGlyph:1});
});
test('the final short bearing reuses a preceding advance, not its bearing',async()=>{
  const b=new Blob([withMetrics()]),ranges=[];
  const r=await read({size:b.size,slice:(a,z)=>{ranges.push([a,z]);return b.slice(a,z);}},'2');
  assert.deepEqual(r.metric,{advance:651,bearing:-18,advanceGlyph:1});
  assert.deepEqual(ranges.slice(-3),[[234,236],[240,242],[244,246]]);
  assert.deepEqual((await lookup(withMetrics(),'0')).metric,{advance:500,bearing:-3,advanceGlyph:0});
});
test('missing, impossible or short optional metrics never fabricate a zero advance',async()=>{
  for(const b of [font(),withMetrics(0),withMetrics(4),withMetrics(2,9)]){
    const r=await lookup(b);assert.equal(r.metric,undefined);assert.equal(r.end-r.start,6);
  }
  const zero=withMetrics();zero.writeUInt16BE(0,240);
  assert.equal((await lookup(zero)).metric.advance,0);
});
