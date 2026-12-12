'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-tilejson-handoff.js');
const [tool]=KitPack;
const local=text=>tool.readLocal(new Blob([text]));
const check=async patch=>JSON.parse(await local(JSON.stringify({tilejson:'3.0.0',...patch})));
test('worked examples are excluded from measurement; CSV carries no metadata values',async()=>{
  const capture=await local(tool.fixture);
  assert.equal(tool.run({capture}),tool.expected);
  assert.equal(tool.reviewCsv({capture}),'field,issue\r\ncenter,center_zoom_outside_range\r\n');
  const aligned=await local('\uFEFF'+tool.repairedFixture.replace(/\n/g,'\r\n'));
  assert.equal(tool.isFictionalRun({capture:aligned}),true);
  assert.deepEqual(JSON.parse(aligned).issues,[]);
  assert.doesNotMatch(capture,/tiles\.example|-122/);
});
test('wrapping TileJSON is rejected without using it to compare the center',async()=>{
  assert.deepEqual((await check({bounds:[177,-20,-178,-16],center:[179,-18,7]})).issues,['wrapping_bounds']);
  assert.deepEqual((await check({bounds:[1,20,2,10],center:[1,10,7]})).issues,['south_above_north']);
  assert.deepEqual((await check({bounds:[12,5,12,5],center:[12,5,6],minzoom:6,maxzoom:6})).issues,[]);
  assert.deepEqual((await check({bounds:[12,5,13,6],center:[14,5,6]})).issues,['center_outside_bounds']);
});
test('omitted, explicitly null and invalid metadata remain distinct',async()=>{
  assert.deepEqual((await check({center:null})).defaults,['bounds','minzoom','maxzoom']);
  assert.equal((await check({center:null})).center,false);
  assert.deepEqual((await check({center:['-122',38,8],minzoom:null,maxzoom:30.5})).issues,['invalid_minzoom','invalid_maxzoom','invalid_center']);
  assert.deepEqual((await check({minzoom:12,maxzoom:5,center:[0,0,6]})).issues,['reversed_zoom_range']);
  await assert.rejects(local('{"version":8,"sources":{}}'),/3\.0\.0/);
});
const layerTool=KitPack.find(t=>t.id==='tilejson-vector-layer-zoom-check');
const layerFile=text=>layerTool.readLocal(new Blob([text]));
const layers=async patch=>JSON.parse(await layerFile(JSON.stringify({tilejson:'3.0.0',...patch})));
test('checked TileJSON ranges cannot silently use the last repeated member',async()=>{
  for(const [raw,diagnostic] of [
    ['{"tilejson":"3.0.0","maxzoom":4,"maxzoom":12,"vector_layers":[{"maxzoom":10}]}',/tileset repeats maxzoom/],
    ['{"tilejson":"3.0.0","vector_layers":[{},null,{"id":"private","maxzoom":20,"maxzo\\u006fm":8}]}',/Layer position 3 repeats maxzoom/],
    ['{"tilejson":"2.0.0","tilejson":"3.0.0","vector_layers":[{}]}',/tileset repeats tilejson/],
    ['{"tilejson":"3.0.0","vector_layers":[{"minzoom":10}],"vector_layers":[{}]}',/tileset repeats vector_layers/],
  ]){
    await assert.rejects(layerFile(raw),error=>diagnostic.test(error.message)&&!/private/.test(error.message));
  }
  await assert.rejects(local('{"tilejson":"3.0.0","center":[0,0,8],"center":[0,0,4]}'),/tileset repeats center/);
  const clean=await layerFile('{"tilejson":"3.0.0","maxzoom":12,"unknown":{"maxzoom":1,"maxzoom":0},"vector_layers":[{"maxzoom":10,"fields":{"maxzoom":"number","maxzoom":"string"}},{"maxzoom":10,"id":"{[,]}"}]}');
  assert.deepEqual(JSON.parse(clean).issues,[]);
});
test('actionable wrong-input diagnostics never repeat supplied addresses or markup',async()=>{
  for(const [text,diagnostic] of [
    ['  https://private.example/metadata?key=secret',/not the response body.*does not fetch URLs/],
    ['<!doctype html><title>secret</title>',/looks like markup.*login or error page/],
    ['{"version":8,"sources":{"secret":{"type":"vector"}},"layers":[]}',/looks like a MapLibre or Mapbox style.*response body/],
    ['{"tilejson":"3.0.0","vector_layers":[]}',/No usable vector_layers array/],
    ['{"tilejson":',/well-formed UTF-8 TileJSON/],
  ]){
    await assert.rejects(layerFile(text),error=>diagnostic.test(error.message)&&!/secret|private\.example/.test(error.message));
  }
  await assert.rejects(layers({vector_layers:Array.from({length:1001},()=>({}))}),/1,000-layer limit.*No partial report/);
});
test('legacy vector layer extension compares explicit root bounds without changing the view tool',async()=>{
  const src={tilejson:'2.0.0',minzoom:0,maxzoom:6,tiles:['https://private.example/secret'],
    vector_layers:[{id:'private-layer',minzoom:0,maxzoom:4},{minzoom:1,maxzoom:7},{}]};
  const capture=await layerFile(JSON.stringify(src));
  const result=layerTool.run({capture,checkZoom:'5'});
  assert.match(result,/TileJSON 2\.0\.0: reading the vector_layers extension and explicit limits only/);
  assert.match(result,/Layer position 2: Layer maxzoom is above/);
  assert.match(result,/Above declared layer maxzoom: 1 \(1\)/);
  assert.doesNotMatch(result,/defaults|private|secret/);
  assert.equal(layerTool.reviewCsv({capture}),'layer_position,issue\r\n2,layer_above_tileset\r\n');
  await assert.rejects(layerFile(JSON.stringify({...src,minzoom:undefined})),/needs both tileset/);
  await assert.rejects(layerFile(JSON.stringify({...src,maxzoom:undefined})),/no defaults are inferred/);
  await assert.rejects(layerFile(JSON.stringify({...src,vector_layers:undefined})),/vector_layers array/);
  await assert.rejects(local(JSON.stringify(src)),/Expected a single TileJSON 3\.0\.0/);
});
test('documented 2.x TileJSON versions read explicit extension limits but do not infer a range',async()=>{
  for(const tilejson of ['2.1.0','2.2.0']){
    const src={tilejson,minzoom:0,maxzoom:6,vector_layers:[{id:'private_layer',minzoom:3,maxzoom:7},{}]};
    const capture=await layerFile(JSON.stringify(src));
    assert.ok(layerTool.run({capture}).includes('TileJSON '+tilejson+': reading the vector_layers extension'));
    assert.equal(layerTool.reviewCsv({capture}),'layer_position,issue\r\n1,layer_above_tileset\r\n');
    assert.doesNotMatch(layerTool.run({capture}),/private_layer/);
    await assert.rejects(layerFile(JSON.stringify({...src,maxzoom:undefined})),/needs both tileset/);
    await assert.rejects(local(JSON.stringify(src)),/Expected a single TileJSON 3\.0\.0/);
  }
  for(const tilejson of ['2.2.1','2.3.0','2.2.0-preview','3.0.1']){
    await assert.rejects(layerFile(JSON.stringify({tilejson,minzoom:0,maxzoom:6,vector_layers:[{}]})),/Expected TileJSON/);
  }
});
test('optional tile zoom separates exclusion, finite range, missing bounds and invalid metadata',async()=>{
  const capture=JSON.stringify(await layers({minzoom:5,maxzoom:12,vector_layers:[
    {id:'private_layer',minzoom:8,maxzoom:12},{minzoom:6}, {maxzoom:5}, {},null,{minzoom:10,maxzoom:9}
  ]}));
  const at6=layerTool.run({capture,checkZoom:'6'});
  assert.match(at6,/Below declared layer minzoom: 1 \(1\)\.\nAbove declared layer maxzoom: 1 \(3\)\./);
  assert.match(at6,/Not ruled out; at least one layer limit omitted: 2 \(2, 4\)/);
  assert.match(at6,/Not checked; invalid layer metadata: 2 \(5, 6\)/);
  assert.match(layerTool.run({capture,checkZoom:'12'}),/Within two declared layer limits: 1 \(1\)/);
  assert.match(layerTool.run({capture,checkZoom:'13'}),/outside the tileset range/);
  assert.doesNotMatch(capture,/private_layer/);
  assert.throws(()=>layerTool.run({capture,checkZoom:'6.5'}),/whole tile zoom/);
  assert.match(layerTool.run({capture:JSON.stringify(await layers({minzoom:12,maxzoom:5,vector_layers:[{}]})),checkZoom:'6'}),/not checked because the tileset range is invalid/);
});
test('both declared endpoints are inclusive; only an applicable bound excludes a layer',async()=>{
  const capture=JSON.stringify(await layers({minzoom:4,maxzoom:12,vector_layers:[
    {minzoom:7,maxzoom:7},{minzoom:7},{maxzoom:7},{minzoom:8,maxzoom:6}
  ]}));
  const at7=layerTool.run({capture,checkZoom:'7'});
  assert.match(at7,/minzoom: 0\.\nAbove declared layer maxzoom: 0\./);
  assert.match(at7,/Within two declared layer limits: 1 \(1\)/);
  assert.match(at7,/at least one layer limit omitted: 2 \(2, 3\)/);
  assert.match(at7,/invalid layer metadata: 1 \(4\)/);
  assert.match(layerTool.run({capture,checkZoom:'6'}),/Below declared layer minzoom: 2 \(1, 2\)/);
  assert.match(layerTool.run({capture,checkZoom:'8'}),/Above declared layer maxzoom: 2 \(1, 3\)/);
});
test('tile zoom CSV returns every layer position in input order and explicit whole-check states',async()=>{
  const h='tile_zoom,layer_position,status\r\n';
  const capture=JSON.stringify(await layers({minzoom:5,maxzoom:12,tiles:['https://private.example/{z}'],vector_layers:[
    {id:'private_layer',minzoom:8,maxzoom:12},{maxzoom:5},{minzoom:6,maxzoom:6},{minzoom:6},null
  ]}));
  const csv=layerTool.detailCsv({capture,checkZoom:'6'});
  assert.equal(csv,h+'6,1,below_layer_min\r\n6,2,above_layer_max\r\n6,3,within_declared_limits\r\n6,4,layer_limit_omitted\r\n6,5,invalid_layer_metadata\r\n');
  assert.doesNotMatch(csv,/private_layer|private\.example/);
  assert.equal(layerTool.detailCsv({capture}),h+',,zoom_not_supplied\r\n');
  assert.equal(layerTool.detailCsv({capture,checkZoom:'0'}),h+'0,,outside_tileset_range\r\n');
  assert.equal(layerTool.detailCsv({capture,checkZoom:'13'}),h+'13,,outside_tileset_range\r\n');
  const bad=JSON.stringify(await layers({minzoom:12,maxzoom:5,vector_layers:[{}]}));
  assert.equal(layerTool.detailCsv({capture:bad,checkZoom:'6'}),h+'6,,invalid_tileset_range\r\n');
  for(const checkZoom of ['1e','6.5','31','-1','zoom 6']){
    assert.throws(()=>layerTool.run({capture,checkZoom}),/whole tile zoom/);
    assert.throws(()=>layerTool.detailCsv({capture,checkZoom}),/whole tile zoom/);
  }
});
test('fixture isolates first vector layer; exports only position and fixed code',async()=>{
  const capture=await layerFile(layerTool.fixture);
  assert.equal(layerTool.run({capture}),layerTool.expected);
  assert.equal(layerTool.reviewCsv({capture}),'layer_position,issue\r\n1,layer_above_tileset\r\n');
  assert.doesNotMatch(capture,/fictional_buildings|tiles\.example/);
  const fixed=await layerFile('\uFEFF'+layerTool.repairedFixture.replace(/\n/g,'\r\n'));
  assert.equal(layerTool.isFictionalRun({capture:fixed}),true);
  assert.deepEqual(JSON.parse(fixed).issues,[]);
});
test('downloadable four-layer exercise separates a clean declaration from exclusion at one zoom',async()=>{
  const capture=await layerFile('\uFEFF'+layerTool.probeFixture.replace(/\n/g,'\r\n'));
  assert.equal(layerTool.isFictionalRun({capture}),true);
  const at6=layerTool.run({capture,checkZoom:'6'});
  assert.match(at6,/Findings: 0\./);
  assert.match(at6,/Below declared layer minzoom: 1 \(1\)\.\nAbove declared layer maxzoom: 1 \(2\)\.\nWithin two declared layer limits: 1 \(3\)\.\nNot ruled out; at least one layer limit omitted: 1 \(4\)\./);
  assert.match(layerTool.run({capture,checkZoom:'5'}),/Within two declared layer limits: 1 \(2\)/);
  assert.equal(layerTool.reviewCsv({capture}),'layer_position,issue\r\n');
  const privateInput=await layerFile(layerTool.probeFixture.replace('fictional_at_six','private_layer'));
  assert.equal(layerTool.isFictionalRun({capture:privateInput}),false);
  assert.doesNotMatch(privateInput,/private_layer/);
});
test('partial ranges, zero-width coverage, invalid root, and no overlap are distinct',async()=>{
  const d=await layers({minzoom:5,maxzoom:12,vector_layers:[{minzoom:4,maxzoom:12},{minzoom:14},{maxzoom:4},{minzoom:12,maxzoom:12},{}]});
  assert.deepEqual(d.issues,[[1,'layer_below_tileset'],[2,'layer_starts_after_tileset'],[3,'layer_ends_before_tileset']]);
  assert.equal(d.noLimits,1);
  const bad=await layerFile('{"tilejson":"3.0.0","minzoom":12,"maxzoom":5,"vector_layers":[{"minzoom":8,"maxzoom":7},{"minzoom":null},null]}');
  assert.equal(JSON.parse(bad).comparable,false);
  assert.equal(layerTool.reviewCsv({capture:bad}),'layer_position,issue\r\n,reversed_tileset_range\r\n1,reversed_layer_range\r\n2,invalid_layer_min\r\n3,invalid_layer\r\n');
  await assert.rejects(layerFile('{"tilejson":"3.0.0"}'),/vector_layers array/);
});
