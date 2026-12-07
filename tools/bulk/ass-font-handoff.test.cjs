'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
require('./free-ass-font-handoff.js');
const [tool]=globalThis.KitPack, {missing,control}=tool.quickDemos;
test('fixture detects one missing family, without reporting the unused style',()=>{
  assert.equal(tool.run(missing),tool.expected);
  assert.equal(tool.reviewCsv(missing),'dialogue_line,style_line,issue\r\n13,7,base_family_not_listed\r\n');
  assert.match(tool.run(control),/2\/2\.\nReview flags: 0/);
});
test('UTF-8 BOM, CRLF, dialogue commas and comments retain physical positions',()=>{
  const ass='\uFEFF'+missing.ass.replace('Look, a sample.','Look, a sample, still dialogue.').replace(/\n/g,'\r\n')+
    '\r\nComment: 0,0:00:01.00,0:00:03.00,Missing,,0,0,0,,Not dialogue';
  assert.equal(tool.reviewCsv({...missing,ass}),tool.reviewCsv(missing));
});
test('reports unknown and multiply declared styles without guessing which one renders',()=>{
  const ass=control.ass.replace('Style: Spare,','Style: Default,').replace('.00,Signs,,','.00,Missing,,');
  assert.match(tool.reviewCsv({...control,ass}),/12,,ambiguous_style\r\n13,,undefined_style/);
});
test('only the base style is checked; override and reset flags remain visible',()=>{
  const ass=control.ass.replace('Look, a sample.','{\\fnOther}Look {\\rDefault}again.');
  assert.match(tool.run({...control,ass}),/2\/2\.\nReview flags: 1/);
  assert.match(tool.reviewCsv({...control,ass}),/12,,font_or_reset_override_unchecked/);
});
test('inventory is exact, explicit empty is accepted, no serializing user data',()=>{
  assert.throws(()=>tool.run({...control,families:''}),/one font family/);
  assert.match(tool.run({...control,families:'-'}),/0\/2/);
  const csv=tool.reviewCsv({...control,families:'demo dialogue\nDemo Signs'});
  assert.match(csv,/12,6,base_family_not_listed/);
  assert.doesNotMatch(csv,/Demo|Default|Look|0:00/);
});
test('reject malformed ASS before a local file replaces input',()=>{
  assert.throws(()=>tool.validateTextFile('not ASS'),/No usable/);
  assert.throws(()=>tool.validateTextFile(control.ass.replace('Effect, Text','Text, Effect')),/Text last/);
  assert.throws(()=>tool.validateTextFile(control.ass.replace(/^Dialogue: .*$/m,'Dialogue: short')),/Field count/);
});
test('only both published fixture inputs together are fictional',()=>{
  assert.equal(tool.isFictionalRun(control),true);
  assert.equal(tool.isFictionalRun({...control,ass:control.ass+'\n; local note'}),false);
  assert.equal(tool.isFictionalRun({...control,families:'Demo Other'}),false);
});
