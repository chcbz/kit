'use strict';
// DisplayWindow reference cases: ../../docs/exr-coverage.md
// Try the same checks locally: https://kit.chcbz.net/tools/openexr-display-data-window-check/#exr-trace
const test=require('node:test'),assert=require('node:assert/strict'),windows=require('./exr-windows-local.js');
require('./free-delivery.js');
const tool=globalThis.KitPack.find(t=>t.id.startsWith('openexr-'));
const box=(name,values)=>{
 const payload=Buffer.alloc(20);payload.writeInt32LE(16);
 values.forEach((v,i)=>payload.writeInt32LE(v,4+i*4));
 return Buffer.concat([Buffer.from(name+'\0box2i\0'),payload]);
};
const header=(...attrs)=>Buffer.concat([Buffer.from('762f310102000000','hex'),...attrs,Buffer.from([0])]);
const a=box('dataWindow',[0,0,399,299]),b=box('displayWindow',[1,1,400,300]);
test('inclusive one-pixel shift in both axes',()=>{
 const input=windows(header(b,a));
 assert.equal(input.display,'1,1,400,300');
 assert.match(tool.run(input),/outside data window: 699\.\nData pixels outside display window: 699\./);
 assert.match(tool.run(input),/left 0, top 0, right 1, bottom 1/);
});
test('negative origin, disjoint and 32-bit extrema',()=>{
 assert.equal(windows(header(b,box('dataWindow',[-3,-2,2,1]))).data,'-3,-2,2,1');
 assert.match(tool.run({display:'400,0,599,299',data:'0,0,399,299'}),/No shared pixels/);
 assert.match(tool.run({display:'-2147483648,-2147483648,2147483647,2147483647',data:'0,0,0,0'}),/18446744073709551615/);
});
test('reject incomplete, duplicate, over-limit and unsupported headers',()=>{
 const valid=header(a,b);
 for(let n=0;n<valid.length;n++)assert.throws(()=>windows(valid.subarray(0,n)));
 for(const buf of [header(a),header(a,a,b),header(a,box('displayWindow',[4,0,3,1])),header(Buffer.alloc(0))])assert.throws(()=>windows(buf));
 for(const flag of [8,16]){const buf=Buffer.from(valid);buf[5]=flag;assert.throws(()=>windows(buf),/multipart/);}
 const huge=header(Buffer.from('x\0opaque\0'),Buffer.from('ffff1f00','hex'),a,b);
 assert.throws(()=>windows(huge),/1 MiB/);
});
test('same rectangles can carry different pixel aspects; invalid values do not hide the windows',()=>{
 const aspect=n=>{
  const bytes=Buffer.alloc(8);bytes.writeUInt32LE(4);bytes.writeFloatLE(n,4);
  return Buffer.concat([Buffer.from('pixelAspectRatio\0float\0'),bytes]);
 };
 for(const n of [1,1.5,2/3,NaN,Infinity,0,-1]){
  const value=windows(header(a,aspect(n),b));
  assert.equal(value.aspect,Number.isFinite(n)&&n>0?Math.fround(n):null);
  assert.match(tool.run(value),/Shared pixels: 119301 .*Inclusive bounds: 1,1,399,299/);
 }
 assert.equal(windows(header(aspect(1),a,b,aspect(2))).aspect,null);
 assert.equal(windows(header(a,b)).aspect,undefined);
});
test('inclusive corners, disjoint windows and exact full 32-bit coordinate area',()=>{
 assert.match(tool.run(tool.quickDemos.corner),/Shared pixels: 1 .*Inclusive bounds: 399,299,399,299/);
 assert.match(tool.run(tool.quickDemos.disjoint),/No shared pixels/);
 for(const example of Object.values(tool.quickDemos))assert.ok(tool.isFictionalRun(example));
 const all='-2147483648,-2147483648,2147483647,2147483647';
 assert.match(tool.run({display:all,data:all}),/Shared pixels: 18446744073709551616 /);
 assert.equal(tool.run({display:'0,0,1919,1079',data:'-10,0,1909,1079'}),tool.expected);
});

test('batch comparison separates drift, incomplete aspect evidence and unreadable files',()=>{
 const first={...windows(header(a,b)),aspect:1};
 const report=windows.compare([first,{...first,aspect:1.5},null,{...first,display:first.data,aspect:null},{...first,data:first.display}]);
 assert.deepEqual(report.flags[1],['read','same','same','changed']);
 assert.match(report.summary,/Display changes: 1. Data changes: 1. Aspect changes: 1. Unreadable: 1. Aspect comparisons unavailable: 2/);
 assert.match(report.csv,/3,unreadable,unknown,unknown,unknown\r\n4,read,changed,same,unknown/);
 assert.doesNotMatch(report.csv,/399|300/);
 assert.equal(windows.compare([windows(header(a,b)),first]).flags[1][3],'unknown');
 assert.throws(()=>windows.compare([null,first]),/reference/);
});

test('coverage includes reference, identical shifted frames, disjoint windows and unreadable rows',()=>{
 const {shifted,corner,disjoint}=tool.quickDemos;
 const report=windows.compare([shifted,shifted,null,corner,disjoint]);
 assert.equal(report.coverageCsv,'position,status,shared_pixels,display_outside_data,data_outside_display\r\n'+
  '1,read,119301,699,699\r\n2,read,119301,699,699\r\n3,unreadable,,,\r\n4,read,1,10200,119999\r\n5,read,0,60000,120000\r\n');
 assert.match(report.summary,/uncovered display pixels: 4. With data beyond display: 4. With no overlap: 1/);
 const full='-2147483648,-2147483648,2147483647,2147483647';
 assert.match(windows.compare([{display:full,data:full}]).coverageCsv,/1,read,18446744073709551616,0,0/);
});

test('extra width or height need not cover the opposite edge',()=>{
 const {widerGap,widerFull}=tool.quickDemos;
 assert.match(tool.run(widerGap),/outside data window: 10\.\nData pixels outside display window: 30\.[\s\S]*Wider data still misses 1 display column/);
 assert.match(tool.run(widerFull),/outside data window: 0\.\nData pixels outside display window: 30\./);
 assert.doesNotMatch(tool.run(widerFull),/still misses/);
 assert.match(tool.run({...widerGap,data:'0,2,9,12'}),/Taller data still misses 2 display row/);
 assert.doesNotMatch(tool.run({...widerGap,data:'-3,1,9,9'}),/Wider data/);
 assert.doesNotMatch(tool.run({...widerGap,data:'10,0,30,9'}),/still misses/);
});
