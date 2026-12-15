const test=require('node:test'),assert=require('node:assert/strict');
require('./free-unicode-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='utf8-txt-hidden-character-locator');
for(const [hex,column,kind] of [['efbbbf41',1,'leading_bom_review'],['41efbbbf',2,'embedded_feff']]){
 test(kind,()=>{
  const text=Buffer.from(hex,'hex').toString('utf8');
  assert.equal(tool.run({text}),'Selected characters found: 1.\nLine 1, column '+column+': U+FEFF ('+kind+').');
  assert.equal(tool.isFictionalRun({text}),true);
  assert.equal(tool.isFictionalRun({text:text+'B'}),false);
 });
}
test('plain A remains distinct',()=>assert.equal(tool.isFictionalRun({text:'A'}),false));
