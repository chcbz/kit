'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('./free-csv-delivery-handoff.js'),'utf8');
const {roundtripRuntimes}=require('../../ops/csv-header-runtime.cjs');
const load=js=>vm.runInNewContext(js+';KitPack',{TextEncoder,TextDecoder,URL});
const pack=load(source);
for(const id of ['csv-logical-record-width-review','csv-repeated-header-row-review','csv-record-terminator-review']){
 test(id+': the small runtime preserves report, CSV, positions and errors',()=>{
  const full=pack.find(t=>t.id===id);
  const runtime=roundtripRuntimes[id][1](source);
  const projected=load(runtime);
  assert.equal(projected.length,1);
  const [small]=projected;
  assert.equal(small.id,id);
  const baseline=Object.fromEntries(full.fields.map(([key,,value])=>[key,value]));
  const examples=[baseline,...Object.values(full.quickDemos||{})];
  const cases=[...examples,{...baseline,data:'a,b\n"incomplete,b'},
   {...baseline,data:'a,b\r\n"a\nb",c\n\na,b\rb,a\n'},
   {...baseline,delimiter:'tab',data:'a\tb\r\n1\t"x\ty"\r\nb\ta'},
   {...baseline,data:'x'.repeat(140001)}];
  for(const input of cases){
   for(const method of ['run','reviewCsv','isFictionalRun','runWithLocalPositions']){
    if(!full[method])continue;
    let expected;
    try{expected=full[method](input);}catch(e){
     assert.throws(()=>small[method](input),err=>err.message===e.message);continue;
    }
    assert.equal(JSON.stringify(small[method](input)),JSON.stringify(expected));
   }
  }
 });
}
