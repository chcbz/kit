const test=require('node:test'),assert=require('node:assert/strict'),split=require('./proto-epoch-ns.js');
test('one nanosecond survives beyond safe Number integers',()=>{
  assert.deepEqual(split('1704067200001000001'),{seconds:'1704067200',nanos:'1000001',millis:'1704067200001',remainder:'1'});
  assert.equal(split('1704067200001000000').remainder,'0');
});
test('negative timestamp uses floor, not truncation',()=>{
  assert.deepEqual(split('-1'),{seconds:'-1',nanos:'999999999',millis:'-1',remainder:'999999'});
});
test('both representations round trip, including calendar limits',()=>{
  for(const n of [-62135596800000000000n,-1000000001n,-1000000000n,-1000000n,0n,1n,253402300799999999999n]){
    const x=split(String(n));
    assert.equal(BigInt(x.seconds)*1000000000n+BigInt(x.nanos),n);
    assert.equal(BigInt(x.millis)*1000000n+BigInt(x.remainder),n);
    assert(BigInt(x.nanos)>=0n&&BigInt(x.nanos)<1000000000n);
  }
});
test('reject non-decimal and out-of-range values',()=>{
  for(const value of ['','1.5','1e9','0xF','-62135596800000000001','253402300800000000000'])
    assert.throws(()=>split(value));
});
