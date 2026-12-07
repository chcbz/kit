'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./media.js');
const tool=KitPack.find(x=>x.id==='lyric-lrc-subtitles');
test('mixed timestamp precision and exact final milliseconds survive SRT export',()=>{
 assert.equal(tool.run({src:'\uFEFF[00:01.25]Café\r\n\r\n[00:03.125]再见',end:'5.375'}),
  '1\n00:00:01,250 --> 00:00:03,125\nCafé\n\n2\n00:00:03,125 --> 00:00:05,375\n再见');
});
test('elapsed clock and decimal seconds produce identical milliseconds with no float rounding',()=>{
 const src='[00:01.25]Café\n[00:03.125]再见';
 assert.equal(tool.run({src,end:'00:05.375'}),tool.run({src,end:'5.375'}));
 assert.equal(tool.run({src,end:'00:00:05.375'}),tool.run({src,end:'5.375'}));
 assert.equal(tool.normalizeExample('end','01:21:08.02'),4868020);
 assert.throws(()=>tool.run({src,end:'00:01:09:12'}),/Track end: enter elapsed/);
 assert.throws(()=>tool.run({src,end:'01:60.25'}),/Track end: enter elapsed/);
});
test('reports original line numbers for unsupported and descending timestamps',()=>{
 for(const bad of ['[custom:Test]','[00:01.250][00:02.50]Repeated','[00:01.250]<00:01.500>word']){
  assert.throws(()=>tool.run({src:'[00:01.00]Verse\n\n'+bad,end:'5'}),/Line 3: use one/);
 }
 assert.throws(()=>tool.run({src:'[00:02.00]Verse\n\n[00:01.000]Backwards',end:'5'}),/Line 3: timestamps must increase/);
 assert.throws(()=>tool.run({src:'[00:01.25]Verse',end:'1.250'}),/Track end must be after/);
 assert.throws(()=>tool.run({src:'[00:01.25]Verse',end:'2.0001'}),/three decimal places/);
});
test('skips descriptive metadata without changing cue text, time or original error rows',()=>{
 const src='[00:01.25]Café\n[00:03.125]再见',tagged='\uFEFF[TI:Example]\r\n[ar:Fictional]\r\n'+src;
 assert.equal(tool.run({src:tagged,end:'5.375'}),tool.run({src,end:'5.375'}));
 assert.equal(tool.normalizeExample('src',tagged),tool.normalizeExample('src',src));
 assert.throws(()=>tool.run({src:'[ti:Example]\n'+src+'\n[offset:-500]',end:'5.375'}),/Line 4: offset tags change timing/);
 assert.throws(()=>tool.run({src:'[ar:Example]',end:'5.375'}),/Enter at least one/);
});
test('blank timestamps stop lyrics without creating empty subtitle cues',()=>{
 const src='[00:00.00]\n[00:01.25]Café\n[00:02.50]   \n[00:03.125]再见\n[00:04.875]';
 const expected='1\n00:00:01,250 --> 00:00:02,500\nCafé\n\n2\n00:00:03,125 --> 00:00:04,875\n再见';
 assert.equal(tool.run({src,end:'5.375'}),expected);
 assert.equal(tool.run({src,end:'4.875'}),expected);
 assert.throws(()=>tool.run({src,end:'4.874'}),/final blank timestamp \(line 5\)/);
 assert.throws(()=>tool.run({src:'[00:01.00]Verse\n[00:01.000]',end:'5'}),/Line 2: timestamps must increase/);
 assert.throws(()=>tool.run({src:'[00:01.00]\n[00:02.00]',end:'5'}),/at least one timestamped lyric/);
});
