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
