'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const t=KitPack.find(x=>x.id==='csv-field-edge-space-roundtrip-review');
const {mixedEdit,trimOnly,noBreak}=t.quickDemos;
test('distinguish mixed changes from trims without changing export codes',()=>{
 for(const pair of [mixedEdit,trimOnly,noBreak])a.ok(t.isFictionalRun(pair));
 a.match(t.run(mixedEdit),/remaining text both changed/);
 a.match(t.run(trimOnly),/Edge-only changes: 1/);
 a.match(t.run(noBreak),/U\+00A0/);
 a.equal(t.reviewCsv(noBreak),t.reviewCsv(mixedEdit));
 a.match(t.reviewCsv(trimOnly),/edge_removed/);
});
const pair=(x,y)=>({...trimOnly,before:'row_key,reference\nsecret,"'+x+'"',after:'row_key,reference\nsecret,"'+y+'"'});
test('nonbreaking character diagnostics are restricted to edges and keep cell text private',()=>{
 const input=pair('\u00a0private\u202f','private');
 a.match(t.run(input),/U\+00A0, U\+202F/);
 a.doesNotMatch(t.run(input)+t.reviewCsv(input),/private|secret/);
 a.doesNotMatch(t.run(pair('X\u00a0Y','XY')),/U\+00A0/);
 a.doesNotMatch(t.run(pair('\u00a0X','Y')),/U\+00A0/);
 a.match(t.run(pair('X','X\u202f')),/U\+202F/);
 a.equal(t.isFictionalRun(input),false);
});
