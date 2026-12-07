'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-srt-import-signature.js');
const [t]=globalThis.KitPack;
const first='00:00:01,000 --> 00:00:02,000',next='00:00:03,000 --> 00:00:04,000';
const csv=srt=>t.reviewCsv({srt});
const header='source_line,issue\r\n';
test('worked example and clean control are distinct and remain excluded',()=>{
 const srt=t.fields[0][2];assert.equal(t.run({srt}),t.expected);
 assert.equal(csv(srt),header+'1,leading_text_before_first_header\r\n2,missing_number\r\n9,number_not_consecutive\r\n');
 assert.equal(csv(t.control),header);
 assert.ok(t.isFictionalRun({srt:'\uFEFF'+srt.replace(/\n/g,'\r\n')+'\r\n'}));
});
test('wholly unnumbered blocks and preamble use original physical positions',()=>{
 assert.equal(csv('\uFEFF\r\n Preamble\r\n\r\n'+first+'\r\nOne\r\n\r\n'+next+'\r\nTwo'),header+'2,leading_text_before_first_header\r\n4,missing_number\r\n7,missing_number\r\n');
 assert.equal(csv('0\n'+first+'\nOne\n\n2\n'+next+'\nTwo'),header+'1,first_number_not_one\r\n5,number_not_consecutive\r\n');
});
test('numeric dialogue is not a cue number; inline timing only marks ambiguity',()=>{
 assert.equal(csv('1\n'+first+'\n1984\n\n2\n'+next+'\n42'),header);
 assert.equal(csv('1\n'+first+'\n1984\n'+next+'\n42'),header+'4,timing_inside_body\r\n');
 assert.equal(csv('1\n'+first+'\nOne\n\nUnsupported block\n\n8\n'+next+'\nEight'),header+'5,unrecognized_block\r\n');
});
test('unsupported formats fail instead of issuing an empty clearance report',()=>{
 for(const srt of ['WEBVTT\n\n'+first+'\nOne','[Script Info]\n'+first,'Not subtitles','\0'+first])assert.throws(()=>csv(srt));
});
