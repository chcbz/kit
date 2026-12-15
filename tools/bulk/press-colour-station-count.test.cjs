const test=require('node:test');
const assert=require('node:assert/strict');
require('./print.js');
const run=spots=>KitPack.find(x=>x.id==='press-colour-station-count').run({process:'CMYK',spots,available:5});
test('distinguishes exact repeats from names that differ in case',()=>{
 assert.equal(run('Gold\ngold\nGold'),'Process: 4; distinct spot inks: 2\nStations needed: 6\nSingle-pass capacity: short by 1\nConfirm case variants (counted separately): "Gold", "gold"');
 assert.equal(run('Gold\nGold'),'Process: 4; distinct spot inks: 1\nStations needed: 5\nSingle-pass capacity: fits');
});
const press=KitPack.find(x=>x.id==='press-colour-station-count');
test('coating and second white station are independent and do not expose names in CSV',()=>{
 const {whiteOnly,coating,doubleWhite}=press.quickDemos;
 for(const [ticket,count] of [[whiteOnly,5],[coating,6],[doubleWhite,7]]){
  assert(press.isFictionalRun(ticket));
  assert(press.run(ticket).includes('Stations needed: '+count));
 }
 assert.equal(press.reviewCsv(doubleWhite).split('\r\n')[1],'4,2,1,7,5,2,0');
 const privateJob={process:'none',spots:'=internal\n=internal',extra:'=internal\r\n=internal',available:'4'};
 assert.equal(press.reviewCsv(privateJob).split('\r\n')[1],'0,1,2,3,4,0,1');
 assert(!press.isFictionalRun(privateJob));
 assert.doesNotMatch(press.reviewCsv(privateJob),/internal/);
});
test('an extra hit requires an existing exact spot, not a channel or case variant',()=>{
 const x=press.quickDemos.whiteOnly;
 for(const extra of ['opaque white','C','Opaque white\nGold']){
  assert.throws(()=>press.reviewCsv({...x,extra}),/exact name/);
 }
 assert.throws(()=>press.run({...x,extra:'Opaque white\n'.repeat(101)}),/100/);
});
