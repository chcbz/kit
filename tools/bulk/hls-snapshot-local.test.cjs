'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {parse,fields}=require('./hls-snapshot-local.js');
const {before,after}=require('../../ops/hls-snapshot-controls.cjs');
const a=parse(before),b=parse(after);
test('two distinct counters and exact overlap',()=>{
 assert.deepEqual(fields('sequence',a,b),{before:'941',removed:'3',after:'943'});
 assert.deepEqual(fields('cut',a,b),{baseA:'2',tagsA:'3',baseB:'4',tagsB:'0'});
 assert.equal(fields('sequence',a,a).removed,'0');
 assert.equal(fields('sequence',parse(before.replace('941','9007199254740993')),b).before,'9007199254740993');
});
test('do not guess changed or ambiguous segment identities',()=>{
 for(const text of [after.replace('d.ts','other.ts'),after.replace('e.ts','e.ts?changed'),after.replace('g.ts','e.ts')])
  assert.throws(()=>fields('sequence',a,parse(text)));
 assert.throws(()=>fields('cut',b,a));
});
test('preserve declared times, never infer media elapsed',()=>{
 assert.equal(fields('window',a).durations,'5.980\n6.000\n6.000\n6.000\n6.000');
 assert.deepEqual(fields('clock',b),{first:'2026-12-04T10:00:00.000+0200',second:'2026-12-04T08:00:12.040Z',elapsed:''});
 assert.throws(()=>fields('clock',a));
 assert.throws(()=>fields('clock',parse(after.replace('e.ts','e.ts\n#EXT-X-DISCONTINUITY'))));
});
test('reject unsupported or incomplete snapshots',()=>{
 for(const line of ['#EXT-X-ENDLIST','#EXT-X-PLAYLIST-TYPE:EVENT','#EXT-X-SKIP:SKIPPED-SEGMENTS=1','#EXTINF:5,','#EXT-X-BYTERANGE:3@0','#EXT-X-TARGETDURATION:5','#EXT-X-DISCONTINUITY','#EXT-X-PART:DURATION=2'])assert.throws(()=>parse(before+line));
 assert.throws(()=>parse(before.replace('941','18446744073709551616')));
});
