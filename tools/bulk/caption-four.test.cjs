'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./free-srt-page-boundary.js');
const [pages]=KitPack;
require('./free-srt-alignment-marker.js');
const [ass]=KitPack;
require('./exp-media.js');
const sdh=KitPack.find(t=>t.id==='sdh-voiceover-marker-review');
require('./free-stream-delivery.js');
const width=KitPack.find(t=>t.id==='webvtt-cue-written-line-budget');
test('reset without overlap, touching and a later crossing report physical lines',()=>{
 const x=pages.quickDemos.pageReversed;
 a.match(pages.run(x),/no cue intervals overlap/);
 a.doesNotMatch(pages.reviewCsv(x),/cross_page_overlap/);
 const longer=x.next+'\n\n3\n00:00:04,000 --> 00:00:10,000\nPrivate';
 a.doesNotMatch(pages.reviewCsv({...x,next:longer}),/cross_page_overlap/);
 a.match(pages.reviewCsv({...x,next:longer.replace('10,000','10,001')}),/2,6,cross_page_overlap/);
});
test('export every alignment block beyond the display cap, never dialogue',()=>{
 const srt='1\n00:00:00,000 --> 00:00:01,000\n'+'{\\an9}'.repeat(81)+'Private{\\an8\\i1}';
 a.match(ass.run({srt}),/first 80/);
 const csv=ass.reviewCsv({srt});
 a.equal(csv.trim().split('\n').length,83);
 a.match(csv,/1,3,an9\r\n1,3,combined_or_unsupported\r\n$/);
 a.doesNotMatch(csv,/Private/);
});
test('speaker list optional; file checker rejects malformed input',()=>{
 a.match(sdh.run(sdh.quickDemos.soundOnly),/Cues to review: 2\nSpeaker matching off/);
 a.match(sdh.run(sdh.quickDemos.withSpeaker),/Cues to review: 3/);
 a.throws(()=>sdh.validateFile('src','invalid'));
});
test('only the unsupported line is skipped',()=>{
 a.equal(width.reviewCsv(width.quickDemos.mixedWidth),'timing_line,payload_line,issue\r\n3,4,unsupported_line\r\n3,5,width_limit\r\n');
 a.doesNotMatch(width.reviewCsv(width.quickDemos.withinWidth),/width_limit/);
});
test('exclude normalized demos',()=>{
 for(const tool of [pages,ass,sdh,width])for(const item of Object.values(tool.quickDemos))
   a.ok(tool.isFictionalRun(item));
});
