'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const tool=(file,id)=>vm.runInNewContext(fs.readFileSync(path.join(__dirname,file),'utf8')+'\nglobalThis.KitPack',{URL}).find(t=>t.id===id);
test('the music overlap demo and worked log are not real tool runs',()=>{
 const t=tool('media.js','music-usage-cue-sheet');
 const src=t.quickDemos.cueOverlap.src;
 assert.equal(t.isFictionalRun({src}),true);
 assert.equal(t.isFictionalRun({src:t.fields[0][2].replace('\n','\r\n\r\n')}),true);
 assert.equal(t.isFictionalRun({src:src.replace('0:50','0:51')}),false);
});
test('corrected podcast guide input is fictional; changing an episode is not',()=>{
 const t=tool('free-delivery.js','podcast-rss-duplicate-enclosure-urls');
 const fixture=fs.readFileSync(path.resolve(__dirname,'../../public/collections/media/fictional-podcast-enclosures-corrected.rss'),'utf8');
 const src=[...fixture.matchAll(/<enclosure url="([^"]+)"/g)].map(m=>m[1]).join('\r\n');
 assert.equal(t.isFictionalRun({src}),true);
 assert.equal(t.isFictionalRun({src:src.replace('ep-003','ep-004')}),false);
});
