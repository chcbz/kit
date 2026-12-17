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

test('Go quote positions compare record start, byte column, fault type and physical line',()=>{
 const data='id,note\n1,"start\n中文"x',where='record on line 2; parse error on line 3, column 7: extraneous or missing " in quoted-field';
 const x={data,where,delimiter:'comma'};
 for(const s of [data,data.replaceAll('\n','\r\n')]){
  assert.throws(()=>tool.run({...x,data:s}),e=>e.message.includes('position matches. Local quote: UTF-8 byte column 7, Unicode code point 3')&&e.csvSyntaxPosition.startLine===2&&e.csvSyntaxPosition.inspectLine===3);
 }
 assert.ok(tool.isFictionalRun(x));
 assert.throws(()=>tool.run({...x,data:data.slice(8),firstOriginalLine:'2'}),/Go quote position matches/);
 for(const w of [where.replace('column 7','column 3'),where.replace('line 2','line 1'),where.replace('line 3','line 4'),where.replace('extraneous or missing " in quoted-field','bare " in non-quoted-field')])
  assert.throws(()=>tool.run({...x,where:w}),/not confirmed/);
 assert.match(tool.run({...x,data:data.slice(0,-1)}),/No quote error/);
 assert.throws(()=>tool.run({...x,data:data.slice(0,-2)}),/not confirmed/);
 for(const w of ['private '+where,where+'\nextra',where.replace('column 7','column 0')])assert.throws(()=>tool.run({...x,where:w}),/Use record/);
 const bare='parse error on line 2, column 5: bare " in non-quoted-field';
 assert.throws(()=>tool.run({...x,data:'id,note\n1,ab"c',where:bare}),/Go quote position matches/);
});
