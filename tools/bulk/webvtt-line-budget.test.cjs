'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-stream-delivery.js');
const t=KitPack.find(t=>t.id==='webvtt-cue-written-line-budget');
const input=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
const header='timing_line,payload_line,issue\r\n';
test('caption fixture distinguishes a three-line cue from a long line and the reflow passes',()=>{
 assert.equal(t.run(input),t.expected);
 assert.equal(t.reviewCsv(input),header+'3,,line_limit\r\n8,9,width_limit\r\n');
 assert.equal(t.reviewCsv({...input,source:t.repairedFixture}),header);
 assert.equal(t.isFictionalRun({source:t.repairedFixture.replace(/\n/g,'\r\n')+'\r\n'}),true);
});
test('code points count once with nested basic markup, timestamp tags and standard escapes',()=>{
 const source='\uFEFFWEBVTT\r\n\r\nNOTE ignore this\r\n\r\nprivate-id\r\n00:00.000 --> 00:02.000\r\n<v Private><c.strong>猫𠮷&amp;</c><00:01.000></v>';
 assert.equal(t.reviewCsv({...input,source,maxChars:'3'}),header);
 assert.equal(t.reviewCsv({...input,source,maxChars:'2'}),header+'6,7,width_limit\r\n');
 assert.doesNotMatch(t.run({...input,source,maxChars:'2'}),/Private|private-id|𠮷|猫/);
 const direction=source.replace('猫𠮷&amp;','A&lrm;');
 assert.equal(t.reviewCsv({...input,source:direction,maxChars:'1'}),t.reviewCsv({...input,source:direction.replace('&lrm;','\u200e'),maxChars:'1'}));
});
test('ruby is unmeasured, raw arrows do not become plausible counts, invalid options fail',()=>{
 const source='WEBVTT\n\n00:00.000 --> 00:01.000\n<ruby>A<rt>B</rt></ruby>\n\n00:01.000 --> 00:02.000\nA\n00:02.000 --> 00:03.000\nB';
 assert.match(t.run({...input,source}),/line counts checked: 1; widths checked: 0/);
 assert.equal(t.reviewCsv({...input,source}),header+'3,,unsupported_markup\r\n6,,raw_arrow\r\n');
 assert.throws(()=>t.run({...input,maxLines:'0'}),/whole number/);
 assert.throws(()=>t.run({...input,source:'invalid'}),/valid WEBVTT header/);
});
