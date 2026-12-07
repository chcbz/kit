'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='bug-report-evidence-handoff-review');
const [data,names,fixed,complete]=t.bugFixtures, head='issue_record,first_line,last_line,issue\r\n';
test('independent folder listing exposes missing recording and skipped step',()=>{
 a.equal(t.run({data,names}),t.expected);
 a.equal(t.reviewCsv({data,names}),head+'2,4,5,steps_not_numbered_in_order\r\n2,4,5,recording_not_listed\r\n');
 a.equal(t.reviewCsv({data:fixed,names:complete}),head);
});
test('filenames match exactly, quoted punctuation works, and no filenames enter the report',()=>{
 const data='\uFEFFrecording,screenshot,steps\r\n"clip,private.MOV",proof.PNG,"1) First\r\n\r\n2. Next"';
 a.equal(t.reviewCsv({data,names:'proof.PNG\nclip,private.MOV'}),head);
 const mismatch=t.reviewCsv({data,names:'proof.png\nclip,private.MOV'});
 a.equal(mismatch,head+'1,2,4,screenshot_case_only_mismatch\r\n');
 a.doesNotMatch(mismatch,/private|proof/);
});
test('case-only hints never accept a missing exact name or guess among variants',()=>{
 const data='steps,screenshot,recording\r\n1. Go,Proof.png,clip.mov\r\n1. Next,RÉSUMÉ.png,match.mov';
 const names='proof.png\nPROOF.PNG\nCLIP.MOV\nrésumé.png\nmatch.mov\nMATCH.MOV';
 a.equal(t.reviewCsv({data,names}),head+
  '1,2,2,screenshot_case_only_ambiguous\r\n1,2,2,recording_case_only_mismatch\r\n2,3,3,screenshot_not_listed\r\n');
 const fixed=data.replace('Proof.png,clip.mov','proof.png,CLIP.MOV').replace('RÉSUMÉ.png','résumé.png');
 a.equal(t.reviewCsv({data:fixed,names}),head);
});
test('missing references and unsafe reference shapes are separate findings',()=>{
 const data='steps,screenshot,recording\n,,\n1. Go,sub/proof.png,https://files.invalid/video.mp4';
 a.equal(t.reviewCsv({data,names:'proof.png'}),head+'1,2,2,steps_missing\r\n1,2,2,screenshot_reference_missing\r\n1,2,2,recording_reference_missing\r\n2,3,3,screenshot_invalid_name\r\n2,3,3,recording_invalid_name\r\n');
});
test('optional recording suppresses only blank video references; explicit references still count',()=>{
 const {data,names,recordingPolicy}=t.quickDemos.bugMobile;
 a.equal(t.reviewCsv({data,names,recordingPolicy}),head+'2,3,3,screenshot_not_listed\r\n');
 a.equal(t.reviewCsv({data,names}),head+'1,2,2,recording_reference_missing\r\n2,3,3,screenshot_not_listed\r\n2,3,3,recording_reference_missing\r\n');
 const invalid='steps,screenshot,recording\n1. Go,mobile-menu.png,/private/test.mp4\n1. Next,mobile-menu.png,clip.mov';
 a.equal(t.reviewCsv({data:invalid,names,recordingPolicy}),head+'1,2,2,recording_invalid_name\r\n2,3,3,recording_not_listed\r\n');
 a.throws(()=>t.reviewCsv({data,names,recordingPolicy:'anything'}),/Choose whether/);
 a.ok(t.isFictionalRun({data,names}));
});
test('rejects malformed tables and ambiguous inventories',()=>{
 for(const [bad,m] of [['steps,steps,recording\n1. Go,,',/headings/],['steps,screenshot,recording\n1. Go,',/three cells/],['steps,screenshot,recording\n"not closed,,',/not closed/]])
  a.throws(()=>t.reviewCsv({data:bad,names}),m);
 for(const [bad,m] of [['proof.png\nproof.png',/repeated/],['C:\\temp\\proof.png',/basename/],['',/nonempty/]])
  a.throws(()=>t.reviewCsv({data,names:bad}),m);
 a.ok(t.isFictionalRun({data:'\uFEFF'+data.replaceAll('\n','\r\n')+'\r\n',names:complete}));
 a.ok(!t.isFictionalRun({data,names:names+'\nlocal-proof.webp'}));
});
test('attachment picker receives only validated names and never splits a filename into rows',()=>{
 a.equal(t.basenameSelection(['Proof, 1.PNG','録画.mov']),'Proof, 1.PNG\n録画.mov');
 a.throws(()=>t.basenameSelection(['one.png\ntwo.mov']),/Attachment 1/);
 a.throws(()=>t.basenameSelection(['one.png\r']),/Attachment 1/);
 a.throws(()=>t.basenameSelection(['dup.png','dup.png']),/repeated exact name/);
 a.throws(()=>t.basenameSelection([]),/nonempty/);
});
