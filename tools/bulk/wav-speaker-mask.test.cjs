'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {read}=require('./wav-riff-layout.js');
const {speakerSample,sample}=require('../../ops/wav-riff-fixture.cjs');
const [tool]=vm.runInNewContext(fs.readFileSync(require.resolve('./free-wav-speaker-mask.js'),'utf8')+'; KitPack');
const defaults={channels:'6',mask:'0x60f',plan:'FL FR FC LFE BL BR'};
test('compare positions without mistaking equal channel count for equal layout',()=>{
 a.equal(tool.run(defaults),tool.expected);
 a.match(tool.run({...defaults,mask:'0x3f'}),/Plan differences: 0/);
 a.match(tool.run({...defaults,plan:''}),/No independent plan/);
 a.throws(()=>tool.run({...defaults,plan:'FL FR FC LFE BL BL'}),/unique standard/);
});
test('zero, unknown bits and count mismatches do not turn into layouts',()=>{
 a.match(tool.run({...defaults,mask:'0x00000000'}),/unspecified/);
 a.match(tool.run({...defaults,mask:'0x8000003f'}),/nonstandard/);
 a.match(tool.run({...defaults,mask:'0x1'}),/names 1 speakers/);
});
test('inspect only fmt and RIFF headers, never the WAV sample bytes',async()=>{
 const bytes=speakerSample(0x60f),data=bytes.indexOf('data')+8;
 const blob=new Blob([bytes]);
 const file={size:blob.size,slice(begin,end){
  a.ok(end<=data,'sample bytes must not be read');return blob.slice(begin,end);
 }};
 a.deepEqual((await read(file,undefined,'speaker')).format,{channels:6,mask:0x60f,sampleFormat:'PCM'});
 a.deepEqual((await read(new Blob([speakerSample(0x3f,{guid:3})]),undefined,'speaker')).format,{channels:6,mask:0x3f,sampleFormat:'IEEE float'});
 a.equal((await read(new Blob([speakerSample(0x60f,{guid:99})]),undefined,'speaker')).format,null);
 a.equal((await read(new Blob([speakerSample(0x60f,{extension:21})]),undefined,'speaker')).format,null);
 a.equal((await read(new Blob([sample()]),undefined,'speaker')).format,null);
 a.equal((await read(new Blob([bytes]),undefined,true)).format,null);
});
