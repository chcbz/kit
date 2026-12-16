'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./free-release-handoff.js');
const t=KitPack.find(x=>x.id==='semver-release-precedence-readback');
test('the first unequal identifier decides; build metadata never breaks a tie',()=>{
 for(const [key,order,reason] of [['numericRC','lower','identifier 2'],['joinedRC','higher','ASCII'],['largeRC','lower','whole numbers'],['buildTie','equal','Only the build']]){
   const x=t.quickDemos[key],out=t.run(x);
   a.ok(out.includes(order+' precedence.')&&out.includes(reason));
   a.ok(t.isFictionalRun(x));
   a.ok(!t.isFictionalRun({...x,left:'1.2.3'}));
 }
});
test('SemVer specification ordering in both directions and on the diagonal',()=>{
 const versions=['1.0.0-alpha','1.0.0-alpha.1','1.0.0-alpha.beta','1.0.0-beta','1.0.0-beta.2','1.0.0-beta.11','1.0.0-rc.1','1.0.0','1.0.1','1.2.0','2.0.0'];
 for(const [i,left] of versions.entries())for(const [j,right] of versions.entries()){
   a.ok(t.run({left,right}).includes((i===j?'equal':i<j?'lower':'higher')+' precedence.'));
 }
 a.match(t.run({left:'2.3.4+001',right:'2.3.4'}),/Only the build/);
 a.match(t.run({left:'2.3.4',right:'2.3.4'}),/labels match/);
 a.throws(()=>t.run({left:'1.2.3-01',right:'1.2.3'}),/leading zeros/);
});
