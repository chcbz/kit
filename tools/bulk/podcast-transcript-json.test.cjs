'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./free-podcast-transcript-json.js');
const [tool]=globalThis.KitPack,httpSample=tool.fixture;
const json=segments=>JSON.stringify({version:'1.0.0',segments});
const csv=(src,duration)=>tool.reviewCsv({src,duration});
const header='segment_position,earlier_position,issue\r\n';
test('fixtures distinguish numeric strings, reversed times and the permitted absence of an end',()=>{
 assert.equal(csv(httpSample),header+'2,,string_start\r\n2,,string_end\r\n3,,end_before_start\r\n');
 assert.equal(csv(tool.repairedFixture),header);
 assert.ok(tool.isFictionalRun({src:'\uFEFF'+JSON.stringify(JSON.parse(tool.repairedFixture))}));
});
test('no guessing string times or Speaker data; ordered speech may overlap',()=>{
 const src=json([{startTime:0,endTime:4,body:'PRIVATE: speech'},{startTime:1,endTime:4},{startTime:'2.0',endTime:'03'},{startTime:.5,endTime:1}]);
 assert.equal(csv(src),header+'3,,string_start\r\n3,,string_end\r\n4,2,backward_start\r\n');
 assert.doesNotMatch(tool.run({src}),/PRIVATE/);
});
test('flag audio overruns only if a duration was supplied; exact boundaries are allowed',()=>{
 const src=json([{startTime:5,endTime:5},{startTime:6,endTime:8},{startTime:7,endTime:null},null,{startTime:'00:03',endTime:-1}]);
 assert.equal(csv(src,'5'),header+'2,,start_after_audio\r\n2,,end_after_audio\r\n3,,start_after_audio\r\n3,,invalid_end\r\n4,,invalid_segment\r\n5,,invalid_start\r\n5,,invalid_end\r\n');
 assert.doesNotMatch(csv(src),/after_audio/);
 assert.throws(()=>csv(src,'5ms'),/duration in seconds/);
});
test('reject other JSON families, wrong versions and nonfinite or missing times',()=>{
 assert.throws(()=>csv('{"version":"1.0.0","chapters":[{}]}'),/transcript JSON version 1.0.0/);
 assert.throws(()=>csv('{"version":"2.0.0","segments":[{}]}'),/transcript JSON version 1.0.0/);
 assert.equal(csv('{"version":"1.0.0","segments":[{"startTime":1e309},{}]}'),header+'1,,invalid_start\r\n2,,invalid_start\r\n');
});
