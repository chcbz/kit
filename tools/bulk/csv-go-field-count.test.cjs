'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='csv-record-physical-line-locator');
test('Go ErrFieldCount cites a physical start, not a logical index or arbitrary log',()=>{
 const x=tool.quickDemos.goFieldCount;
 assert.equal(tool.run(x),'Source record 3: physical line 4. Fields counted: 3.');
 assert.ok(tool.isFictionalRun(x));
 assert.equal(tool.reviewCsv(x).split('\r\n')[1],'line,4,3,4,4,3,matched');
 const where='record on line 2: wrong number of fields';
 assert.match(tool.run({...x,data:'a,b\r\n1,"first\r\nsecond",extra',where}),/physical lines 2–3/);
 assert.match(tool.run({...x,data:'2,done,extra',firstOriginalLine:'4'}),/original physical line 4/);
 for(const bad of ['log: '+where,where+'\nprivate',where.replace('2','0')])assert.throws(()=>tool.run({...x,where:bad}));
});
