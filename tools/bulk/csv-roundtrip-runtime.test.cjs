'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {gzipSync}=require('node:zlib');
const {roundtripRuntimes}=require('../../ops/csv-header-runtime.cjs');
const source=fs.readFileSync(path.join(__dirname,'free-csv-delivery-handoff.js'),'utf8');
const full={};
vm.runInNewContext(source,full);
function outcome(t,input){
  try{
    return JSON.stringify([t.run(input),t.reviewCsv(input),t.isFictionalRun(input),t.sharedHeadings?.(input)]);
  }catch(e){return e.name+': '+e.message;}
}
for(const [id,[,project]] of Object.entries(roundtripRuntimes)){
  test(id+' ships one tool and preserves comparison, export and sample behavior',()=>{
    const original=full.KitPack.find(t=>t.id===id);
    const code=project(source),scope={};
    vm.runInNewContext(code,scope);
    assert.equal(scope.KitPack.length,1);
    const [tool]=scope.KitPack;
    assert.equal(JSON.stringify(tool),JSON.stringify(original));
    assert.ok(gzipSync(code).length<gzipSync(source).length/10);
    const sample=Object.fromEntries(original.fields.map(([key,,value])=>[key,value]));
    const variants=[{},...Object.values(original.quickDemos||{})];
    if(original.privatePayoutTsv){
      for(const report of [original.cleanPayoutSample,original.channelPayoutSample]){
        const input={...sample,report};
        assert.equal(tool.privatePayoutTsv(input),original.privatePayoutTsv(input));
        variants.push({report});
      }
    }
    if(id==='ifc-revision-globalid-inventory-review'){
      const stable=sample.before.replace('A,IfcWall','K,IfcWall');
      variants.push({before:stable,after:stable});
      assert.throws(()=>tool.validateCsvFile('before',sample.before.replace(/0{21}1/,'12345678-1234-1234-1234-123456789abc')),/UUID/);
    }
    if(original.repairedFixture)variants.push({after:original.repairedFixture});
    if(original.collisionFixtures){
      const [before,after]=original.collisionFixtures;
      variants.push({before,after},{before:'row,id\nk,0005',after:'id;row\n5;k',key:'row',code:'id',afterDelimiter:'semicolon'});
    }
    for(const data of variants){
      const input={...sample,...data};
      assert.equal(tool.run(input),original.run(input));
      assert.equal(tool.reviewCsv(input),original.reviewCsv(input));
      assert.equal(tool.isFictionalRun(input),original.isFictionalRun(input));
      assert.equal(outcome(tool,input),outcome(original,input));
    }
    for(const data of [{delimiter:'invalid'},{before:'"open'},{key:''},{after:'row_key,wrong\n1,2'}]){
      const input={...sample,...data};
      assert.equal(outcome(tool,input),outcome(original,input));
    }
  });
}
