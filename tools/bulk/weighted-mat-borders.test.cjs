'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
require('./print.js');
const t=KitPack.find(t=>t.id==='weighted-mat-borders');
const inputs=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
const run=x=>t.run({...inputs,...x});
test('normal borders and strict near-zero boundaries are exact',()=>{
 a.equal(run({}),t.expected);
 a.equal(run({extra:'119.999'}),'Left / right: 60 / 60 mm\nTop / bottom: 0.0005 / 119.9995 mm');
 a.equal(run({extra:'119.999999',windowW:'399.999999'}),'Left / right: 0.0000005 / 0.0000005 mm\nTop / bottom: 0.0000005 / 119.9999995 mm');
 for(const x of [{extra:'120'},{extra:'120.000001'},{windowW:'400'},{windowH:'500',extra:'0'}])a.throws(()=>run(x),/must leave positive borders/);
});
test('equal nominal decimal dimensions cannot acquire a floating point border',()=>{
 a.throws(()=>run({outerH:'0.3',windowH:'0.1',extra:'0.2'}),/must leave positive borders/);
 a.match(run({outerH:'0.3',windowH:'0.1',extra:'0.199999'}),/Top \/ bottom: 0\.0000005 \/ 0\.1999995 mm/);
 a.throws(()=>run({extra:'119.9999999'}),/up to six decimal places/);
});

test('mat window marks share an origin; border widths do not',()=>{
 a.equal(t.reviewCsv(inputs),'window_edge,measure_from,position_mm,border_mm\r\n'+
   'left,left,60,60\r\nright,left,340,60\r\ntop,top,54,54\r\nbottom,top,434,66\r\n');
 a.match(t.reviewCsv({...inputs,extra:'0'}),/top,top,60,60\r\nbottom,top,440,60/);
 a.match(t.reviewCsv({...inputs,windowW:'399.999999',extra:'119.999999'}),
   /right,left,399\.9999995,0\.0000005\r\ntop,top,0\.0000005,0\.0000005\r\nbottom,top,380\.0000005,119\.9999995/);
 a.throws(()=>t.reviewCsv({...inputs,extra:'120'}),/must leave positive borders/);
});
