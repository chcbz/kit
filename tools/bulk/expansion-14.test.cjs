'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-media.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const fields=t=>Object.fromEntries(t.fields.map(([id,,sample])=>[id,sample]));

test('HLS duration rounds at the half-second boundary and never repeats segment URIs',()=>{
 const t=tools.get('hls-vod-target-duration-review'),{src}=fields(t);
 assert.equal(t.run({src}),t.expected);
 assert.equal(t.run({src:'\uFEFF'+src.replaceAll('\n','\r\n')}),t.expected);
 assert.match(t.run({src:src.replace('4.500','4.499999')}),/rounded target: 0/);
 assert.doesNotMatch(t.run({src:src.replace('seg2.ts','https://invalid.example/PRIVATE')}),/PRIVATE|invalid\.example/);
 assert.match(t.run({src:src.replace('#EXT-X-ENDLIST','').replace('#EXTM3U','#EXTM3U\n#EXT-X-ENDLIST')}),/Segments checked: 3/);
 assert.throws(()=>t.run({src:src.replace('seg1.ts','')}),/one EXTINF per URI/);
 assert.throws(()=>t.run({src:src.replace('#EXT-X-ENDLIST','')}),/provide TARGETDURATION/i);
 assert.throws(()=>t.run({src:src.replace('#EXT-X-ENDLIST','#EXT-X-PART:DURATION=0.4,URI="part.m4s"\n#EXT-X-ENDLIST')}),/low-latency part/);
});
test('color handoff reports missing metadata separately and validates explicit plan fields',()=>{
 const t=tools.get('ffprobe-video-color-tag-handoff'),x=fields(t);
 assert.equal(t.run(x),t.expected);
 const data=JSON.parse(x.observed);
 Object.assign(data.streams[0],{color_primaries:'bt709',color_range:'tv'});
 assert.match(t.run({...x,observed:JSON.stringify(data)}),/Findings: 0/);
 assert.throws(()=>t.run({...x,planned:x.planned.replace('tv','unknown')}),/four explicit tags/);
 assert.throws(()=>t.run({...x,observed:'{"streams":[{"index":0,"disposition":{"attached_pic":1}}]}'}),/excluding attached pictures/);
});
