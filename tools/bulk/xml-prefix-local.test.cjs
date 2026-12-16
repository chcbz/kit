'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const prefix=require('./xml-prefix-local.js');
const plain='<?xml version="1.0" encoding="ISO-8859-1"?><r>PRIVATE</r>';
const read=data=>prefix(new Blob([data]));
test('Read only the prefix and declaration, not the body',async()=>{
  const data=new Blob(['\ufeff',plain,'x'.repeat(5000)]);
  const result=await prefix({size:data.size,slice(a,b){assert.deepEqual([a,b],[0,1024]);return data.slice(a,b);}});
  assert.equal(result.hex,'ef bb bf 3c');
  assert.equal(result.declared,'ISO-8859-1');
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
  assert.equal((await read(plain)).hex,'3c 3f 78 6d');
  assert.equal((await read('<?xml-stylesheet encoding="BAD"?>')).declared,'');
  assert.equal((await read('<?xml version="1.0"?><r encoding="BAD"/>')).declared,'');
  assert.equal((await read('<r/>')).declared,'');
});
test('16-bit declaration labels, both endian orders, with or without BOM',async()=>{
  for(const bom of ['','\ufeff']){
    const b=Buffer.from(bom+"<?xml version = '1.0'\n encoding='UTF-16' standalone=\"no\"?><r/>",'utf16le');
    assert.equal((await read(b)).declared,'UTF-16');
    assert.equal((await read(b.swap16())).declared,'UTF-16');
  }
});
test('Reject partial, malformed, unsupported and packed input',async()=>{
  for(const bad of ['<?xml version="1.0" '+' '.repeat(1010)+'?>','<?xml version="1.0" encoding="A\'?>','123',Buffer.from('fffe0000','hex'),Buffer.from('504b0304','hex')])
    await assert.rejects(read(bad));
});
