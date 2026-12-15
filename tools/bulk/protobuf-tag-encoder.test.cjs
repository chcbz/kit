const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const encode=require('./protobuf-tag-encoder.js');
const decoder=vm.runInNewContext(fs.readFileSync(__dirname+'/free-proto-grpc-handoff.js','utf8')+';globalThis.KitPack',{TextDecoder,TextEncoder}).find(t=>t.id==='protobuf-wire-field-key-readback');
test('Known tags, including unsigned five-byte key',()=>{
 for(const [field,wire,hex] of [[1,0,'08'],[15,5,'7D'],[16,0,'80 01'],[21,2,'AA 01'],[21,0,'A8 01'],[536870911,5,'FD FF FF FF 0F']])
   assert.equal(encode(field,wire).hex,hex);
});
test('Round-trip all wire types across key sizes and reserved boundaries',()=>{
 for(const field of [1,15,16,2047,2048,18999,19000,19999,20000,262143,262144,33554431,33554432,536870911])
  for(let w=0;w<6;w++){
    const {hex,reserved}=encode(field,w);
    assert.equal(reserved,field===19000||field===19999);
    assert.ok(decoder.run({data:hex}).startsWith('Field number: '+field+'. Wire type: '+w+' ('));
  }
});
test('Reject invalid tag components',()=>{
 for(const field of ['','0','01','-1','1e3','1.5','536870912'])assert.throws(()=>encode(field,0),/decimal/);
 for(const type of ['','6','7','2.0'])assert.throws(()=>encode(1,type),/wire type/);
});
