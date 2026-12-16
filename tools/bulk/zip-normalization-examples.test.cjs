'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx={TextEncoder,TextDecoder};
vm.runInNewContext(fs.readFileSync(require.resolve('./free-zip-handoff.js'),'utf8'),ctx);
const t=ctx.KitPack.find(t=>t.id==='zip-delivery-case-collision-review');
test('Unicode comparisons distinguish NFC from compatibility and retain full paths',()=>{
 const {accentPair,eastAsianPairs,separateFolders}=t.quickDemos;
 for(const data of Object.values(t.quickDemos)){
  assert(t.isFictionalRun(data));
  assert(t.isFictionalField('entries',data.entries));
  assert(!t.isFictionalRun({...data,target:'user.csv'}));
  assert.equal(data.expectedPaths+data.target,'');
  assert.doesNotMatch(t.reviewCsv(data),/\.txt|\.csv|café|한|バ/);
 }
 assert.match(t.run(accentPair),/path part 2 \(Unicode NFC\)/);
 assert.match(t.run(separateFolders),/Findings: 0\./);
 assert.match(t.run(eastAsianPairs),/Findings: 2\.\narchive line 2 vs archive line 1:[^\n]+\narchive line 5 vs archive line 4:/);
});

test('Windows example separates a leaf name from a parent directory',()=>{
 const {windowsParts,renamedParts}=t.quickDemos;
 assert.match(t.run(windowsParts),/Findings: 2\.\narchive line 1 path part 2: reserved Windows device name\.\narchive line 2 path part 1: reserved Windows device name\./);
 assert.match(t.run(renamedParts),/Findings: 0\./);
 assert.doesNotMatch(t.reviewCsv(windowsParts),/NUL|COM1|front|photos/);
});
