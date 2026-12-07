'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-geojson-line-handoff.js');
const [tool]=KitPack;
const read=text=>tool.readLocal(new Blob([text]));
const parse=async text=>JSON.parse(await read(text));
const line=(...points)=>JSON.stringify({type:'LineString',coordinates:points});
test('fictional split removes the jump without joining the two line parts',async()=>{
  const capture=await read(tool.fixture);
  assert.equal(tool.run({capture}),tool.expected);
  assert.equal(tool.reviewCsv({capture}),'feature,part,from_position,to_position,issue\r\n1,1,1,2,longitude_jump_over_180\r\n');
  assert.doesNotMatch(capture,/177|-178|FICTIONAL ROUTE/);
  const split=await read('\uFEFF'+tool.repairedFixture.replace(/\n/g,'\r\n'));
  assert.equal(tool.isFictionalRun({capture:split}),true);
  assert.equal(JSON.parse(split).hits.length,0);
});
test('longitude threshold, alias distinction and actual floating-point neighbors',async()=>{
  assert.deepEqual((await parse(line([180,0],[0,1]))).hits,[]);
  assert.deepEqual((await parse(line([180,0],[-180,1]))).hits,[[1,1,1,2,'dateline_alias_jump']]);
  assert.deepEqual((await parse(line([180,0],[-179.99999999999997,1]))).hits,[[1,1,1,2,'longitude_jump_over_180']]);
  assert.deepEqual((await parse(line([180,0],[-Number.MIN_VALUE,1]))).hits,[[1,1,1,2,'longitude_jump_over_180']]);
});
test('reject unsupported containers and malformed line coordinates; preserve feature, part and vertex positions',async()=>{
  const data=JSON.parse(tool.repairedFixture);data.features.reverse();data.features[1].geometry.coordinates[1].push([179,0,100]);
  assert.deepEqual((await parse(JSON.stringify(data))).hits,[[2,2,2,3,'longitude_jump_over_180']]);
  for(const [input,error] of [[line([0,0],[190,0]),/within geographic/],[line([0,0],['179',1]),/finite numeric/],['{"type":"GeometryCollection","geometries":[]}',/GeometryCollection is not scanned/],['{"type":"Point","coordinates":[0,0]}',/No LineString/],[line([0,0]),/at least two/]]){
    await assert.rejects(read(input),error);
  }
});
test('full 50,000-position file keeps every finding below the runner input limit',async()=>{
  const coordinates=Array.from({length:50000},(_,i)=>[i%2?-180:180,1]);
  const capture=await read(JSON.stringify({type:'LineString',coordinates}));
  assert.ok(capture.length<tool.maxInputChars);
  assert.match(tool.run({capture}),/Findings: 49999[\s\S]*Showing 80 findings/);
  const rows=tool.reviewCsv({capture}).trimEnd().split('\r\n');
  assert.equal(rows.length,50000);
  assert.equal(rows[1],'1,1,1,2,dateline_alias_jump');
  assert.equal(rows.at(-1),'1,1,49999,50000,dateline_alias_jump');
  const broken=JSON.parse(capture);
  broken.packedHits=broken.packedHits.slice(0,-1)+'x';
  assert.throws(()=>tool.run({capture:JSON.stringify(broken)}),/summary is invalid/);
});
