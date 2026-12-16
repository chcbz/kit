const test=require('node:test'),assert=require('node:assert/strict');
require('./free-dns-handoff.js');
const tool=KitPack.find(x=>x.id==='dns-soa-serial-rollover-order');
test('two false order comparisons do not imply equality',()=>{
 for(const [id,pattern] of Object.entries({wrapFive:/is newer/,wrapHalf:/order is undefined/,wrapTie:/are equal/,soaBefore:/is newer/,soaHalf:/order is undefined/,soaAfter:/is older/})){
  const input=tool.quickDemos[id];
  assert.match(tool.run(input),pattern);
  assert.equal(tool.isFictionalRun(input),true);
 }
 assert.equal(tool.isFictionalRun({prior:'4294967294',next:'4'}),false);
});
