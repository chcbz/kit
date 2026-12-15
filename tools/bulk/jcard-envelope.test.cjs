'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-contact-handoff.js');
const find=id=>KitPack.find(t=>t.id===id);
const group=find('jcard-property-group-placement-review'),version=find('jcard-version-first-property-review');
const rows=[['version',{},'text','4.0'],['fn',{group:'CONTACT'},'text','Pat Example']];
const card=['vcard',rows],entity={objectClassName:'entity',vcardArray:card};
const groups=x=>group.run({rows:JSON.stringify(x)});
const versions=x=>version.run({data:JSON.stringify(x)});
test('accept upper-case group value, not upper-case parameter name; support one envelope or entity',()=>{
 for(const x of [rows,card,entity])assert.equal(groups(x),'Findings: 0.');
 for(const x of [card,entity])assert.equal(versions(x),'Property rows: 2.\nFindings: 0.');
 assert.throws(()=>versions(rows),/envelope/);
 assert.match(group.run(group.quickDemos.capital),/Property 3.*lowercase/);
 assert.equal(group.run(group.quickDemos.lower),'Findings: 0.');
});
test('no overwrite suggestion for conflicting group keys, mixed case or prefixes',()=>{
 for(const params of [{Group:'other'},{group:'other'},{GROUP:'other',group:'item1'}]){
   const result=groups([['item1.tel',params,'text','private']]);
   assert.match(result,/prefixes/);assert.doesNotMatch(result,/use name|private|other/);
 }
 assert.match(groups([['fn',{group:'x',Group:'y'},'text','Pat']]),/multiple spellings/);
});
test('do not guess nested contacts or accept a property list inside vcardArray',()=>{
 for(const bad of [{entities:[entity]},{vcardArray:rows},{...entity,objectClassName:'domain'},[card,card],{vcardArray:null},['vcard',rows,rows],['vcard',Array(1001).fill(rows[0])]]){
  assert.throws(()=>groups(bad));assert.throws(()=>versions(bad));
 }
 assert.throws(()=>groups([['fn',null,'text','Pat']]),/parameter/);
 assert.match(versions({...entity,entities:[{vcardArray:['vcard',[]]}]}),/rows: 2/);
});
test('sample cards remain examples, not customer runs',()=>{
 for(const tool of [group,version])for(const demo of Object.values(tool.quickDemos))assert(tool.isFictionalRun(demo));
 assert.match(version.run(version.quickDemos.late),/first property/);
 assert.match(version.run(version.quickDemos.duplicate),/found 2/);
 assert.match(version.run(version.quickDemos.first),/Findings: 0/);
});
