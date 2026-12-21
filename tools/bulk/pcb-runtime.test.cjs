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

test('split front and back placements retain separate physical line numbers',()=>{
 const id='pcb-bom-placement-designator-check';
 for(const code of [source,pcbRuntimes[id][1](source)]){
  const t=load(code).find(x=>x.id===id);
  const header='Ref,Val,Package,PosX,PosY,Rot,Side\n';
  const input={bom:'designators\tintent\nR1,R2\tFIT\nC1\tDNP',
   placement:header+'R1,"long\nlabel",P,10,20,0,top\n',
   second:header+'R2,demo,P,10,20,0,bottom\n'};
  t.validateCsvFile('second',input.second);
  assert.match(t.run({...input,second:''}),/R2: marked FIT but missing/);
  assert.match(t.run(input),/Findings: 0$/);
  const bad={...input,second:input.second+'C1,demo,P,3,2,0,bottom\nR1,demo,P,4,8,0,bottom\n'};
  assert.equal(t.detailCsv(bad),'bom_tsv_lines,placement_A_csv_start_lines,placement_B_csv_start_lines,issue_code\r\n3,,3,dnp_in_placement\r\n2,2,4,repeated_placement\r\n');
  assert.match(t.reviewCsv(bad),/A:2, B:4/);
  assert.match(t.run({...input,second:t.kicadPosFixture()}),/A:2, B:6/);
  assert.throws(()=>t.run({...input,second:'bad header'}),/header/);
  assert.throws(()=>t.run({...input,second:' '}),/header/);
  assert.throws(()=>t.run({...input,second:header+'R2,demo,P,3,2,0,bottom\n'.repeat(2000)}),/combined/);
 }
});
