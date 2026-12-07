'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-geojson-id-handoff.js');
const [tool]=globalThis.KitPack, csv=(geojson,promote='')=>tool.reviewCsv({geojson,promote});
const header='feature_position,first_feature_position,issue\r\n';
const collection=features=>JSON.stringify({type:'FeatureCollection',features:features.map(f=>({type:'Feature',geometry:null,...f}))});
test('top-level duplicate positions, type distinction and redacted CSV',()=>{
  assert.equal(csv(tool.fixture),header+'3,1,duplicate_id\r\n4,,missing_id\r\n');
  assert.equal(csv(tool.repairedFixture),header);
  assert.equal(tool.isFictionalRun({geojson:'\uFEFF'+JSON.stringify(JSON.parse(tool.fixture))}),true);
});
test('promoted value is selected literally and never falls back to top-level',()=>{
  assert.equal(csv(tool.repairedFixture,'asset_id'),header+'2,1,duplicate_id\r\n4,,missing_id\r\n');
  assert.equal(csv(collection([{id:55,properties:null},{properties:{' x ':0}},{properties:{' x ':0}}]),' x '),header+'1,,missing_id\r\n3,2,duplicate_id\r\n');
  assert.equal(csv(collection([{properties:{}}]),'toString'),header+'1,,missing_id\r\n');
});
test('missing and unsupported IDs are distinct and cannot seed a duplicate group',()=>{
  const geojson=collection([{id:0},{id:-0},{id:'0'},{id:false},{id:9007199254740992},{id:'9007199254740992'},{},{id:null}]);
  assert.equal(csv(geojson),header+'2,1,duplicate_id\r\n4,,unsupported_id\r\n5,,unsupported_id\r\n7,,missing_id\r\n8,,missing_id\r\n');
});
test('empty collection is explicit; invalid structure never produces a usable report',()=>{
  assert.match(tool.run({geojson:collection([]),promote:''}),/Features: 0/);
  assert.throws(()=>csv('{"type":"FeatureCollection","features":[null]}'),/not a GeoJSON Feature/);
  assert.throws(()=>csv('{"type":"Feature","id":1}'),/FeatureCollection/);
  assert.throws(()=>csv(collection(Array(2001).fill({id:''}))),/2,000/);
});
