'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-style-layer-handoff.js');
const [tool]=KitPack;
const sample=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
const real=()=>({style:JSON.stringify({version:8,sources:{real:{type:'vector'},raster:{type:'raster'}},layers:[{source:'raster'},{source:'real','source-layer':'Roads'},{source:'real'},{source:'real','source-layer':'roads'}]}),metadata:'{"tilejson":"3.0.0","vector_layers":[{"id":"roads"}]}',source:'real'});
test('both worked styles share one metadata response; export omits names and URLs',()=>{
  assert.equal(tool.run(sample),tool.expected);
  const csv=tool.reviewCsv(sample);
  assert.equal(csv,'style_layer_position,issue\r\n2,source_layer_not_advertised\r\n');
  assert.doesNotMatch(tool.run(sample),/fictional_|example\.invalid/);
  const fixed={...sample,style:'\uFEFF'+tool.repairedFixture.replace(/\n/g,'\r\n')};
  assert.match(tool.run(fixed),/Findings: 0/);
  assert.equal(tool.isFictionalRun(fixed),true);
});
test('case-sensitive references, unrelated sources and missing names remain distinct',()=>{
  const input=real();
  assert.match(tool.run(input),/selected source: 3\. Other style layers skipped: 1\. Findings: 2/);
  assert.equal(tool.reviewCsv(input),'style_layer_position,issue\r\n2,source_layer_not_advertised\r\n3,missing_usable_source_layer\r\n');
  assert.throws(()=>tool.run({...input,source:'raster'}),/exact vector source key/);
  assert.throws(()=>tool.run({...input,source:'toString'}),/exact vector source key/);
  assert.throws(()=>tool.run({...input,metadata:sample.metadata}),/Do not mix/);
  assert.throws(()=>tool.run({...input,metadata:input.metadata.replace('{"id":"roads"}','{"id":"roads"},{"id":"roads"}')}),/repeats an earlier id/);
});
test('refuses overlays inherited from imports and source selections with no consumers',()=>{
  const input=real(),s=JSON.parse(input.style);
  s.imports=[];
  assert.throws(()=>tool.run({...input,style:JSON.stringify(s)}),/without imports/);
  delete s.imports;s.layers=[{type:'background'}];
  assert.throws(()=>tool.run({...input,style:JSON.stringify(s)}),/Nothing was compared/);
});
