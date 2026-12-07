'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {compareSize,decimalCapFromBytes}=require('./encode-finished-size.js');
test('finished-file size checks the full decimal cap in exact whole bytes',()=>{
  assert.deepEqual(compareSize('8',7999999),{limit:8000000n,delta:1n});
  assert.deepEqual(compareSize('8',8000000),{limit:8000000n,delta:0n});
  assert.deepEqual(compareSize('8',8000001),{limit:8000000n,delta:-1n});
  assert.deepEqual(compareSize('7.999999999999',8000000),{limit:7999999n,delta:-1n});
  assert.deepEqual(compareSize('.000001000000',1),{limit:1n,delta:0n});
});
test('rejects invalid caps or inexact byte counts instead of claiming a pass',()=>{
  for(const value of ['', '1e2','-1','8 MB','1000000000000.000001','.0000000000001'])
    assert.throws(()=>compareSize(value,0),/decimal MB cap/);
  assert.throws(()=>compareSize('1',Number.MAX_SAFE_INTEGER+1),/exact file size/);
});
test('byte caps become decimal MB without losing a single byte',()=>{
  for(const [bytes,mb] of [['8388608','8.388608'],['8000000','8'],['1','0.000001'],['0','0'],['1000000000000000000','1000000000000']]){
    assert.equal(decimalCapFromBytes(bytes),mb);
    assert.equal(compareSize(mb,0).limit,BigInt(bytes));
  }
  for(const raw of ['', '1e6','-1','1.5','8,388,608','1000000000000000001','10000000000000000001'])
    assert.throws(()=>decimalCapFromBytes(raw),/whole byte count/);
});
