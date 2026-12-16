'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
require('./media.js');
const t=KitPack.find(t=>t.id==='audacity-label-ranges'),run=src=>t.run({src});
test('headed spreadsheet CSV retains commas, doubled quotes and Unicode',()=>{
 const input='\ufeff"Start time","End time","Label"\r\n0:59.950,1:00.005,"Room, ""quiet"" – 静"\r\n1:00.125,60.125,Pickup';
 a.equal(run(input),'59.950000\t60.005000\tRoom, "quiet" – 静\n60.125000\t60.125000\tPickup');
 a.equal(run('0|1|room, wide'),'0.000000\t1.000000\troom, wide');
});
test('do not guess headerless CSV or partially read malformed files',()=>{
 for(const input of ['0,1,Room','Start,End,Label\n0,1,Room,more','Start,End,Label\n0,1,"Room\nsecond line"','Start,End,Label\n0,1,"Room','Start,End,Label\n0,1,Room\nStart,End,Label'])a.throws(()=>run(input),/Row [123]/);
 a.equal(t.normalizeExample('src','Start,End,Label\n1.25,2.5,Room tone\n3,3,Pickup'),t.expected);
});

const pair=src=>t.run({src,mode:'pairs'});
test('point pairs keep opening names, preserve gaps and allow touching endpoints',()=>{
 const csv='Start,End,Label\r\n0:59.950,59.95,"First, part"\r\n60,60,End A\r\n60,60,Next\r\n61,61,End B';
 a.equal(pair(csv),'59.950000\t60.000000\tFirst, part\n60.000000\t61.000000\tNext');
 const {keepPoints,pairPoints}=t.quickDemos;
 a.equal(t.run(keepPoints).split('\n').length,4);
 a.equal(t.run(pairPoints),'1.250000\t2.500000\tRoom tone\n3.000000\t4.750000\tPickup');
 a.ok(t.isFictionalRun({...pairPoints,src:'\uFEFF'+pairPoints.src.replaceAll('\n','\r\n')}));
 a.ok(!t.isFictionalRun({src:csv}));
});
test('fail closed on incomplete, unordered, mixed or unrepresentable marker pairs',()=>{
 a.throws(()=>pair('Start,End,Label\n\n1,1,A'),/Row 3: No closing/);
 a.throws(()=>pair('1|2|A\n3|3|B'),/Row 1: Expected a point/);
 a.throws(()=>pair('2|2|A\n1|1|B'),/Row 2: The closing/);
 a.throws(()=>pair('1|1|A\n1.0000001|1.0000001|B'),/same microsecond/);
 a.throws(()=>pair('1|1|A\n2|2|B\n1.9999999|1.9999999|C\n4|4|D'),/Row 3: This pair/);
 a.throws(()=>t.run({mode:'unknown',src:'1|1|A'}),/Choose/);
});
test('a broken draft does not block switching examples',()=>{
 a.equal(t.normalizeExample('src','broken'),null);
 a.equal(t.isFictionalRun({src:'broken'}),false);
});
