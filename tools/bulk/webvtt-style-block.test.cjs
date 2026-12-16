'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('./free-webvtt-style-block.js');
const [t]=KitPack;
const fixture=name=>fs.readFileSync(path.join(__dirname,'../../public/caption-preflight/style-boundary-'+name+'.vtt'),'utf8').trimEnd();
test('a blank separator detaches CSS; removing that one line preserves cue and fixes both flags',()=>{
 const source=fixture('detached'),control=fixture('joined');
 assert.equal(source.replace('STYLE\n\n','STYLE\n'),control);
 assert.equal(source,t.fields[0][2]);
 assert.equal(t.run({source}),t.expected);
 assert.equal(t.reviewCsv({source}),'source_line,issue_code\r\n3,empty_style\r\n5,detached_cue_rule\r\n');
 assert.match(t.run({source:control}),/STYLE blocks: 1. Recognizable cue blocks: 1. Findings: 0\./);
 for(const text of [source,control])assert.ok(t.isFictionalRun({source:'\uFEFF'+text.replaceAll('\n','\r\n')+'\r\n'}));
});
test('timing-compatible cue ID, fake STYLE in NOTE or dialogue, late style and raw arrow',()=>{
 const source='WEBVTT\n\nNOTE Example\nSTYLE\n\nalpha\n00:00.000 --> 00:01.000\nSTYLE\n\nSTYLE\n::cue { content: "-->"; }';
 assert.equal(t.reviewCsv({source}),'source_line,issue_code\r\n10,late_style\r\n11,arrow_in_style\r\n');
 assert.doesNotMatch(t.run({source}),/alpha|content:|00:00/);
 assert.match(t.run({source:'WEBVTT\n\n00:00.000 --> 00:01.000\nA'}),/STYLE blocks: 0/);
});
test('rejects non-WebVTT and missing header delimiter instead of guessing positions',()=>{
 assert.throws(()=>t.validateVttFile('SRT'),'Missing or invalid WEBVTT header');
 assert.throws(()=>t.validateVttFile('WEBVTT\nSTYLE\n::cue {}'),/required empty line/);
});
test('a stylesheet can retain its first rule while losing the next rule',()=>{
 const source=fixture('split'),control=fixture('split-control');
 assert.equal(source.replace('#ff0000; }\n\n','#ff0000; }\n'),control);
 assert.equal(t.reviewCsv({source}),'source_line,issue_code\r\n6,split_style_rule\r\n');
 assert.equal(t.reviewCsv({source:control}),'source_line,issue_code\r\n');
 assert.ok(t.isFictionalRun({source}));
 assert.ok(t.isFictionalRun({source:control}));
 const cueId='WEBVTT\n\nSTYLE\n00:00.000 --> 00:01.000\nFirst\n\nSTYLE\n::cue {}';
 assert.equal(t.reviewCsv({source:cueId}),'source_line,issue_code\r\n7,late_style\r\n');
});
test('skip leading CSS comments but report the selector line, not a note, cue ID or comment text',()=>{
 const split=fixture('split');
 const withPrefix=prefix=>split.replace('::cue { background',prefix+'::cue { background');
 const report=source=>t.reviewCsv({source});
 const head='source_line,issue_code\r\n';
 const commented=withPrefix('/* highlight */\n');
 assert.equal(report(commented),head+'7,split_style_rule\r\n');
 assert.equal(report(commented.replace('\n\n/*','\n/*')),head);
 assert.equal(report(withPrefix(' /* a */ /* b */ ')),head+'6,split_style_rule\r\n');
 assert.equal(report(withPrefix('/* ::cue {\n */\n\t').replaceAll('\n','\r\n')),head+'8,split_style_rule\r\n');
 for(const prefix of ['/* unclosed\n','NOTE\n','text\n','/* id */\n00:00.000 --> 00:01.000\n'])
  assert.equal(report(withPrefix(prefix)),head);
 assert.equal(report(fixture('detached').replace('::cue','/* x */\n::cue')),head+'3,empty_style\r\n6,detached_cue_rule\r\n');
});
