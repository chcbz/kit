'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
require('./commerce.js');
const tool=globalThis.KitPack.find(t=>t.id==='lot-expiry-window');
const v=(...rows)=>({asof:'2026-05-10',days:3,csv:['lot,expires,units',...rows].join('\n')});
test('inclusive final day, explicit today, expired first; preserve original row numbers',()=>{
 const input=v('EDGE,2026-05-13,1','0007,2026-05-10,6','LATE,2026-05-14,3','PAST,2026-05-09,4','EMPTY,2026-05-11,0');
 a.equal(tool.run(input),'PAST: 4 units; expired 1d ago\n0007: 6 units; expires today\nEDGE: 1 units; expires in 3d');
 const [header,...rows]=tool.reviewCsv(input).trimEnd().split('\r\n');
 a.match(header,/^\ufeff"data_row".*"location_to_verify","review_notes"$/);
 a.deepEqual(rows,[
  '"4","PAST","2026-05-09","4","-1","Past date","2026-05-10","3","",""',
  '"2","0007","2026-05-10","6","0","Date is today","2026-05-10","3","",""',
  '"1","EDGE","2026-05-13","1","3","Within window","2026-05-10","3","",""',
 ]);
});
test('zero-day horizon and literal identifier cells',()=>{
 const input={...v('=2+2,2026-05-10,2','FUTURE,2026-05-11,2','EMPTY,2026-05-10,0'),days:0};
 a.match(tool.reviewCsv(input),/"1","'=2\+2"/);
 a.doesNotMatch(tool.reviewCsv(input),/FUTURE|EMPTY/);
 a.equal(tool.reviewCsv(v('FUTURE,2026-05-20,2')).trimEnd().split('\r\n').length,1);
});
test('invalid source data cannot generate an incomplete review',()=>{
 for(const [input,error] of [
  [v('OK,2026-05-10,1','BAD,2026-04-31,0'),/Data row 2: Invalid calendar date/],
  [v('BAD,2026-05-10,'),/Data row 1: Units/],
  [v('"BE\nLOW",2026-05-10,1'),/Data row 1: Lot must not contain control characters/],
 ])for(const check of [tool.run,tool.reviewCsv,tool.dateConflictReview])a.throws(()=>check(input),error);
});
test('date conflicts preserve matching source rows outside the window, not zero-stock rows',()=>{
 const input=v('0007,2026-05-10,3','0007,2026-05-20,4','0007,2026-05-09,0',
  'SAME,2026-05-11,1','SAME,2026-05-11,2','0007,2026-05-10,2','ONLY,2026-05-10,2','ONLY,2026-05-11,0');
 const {count,csv}=tool.dateConflictReview(input);
 a.equal(count,1);
 a.deepEqual(csv.trimEnd().split('\r\n').slice(1),[
  '"1","0007","2026-05-10","3","0","Yes","",""',
  '"2","0007","2026-05-20","4","10","No","",""',
  '"6","0007","2026-05-10","2","0","Yes","",""',
 ]);
 a.match(tool.reviewCsv(input),/"1","0007"/);
 a.doesNotMatch(tool.reviewCsv(input),/"2","0007"/);
 a.equal(tool.dateConflictReview(v('Only,2026-05-10,2','Only,2026-05-11,0')).count,0);
});
