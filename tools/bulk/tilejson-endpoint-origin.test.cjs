'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-tilejson-endpoint-origin.js');
const t=KitPack[0],capture=tiles=>JSON.stringify({tilejson:'3.0.0',tiles});
test('checks exact effective origins and exposes positions only',()=>{
 const result=t.run({allowed:'https://APPROVED.invalid:443',capture:capture([
  'https://approved.invalid/tiles/{z}/{x}/{y}.pbf?TOKEN=abc',
  'https://approved.invalid:444/tiles',
  'http://approved.invalid/tiles',
  'https://other.invalid/tiles',
  '//approved.invalid/tiles',
  'https://user:secret@approved.invalid/tiles',
  'https://approved.invalid/tiles#frag',
 ])});
 assert.match(result,/Endpoints: 7\. Approved-origin matches: 1\. Findings: 6/);
 assert.match(result,/Endpoint 2: ORIGIN_NOT_APPROVED[\s\S]*Endpoint 5: NOT_ABSOLUTE_HTTP_TILE_ENDPOINT[\s\S]*Endpoint 7: ENDPOINT_HAS_FRAGMENT/);
 assert.doesNotMatch(result,/TOKEN|secret|frag\b|\.invalid/);
});
test('rejects missing or non-origin approvals and unsupported response shape',()=>{
 const input=capture(['https://tiles.example.invalid/tile']);
 for(const allowed of ['', 'https://*.invalid','https://tiles.example.invalid/?','https://tiles.example.invalid/a/..','https://u@tiles.example.invalid']){
   assert.throws(()=>t.run({capture:input,allowed}),/approved origins|plain HTTP/);
 }
 for(const input of ['null','{"tilejson":"2.0.0","tiles":["/a"]}',capture([]),capture(Array(101).fill('/a'))])
   assert.throws(()=>t.run({capture:input,allowed:'https://tiles.example.invalid'}),/TileJSON 3\.0\.0/);
});
test('both examples are excluded independently of the approved-origin input',()=>{
 assert.equal(t.run({capture:t.fixture,allowed:t.fields[1][2]}),t.expected);
 assert.match(t.run({capture:t.controlFixture,allowed:t.fields[1][2]}),/Approved-origin matches: 2\. Findings: 0/);
 for(const data of [t.fixture,t.controlFixture])assert.equal(t.isFictionalRun({capture:JSON.stringify(JSON.parse(data)),allowed:'https://different.invalid'}),true);
});
