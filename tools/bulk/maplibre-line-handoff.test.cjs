'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-maplibre-line-handoff.js');
const [tool]=KitPack,check=style=>tool.reviewCsv({style:JSON.stringify(style)});
test('one change clears the sample; whitespace and BOM do not count as real usage',()=>{
  assert.equal(tool.run({style:tool.fixture}),tool.expected);
  assert.equal(tool.reviewCsv({style:tool.fixture}),'style_layer_position,issue\r\n1,metrics_not_enabled\r\n');
  assert.match(tool.run({style:tool.repairedFixture}),/Findings: 0/);
  for(const style of [tool.fixture,tool.repairedFixture])
    assert.ok(tool.isFictionalRun({style:'\uFEFF'+JSON.stringify(JSON.parse(style))}));
});
test('reports full layer positions, declaration conflicts and exact boolean requirement',()=>{
  const s=JSON.parse(tool.fixture),layer=s.layers[0];
  s.sources.route.lineMetrics='true';
  s.sources.tiles={type:'vector',url:'https://private.example/internal'};
  s.layers=[{type:'background'},layer,{...layer,source:'tiles',paint:{...layer.paint,'line-dasharray':[1,2],'line-pattern':'PRIVATE'}},{...layer,source:'toString'}];
  assert.equal(check(s),'style_layer_position,issue\r\n2,metrics_not_enabled\r\n3,source_not_geojson\r\n3,dash_declared\r\n3,pattern_declared\r\n4,source_unresolved\r\n');
  assert.doesNotMatch(tool.run({style:JSON.stringify(s)}),/private\.example|PRIVATE|toString/);
});
test('no gradient is explicit; non-style documents and oversized inputs are rejected',()=>{
  const s=JSON.parse(tool.fixture);s.layers[0].paint={};
  assert.match(tool.run({style:JSON.stringify(s)}),/No explicit line-gradient/);
  assert.throws(()=>tool.run({style:'{"tilejson":"3.0.0"}'}),/style v8/);
  assert.throws(()=>tool.run({style:' '.repeat(160001)}),/160,000/);
  s.layers=Array(2001).fill({type:'background'});
  assert.throws(()=>check(s),/2,000 layers/);
});

test('guide controls distinguish a same-layer dash from a sibling and exclude sample runs',()=>{
  const fs=require('node:fs'),path=require('node:path');
  for(const mode of ['same','removed','separate']){
    const file=path.join(__dirname,'../../public/collections/print/gradient-dash-'+mode+'.json');
    const style=fs.readFileSync(file,'utf8');
    assert.equal(tool.isFictionalRun({style}),true);
    const parsed=JSON.parse(style);
    assert.equal(check(parsed),'style_layer_position,issue\r\n'+(mode==='same'?'2,dash_declared\r\n':''));
    parsed.sources.route.data.coordinates[1]=[3,4];
    assert.equal(tool.isFictionalRun({style:JSON.stringify(parsed)}),false);
  }
});
