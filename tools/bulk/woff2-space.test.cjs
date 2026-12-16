'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const {KitPack}=runInNewContext(readFileSync(require.resolve('./free-font-delivery.js'),'utf8')+'\nglobalThis',{TextEncoder,TextDecoder,URL});
const tool=KitPack.find(t=>t.id==='woff2-header-length-readback');
const run=extra=>tool.run({length:'148',observed:'148',compressed:'97',tables:'2',...extra});

test('WOFF2: matching lengths still need two bytes per table as a lower bound',()=>{
  assert.match(run(),/length: 0 bytes[\s\S]*3 bytes[\s\S]*2 table\(s\): 4 bytes[\s\S]*directory cannot fit/);
  assert.match(run({compressed:'96'}),/minimum fits.*not checked/);
  assert.match(run({compressed:'101'}),/alone cannot fit/);
  for(const compressed of ['99','100'])
    assert.match(run({compressed,tables:''}),/directory cannot fit/);
  assert.match(run({compressed:'98',tables:undefined}),/minimum fits/);
  assert.match(run({tables:'65535'}),/131070 bytes/);
  for(const tables of ['0','65536','2.5'])
    assert.throws(()=>run({tables}),/numTables/);
  assert.match(run({length:'147',compressed:'96'}),/declared length is too small/);
  assert.doesNotMatch(run({length:'150'}),/declared length is too small/);
  assert.equal(tool.run(Object.fromEntries(tool.fields.map(([id,,sample])=>[id,sample]))),tool.expected);
});

test('WOFF2: read table count from byte 12, not the reconstructed size or reserved field',async()=>{
  const read=require('./woff2-local.js');
  const b=Buffer.alloc(148);
  b.write('wOF2'); b.writeUInt32BE(148,8); b.writeUInt16BE(2,12);
  b.writeUInt32BE(500,16); b.writeUInt32BE(97,20);
  const inputs=await read(new Blob([b]));
  assert.deepEqual(inputs,[148,148,97,2]);
  assert.match(tool.run(Object.fromEntries(tool.fields.map(([id],i)=>[id,String(inputs[i])]))),/directory cannot fit/);
});
