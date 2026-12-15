'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./free-podcast-transcript.js');
const rss=KitPack[0];
require('./free-podcast-transcript-json.js');
const json=KitPack[0];
test('report conflicting types on both declarations, not negotiated parameters or language alternatives',()=>{
 const x=rss.quickDemos.sharedAddress;
 a.equal(rss.reviewCsv(x),'item_position,transcript_position,issue\r\n1,1,conflicting_media_types\r\n1,2,conflicting_media_types\r\n');
 a.doesNotMatch(rss.run(x),/example.invalid/);
 for(const y of [rss.quickDemos.separateFiles,{src:x.src.replace('application/json','TEXT/VTT; charset=utf-8')}])a.match(rss.run(y),/Findings: 0/);
 a.match(rss.reviewCsv(rss.quickDemos.repeatedTag),/1,2,repeated_declaration/);
 const [h,l,it]=x.src.split('\n'),[one,two]=JSON.parse(it);
 a.match(rss.run({src:[h,l,JSON.stringify([one]),JSON.stringify([two])].join('\n')}),/Findings: 0/);
});
test('distinguish a crossing segment from two issues on one late segment',()=>{
 const {shortEdit,fullEdit,openEdit}=json.quickDemos;
 a.match(json.run(shortEdit),/Timing findings: 3.*\nStarts before.*positions: 2\.\nStarts after.*positions: 3\./);
 a.equal(json.reviewCsv(shortEdit),'segment_position,earlier_position,issue\r\n2,,end_after_audio\r\n3,,start_after_audio\r\n3,,end_after_audio\r\n');
 a.match(json.run(fullEdit),/Timing findings: 0/);
 a.match(json.run(openEdit),/No end was inferred/);
 a.doesNotMatch(json.run({...shortEdit,duration:'8'}),/Starts before|Starts after/);
 a.doesNotMatch(json.run({...shortEdit,duration:''}),/after the cut|Fictional/);
 for(const t of [json,rss])for(const x of Object.values(t.quickDemos))a.ok(t.isFictionalRun(x));
});
