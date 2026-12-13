'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
function get(stem,id){
 require('./'+stem+'.js');
 const t=globalThis.KitPack.find(x=>x.id===id);
 return [t,Object.fromEntries(t.fields.map(([key,,value])=>[key,value]))];
}
function verify(t,mixed,changed){
 assert.equal(t.isFictionalRun(mixed),true);
 assert.match(t.run(mixed),/^Mixed examples:/);
 for(const edit of changed){
  const custom={...mixed,...edit};
  assert.equal(t.isFictionalRun(custom),false);
  assert.doesNotMatch(t.run(custom),/Mixed examples:/);
 }
}
test('An M4B file with the other sample duration is not a measured handoff',()=>{
 const [t,defaults]=get('exp-media','ffprobe-chapter-boundary-audit');
 for(const {src} of Object.values(t.quickDemos)){
  const changed=JSON.parse(src);
  changed.chapters[0].end=1249;
  verify(t,{...defaults,src},[{duration:'42.243'},{src:JSON.stringify(changed)}]);
 }
});
test('A Bagisto mapping on the default exercise header is a mixed example only with matching settings',()=>{
 const [t,defaults]=get('free-csv-delivery-handoff','csv-saved-mapping-header-review');
 verify(t,{...defaults,mapping:t.bagistoDemo.mapping},[
  {data:'sku,custom_title,type'},{required:'sku'},{targets:'["sku","type"]'}
 ]);
});
test('A different QName or set of bindings is not the mixed namespace example',()=>{
 const [t,defaults]=get('free-xml-schema-handoff','xml-namespace-expanded-name-readback');
 verify(t,{...defaults,bind:t.qnameScopeSample.bind},[
  {kind:'element'},{name:'custom'},{bind:'[{"p":"urn:custom"}]'}
 ]);
});
