'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm'),fs=require('node:fs');
function get(file,id){
 const scope={TextDecoder,crypto:require('node:crypto').webcrypto};
 vm.runInNewContext(fs.readFileSync(require.resolve('./'+file+'.js'),'utf8'),scope);
 return scope.KitPack.find(t=>t.id===id);
}
test('empty file changes only the count',()=>{
 const t=get('free-archive','bagit-payload-oxum-readback');
 assert.match(t.run(t.quickDemos.missingEmpty),/bytes: matches.\nPayload files: 1 fewer/);
 assert.match(t.run(t.quickDemos.withEmpty),/files: matches.\nChecksum/);
});
test('same length is not identity',async()=>{
 const t=get('free-lfs-artifact','git-lfs-release-artifact-readback');
 const a=Buffer.from(t.fixtureAsset),b=Buffer.from(t.fixtureAltered);
 assert.equal(a.length,b.length);
 assert.equal(a.filter((x,i)=>x!==b[i]).length,1);
 const observed=await t.readLfsArtifact(new Blob([b]));
 assert.equal(observed,t.quickDemos.changedByte.observed);
 assert.match(t.run({observed,expected:t.fixturePointer}),/SHA-256 differs/);
 assert.ok(t.isFictionalRun(t.quickDemos.changedByte));
});
test('data row identifies a missing description even when the other placement is filled',()=>{
 const t=get('commerce','image-alt-backlog'),{onePlacement,bothPlacements}=t.quickDemos;
 assert.match(t.run(bothPlacements),/data row 1\)\nP7: diagram.png \(data row 2/);
 assert.equal(t.run(onePlacement),'P7: diagram.png (data row 1)');
 assert.match(t.run({csv:bothPlacements.csv.replace('no,\n','yes,\n')}),/data row 2/);
 assert.ok(t.isFictionalRun(onePlacement));
});
