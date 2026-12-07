'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-maskable-png-handoff.js');
const [tool]=KitPack,capture=tool.fields[0][2],base=JSON.parse(capture);
test('fixture and captured results distinguish empty, filled and invalid measurements',()=>{
  const run=p=>tool.run({capture:JSON.stringify({...base,...p})});
  assert.equal(tool.run({capture}),tool.expected);
  assert.match(run({outside:0}),/Outside the safe circle: 0/);
  assert.throws(()=>run({visible:0,outside:0}),/no nontransparent pixels/);
  assert.throws(()=>run({visible:10000}),/Every pixel is nontransparent/);
  assert.throws(()=>run({outside:2401}),/summary is invalid/);
});
test('rejects oversized or malformed PNG before opening the browser decoder',async()=>{
  const buf=Buffer.from(tool.fixtureHex,'hex');
  await assert.rejects(tool.readLocal(new Blob([buf.subarray(0,32)])),/complete IHDR/);
  const huge=Buffer.from(buf);huge.writeUInt32BE(2049,16);
  await assert.rejects(tool.readLocal(new Blob([huge])),/at most 2,048/);
  await assert.rejects(tool.readLocal(new Blob([buf.subarray(0,-4)])),/incomplete chunk|ending at IEND/);
});
