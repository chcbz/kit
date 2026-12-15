'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const rates=require('./hls-declared-rate.js');
require('./free-media.js');
const [group,defaults]=globalThis.KitPack;
const {defaultDemo,correctedDefault}=defaults;
test('resolved references are independent of rendition defaults',()=>{
  for(const playlist of [defaultDemo,correctedDefault]){
    assert.match(group.run({playlist}),/Findings: 0/);
    for(const tool of [group,defaults])assert(tool.isFictionalRun({playlist:playlist.replaceAll('\n','\r\n')+'\r\n'}));
  }
  assert.match(defaults.run({playlist:correctedDefault}),/^No duplicate/);
  assert.equal(defaults.reviewCsv({playlist:defaultDemo}),
    'playlist_line,rendition_type,issue,earlier_line\r\n3,AUDIO,duplicate_default,2\r\n3,AUDIO,autoselect_conflict,\r\n');
});
test('duplicate name scoped by type and group, no name or URI exported',()=>{
  const playlist=correctedDefault.replace('"Alt"','"English, stereo"');
  const csv=defaults.reviewCsv({playlist});
  assert.match(csv,/3,AUDIO,duplicate_name,2/);
  assert.doesNotMatch(csv,/English|m3u8|mix/);
  assert.match(defaults.run({playlist:playlist.replace('GROUP-ID="mix"','GROUP-ID="new"')}),/^No duplicate/);
});
const master=attrs=>'#EXTM3U\n#EXT-X-STREAM-INF:'+attrs+'\nv.m3u8';
test('declaration extraction keeps exact integers and line numbers',()=>{
  assert.deepEqual(rates(defaultDemo),[{line:4,key:'BANDWIDTH',value:'2150000'},{line:4,key:'AVERAGE-BANDWIDTH',value:'1850000'}]);
  assert.equal(rates(master('CODECS="a,b",BANDWIDTH=9007199254740993'))[0].value,'9007199254740993');
});
test('do not silently select malformed, missing or media rates',()=>{
  for(const attrs of ['BANDWIDTH=1,BANDWIDTH=2','BANDWIDTH=0','BANDWIDTH=18446744073709551616','BANDWIDTH="10"','BANDWIDTH=1,','AVERAGE-BANDWIDTH=1','BANDWIDTH=10,AVERAGE-BANDWIDTH=-1'])
    assert.throws(()=>rates(master(attrs)));
  assert.throws(()=>rates('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1'));
  assert.throws(()=>rates('#EXTM3U\n#EXTINF:1,\na.ts'));
});
