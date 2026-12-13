'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-mp4-box-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='mp4-tkhd-display-dimension-readback');
const run=(bytes,coded)=>tool.run({bytes,coded});
test('tkhd guide pair, negative fraction and optional comparison',()=>{
 const bytes='07 80 80 00 04 38 00 00';
 assert.equal(run(bytes,'1920,1080'),tool.expected);
 assert.match(run(bytes,'1921,1079'),/width -0\.5, height \+1\.$/);
 assert.match(run('07 80 00 00 04 38 00 00','1920,1080'),/match the supplied coded size\.\nDeclared minus coded: width 0, height 0\.$/);
 assert.doesNotMatch(run(bytes,''),/minus coded/);
});
test('tkhd differences retain 1\/65536 across the coded size range',()=>{
 assert.match(run('00 00 00 01 00 01 00 01','4294967295,1'),/width -4294967294\.9999847412109375, height \+0\.0000152587890625\.$/);
});
