'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-media.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const fields=t=>Object.fromEntries(t.fields.map(([id,,sample])=>[id,sample]));
const hls=tools.get('hls-implicit-byte-range-review');
const av=tools.get('ffprobe-av-endpoint-review');

test('byte ranges use the immediately preceding resolved range on the same literal resource',()=>{
 const {src}=fields(hls);
 assert.equal(hls.run({src}),hls.expected);
 assert.match(hls.run({src:src.replace('b.ts','a.ts')}),/bytes 220–269 \(implicit\)/);
 assert.match(hls.run({src:src.replace('#EXT-X-BYTERANGE:120\na.ts','a.ts').replace('b.ts','a.ts')}),/Resolved ranges: 1\nUnresolved ranges: 1/);
 assert.match(hls.run({src:src.replace('100@0','100').replace('b.ts','a.ts')}),/Resolved ranges: 0\nUnresolved ranges: 3/);
 assert.match(hls.run({src:src.replace('#EXT-X-VERSION:4\n','')}),/require EXT-X-VERSION:4/);
 assert.doesNotMatch(hls.run({src:src.replaceAll('a.ts','https://example.invalid/secret?a=1')}),/example\.invalid|secret/);
});
test('byte ranges do not round giant offsets and do not propagate overflow',()=>{
 const {src}=fields(hls);
 const plan=hls.run({src:src.replace('100@0','1@18446744073709551615')});
 assert.match(plan,/18446744073709551615–18446744073709551615/);
 assert.match(plan,/inclusive end exceeds unsigned 64-bit range/);
 assert.throws(()=>hls.run({src:src.replace('100@0','0@0')}),/positive length/);
 assert.throws(()=>hls.run({src:src.replace('#EXT-X-ENDLIST','#EXT-X-PART:DURATION=0.1\n#EXT-X-ENDLIST')}),/low-latency/);
 assert.throws(()=>hls.run({src:src.replace('b.ts\n','')}),/complete segments/);
});
test('FFprobe differences use stream endpoints, distinguish incomplete checks and include exact tolerance',()=>{
 const x=fields(av);
 assert.equal(av.run(x),av.expected);
 const observed=JSON.parse(x.observed);
 Object.assign(observed.streams[0],{start_time:'-0.020000',duration:'30.000000'});
 Object.assign(observed.streams[1],{start_time:'0.020000',duration:'29.960000'});
 assert.match(av.run({...x,observed:JSON.stringify(observed)}),/Audio 1: start \+40\.000 ms; end 0\.000 ms — within tolerance/);
 delete observed.streams[0].duration;
 observed.streams[1].start_time='0.020001';
 const report=av.run({...x,observed:JSON.stringify(observed)});
 assert.match(report,/Audio 1: start \+40\.001 ms; end unknown — outside tolerance; incomplete/);
 assert.match(report,/Incomplete timing: 2/);
});
test('FFprobe requires unique explicit audio indices and rejects video cover art',()=>{
 const x=fields(av),data=JSON.parse(x.observed);
 assert.throws(()=>av.run({...x,audio:'1,1'}),/distinct/);
 assert.throws(()=>av.run({...x,audio:'4'}),/not a reported audio stream/);
 assert.throws(()=>av.run({...x,tolerance:'0.5'}),/whole/);
 data.streams[0].disposition={attached_pic:1};
 assert.throws(()=>av.run({...x,observed:JSON.stringify(data)}),/not attached cover art/);
});
