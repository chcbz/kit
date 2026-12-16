'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-stl-length.js');
const tool=globalThis.KitPack[0];
async function header(n,text='solid part',fill=32,delta=0){
  const b=Buffer.alloc(84,fill);
  b.write(text);b.writeUInt32LE(n,80);
  return JSON.parse(await tool.readLocal({
    size:84+50*n+delta,
    slice(start,end){
      assert.deepEqual([start,end],[0,84]);
      return new Blob([b]);
    }
  },()=>false));
}
test('count LF before NUL, not just a count ending in 10',async()=>{
  for(const [n,offset] of [[9,undefined],[10,80],[11,undefined],[266,80],[2560,undefined],[2561,81],[0x0a010101,83]]){
    const row=await header(n);
    assert.equal(row.countLF,offset);
    const input={capture:JSON.stringify(row)};
    assert.match(tool.run(input),/length matches/);
    assert.equal(tool.reviewCsv(input).includes('solid_prefix_count_lf'),!!offset);
    if(offset)assert.match(tool.run(input),new RegExp('byte offset '+offset+' before'));
  }
});
test('NUL padding, earlier LF, non-solid and unrelated words stay unflagged',async()=>{
  for(const args of [[10,'solid part',0],[10,'solid part\n'],[10,'binary'],[10,'solidify']])
    assert.equal((await header(...args)).countLF,undefined);
});
test('mixed batch keeps independent length classification without header data',async()=>{
  const input={capture:JSON.stringify([await header(10,'solid private',32,-1),await header(11)])};
  assert.match(tool.run(input),/Count LF:/);
  assert.match(tool.reviewCsv(input),/1,shorter_than_declaration,solid_prefix_count_lf,nonzero_triangles\r\n2,exact_length,solid_prefix,nonzero_triangles/);
  assert.doesNotMatch(tool.reviewCsv(input),/private/);
});
