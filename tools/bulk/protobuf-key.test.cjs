'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-proto-grpc-handoff.js');
const t=KitPack.find(t=>t.id==='protobuf-wire-field-key-readback');
test('same field with different wire types',()=>{
 assert.equal(t.run(t.quickDemos.lengthKey),t.expected);
 assert.match(t.run(t.quickDemos.varintKey),/168 = 8 × 21 \+ 0/);
 for(const data of ['aa01','A8 01'])assert.ok(t.isFictionalRun({data}));
 assert.ok(!t.isFictionalRun({data:'08'}));
});
test('maximum field, reserved and key-only boundaries',()=>{
 assert.match(t.run({data:'FA FF FF FF 0F'}),/4294967290 = 8 × 536870911 \+ 2/);
 assert.match(t.run({data:'C0 A3 09'}),/reserved for schema/);
 assert.throws(()=>t.run({data:'AA 01 00'}),/extra bytes after field key.*first 2/);
 assert.throws(()=>t.run({data:'AA'}),/truncated varint/);
 assert.throws(()=>t.run({data:'0F'}),/invalid field number or wire type/);
});
