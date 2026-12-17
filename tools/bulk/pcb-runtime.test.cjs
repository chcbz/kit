'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),{gzipSync}=require('node:zlib');
const {pcbRuntimes}=require('../../ops/project-runtime.cjs');
const source=fs.readFileSync(__dirname+'/exp-commerce.js','utf8');
const load=code=>vm.runInNewContext(code+'\nKitPack',{});
for(const [id,[slug,project]] of Object.entries(pcbRuntimes)){
 test(slug+' standalone: fixtures, imports, validation and exports match full pack',()=>{
  const full=load(source).find(t=>t.id===id),code=project(source),list=load(code),t=list[0];
  assert.equal(list.length,1);
  assert.equal(JSON.stringify(t),JSON.stringify(full));
  assert(gzipSync(code).length<7000);
  const sample=Object.fromEntries(full.fields.map(([k,,v])=>[k,v]));
  const cases=[sample];
  if(slug==='pcb-bom'){
   for(const bom of [full.kicadBomFixture(),full.kicadGroupedFixture(),'Comment,Designator,Footprint,LCSC Part #\nTest,R1,part,123']){
    for(const placement of [full.kicadMembershipFixture(),full.kicadPosFixture()]){
     t.validateCsvFile('bom',bom);t.validateCsvFile('placement',placement);
     cases.push({bom,placement});
    }
   }
   cases.push({...sample,placement:'designator\nr1\nC1\nR2\nR2'});
   assert.throws(()=>t.run({...sample,bom:'Refs,Value,Footprint,Qty,DNP\nR1,a,b,2,'}),/Qty/);
  }else{
   const input={...sample};
   for(const key of ['plan','observed']){
    input[key]=full.kicadFixture(key);
    t.validateCsvFile(key,input[key]);
    assert.equal(t.normalizeExample(key,input[key]),t.normalizeExample(key,sample[key]));
   }
   cases.push(input,{...input,xy:'0.15',angle:'180'},{...input,observed:input.plan});
   assert.throws(()=>t.run({...input,angle:'181'}),/angle tolerance/);
  }
  for(const values of cases){
   for(const key of ['run','reviewCsv','detailCsv','isFictionalRun']){
    if(full[key])assert.equal(t[key](values),full[key](values),key);
   }
  }
 });
}

test('three placements can hide a missing FIT and an unexpected DNP',()=>{
  const id='pcb-bom-placement-designator-check';
  const read=file=>fs.readFileSync(__dirname+'/../../'+file,'utf8').replace(/\r\n/g,'\n');
  const bom=read('docs/pcb-placement/grouped-bom.csv');
  const fixture=key=>read('public/collections/commerce/fictional-cpl-'+key+'.csv');
  const swap=fixture('swap'),control=fixture('control'),answer=fixture('expected');
  assert.equal(swap.replace('\nC1,','\nR3,'),control);
  assert.equal(control.trim().split('\n').length,4);
  assert.match(control,/,180\n/);
  for(const code of [source,pcbRuntimes[id][1](source)]){
    const tool=load(code).find(t=>t.id===id);
    assert.equal(bom,tool.kicadGroupedFixture().replace(/\r\n/g,'\n'));
    tool.validateCsvFile('bom',bom);
    for(const placement of [swap,control]){
      const input={bom,placement};
      tool.validateCsvFile('placement',placement);
      assert.equal(tool.isFictionalRun(input),true);
      assert.equal(tool.detailCsv(input).replace(/\r\n/g,'\n'),
        placement===swap?answer:answer.split('\n')[0]+'\n');
      assert.match(tool.run(input),placement===swap?/Findings: 2\nR3: .*\nC1: /:/Findings: 0$/);
    }
    assert.match(tool.run({bom,placement:control.replace(',180\n',',90\n')}),/Findings: 0$/);
  }
});
