'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const dir=__dirname+'/../../public/caption-preflight/';
const checker=require(dir+'checker.js');
test('Japanese written lines and speed can disagree at unchanged cue times',()=>{
 const get=name=>fs.readFileSync(dir+'fictional-japanese-'+name+'.srt','utf8').trimEnd();
 const before=get('unwrapped'),after=get('wrapped');
 assert.equal(before,checker.japaneseLine);
 assert.equal(after,checker.japaneseWrapped);
 assert.deepEqual(after.split('\n').slice(2).map(s=>[...s].length),[22,16]);
 assert.equal(after.split('\n').slice(2).join(''),before.split('\n')[2]);
 assert.equal(before.split('\n')[1],after.split('\n')[1]);
 const check=raw=>checker.check(raw,30,18,'',0,2).rows;
 assert.deepEqual(check(before).map(v=>v.rule),['Long line','Fast reading']);
 assert.deepEqual(check(after).map(v=>v.rule),['Fast reading']);
 assert.match(check(after)[0].note,/38 characters \/ 2\.000 s exceeds 18 CPS/);
 assert.doesNotMatch(checker.handoff(checker.check(after,30,18)),/来場者/);
});
test('both downloaded editions are synthetic, not counted as genuine usage',()=>{
 for(const source of [checker.japaneseLine,checker.japaneseWrapped]){
  assert.equal(checker.isExample('\uFEFF'+source.replaceAll('\n','\r\n')+'\r\n'),true);
  assert.equal(checker.isExample(source.replace('展示','会場')),false);
 }
});
