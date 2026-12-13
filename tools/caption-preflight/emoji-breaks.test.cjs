'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dir=__dirname+'/../../public/caption-preflight/',q=require(dir+'checker.js');
const cue=t=>'1\n00:00:01,000 --> 00:00:04,000\n'+t;
test('mixed-script emoji: move only the newline, never report caption content',()=>{
 const [a,b]=['split','joined'].map(k=>fs.readFileSync(dir+'fictional-emoji-'+k+'.srt','utf8'));
 assert(q.isExample(a)&&q.isExample(b));
 assert.equal(a.replaceAll('\n',''),b.replaceAll('\n',''));
 const r=q.check(a);
 assert.deepEqual(r.rows.map(x=>x.rule),['Split character']);
 assert.match(q.report(r),/cue text line 1/);
 assert.doesNotMatch(q.report(r),/新品|Lin:|💻/);
 assert.deepEqual(q.check(b).rows,[]);
});
test('adjacent lines only, simple markup ignored, CPS remains based on code points',()=>{
 for(const text of ['e\n\u0301','<i>👩</i>\n\u200d💻','👍\n🏽','🇯\n🇵','❤\n\ufe0f']){
  assert.equal(q.check(cue(text)).rows[0].rule,'Split character',text);
 }
 for(const text of ['日本\n語','👍🏽\nOK','🇯🇵\n🇺🇸','a\n😀','one\ntwo'])assert.deepEqual(q.check(cue(text)).rows,[]);
 assert.deepEqual(q.check(cue('👩‍💻X'),20,1).rows.map(x=>x.rule),['Fast reading']);
 assert.deepEqual(q.check(cue('👩‍')+'\n\n2\n00:00:04,000 --> 00:00:06,000\n💻').rows,[]);
});
test('optional segmenter, no blocking older runtimes',()=>{
 const sandbox={Intl:{},module:{exports:{}},TextEncoder,TextDecoder};
 vm.runInNewContext(fs.readFileSync(dir+'checker.js','utf8'),sandbox);
 assert.equal(sandbox.module.exports.check(cue('e\n\u0301')).rows.length,0);
});
