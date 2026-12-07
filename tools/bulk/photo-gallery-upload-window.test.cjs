'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./print.js');
const tool=globalThis.KitPack.find(t=>t.id==='photo-gallery-upload-window');
const run=(files,size,speed,overhead)=>tool.run({files,size,speed,overhead});
test('transfer and separate per-file setup are counted once',()=>{
 assert.equal(run(60,4,8,0.5),'Payload: 240 MB\nEstimated window: 4 min 30 s');
 assert.equal(run(60,4,8,0),'Payload: 240 MB\nEstimated window: 4 min 0 s');
});
test('positive small payloads and windows remain nonzero',()=>{
 assert.equal(run(1,0.001,1,0),'Payload: 0.001 MB\nEstimated window: 0 min 1 s');
 assert.equal(run(1,0.000001,10000000,0),'Payload: 0.000001 MB\nEstimated window: 0 min 1 s');
});
test('a positive fraction above a second rounds up without floating tolerance',()=>{
 assert.equal(run(1,1,8,'0.000000000001'),'Payload: 1 MB\nEstimated window: 0 min 2 s');
 assert.equal(run(1,1,8,0),'Payload: 1 MB\nEstimated window: 0 min 1 s');
 assert.throws(()=>run(1,1,0,0),/speed/);
});
