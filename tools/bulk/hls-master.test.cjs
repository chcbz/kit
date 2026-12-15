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
test('automatic commentary is an advisory, not a second default',()=>{
 const {commentaryAuto:a,commentaryManual:b}=defaults.quickDemos;
 assert.equal(defaults.reviewCsv(a),'playlist_line,rendition_type,issue,earlier_line\r\n3,AUDIO,autoselect_profile_advisory,2\r\n');
 assert.match(defaults.run(a),/Line 3: advisory/);
 assert.match(defaults.run(b),/^No duplicate/);
 assert.ok(defaults.isFictionalRun(a)&&defaults.isFictionalRun(b));
 assert.equal(a.playlist.replace('DEFAULT=NO,AUTOSELECT=YES','DEFAULT=NO,AUTOSELECT=NO'),b.playlist);
});
test('selection profile distinguishes other languages, forced tracks and characteristics by group',()=>{
 const tag=(name,more='',group='a',type='SUBTITLES')=>'#EXT-X-MEDIA:TYPE='+type+',GROUP-ID="'+group+'",NAME="'+name+'",AUTOSELECT=YES,LANGUAGE="en"'+more;
 const run=(...tags)=>defaults.reviewCsv({playlist:['#EXTM3U',...tags].join('\n')});
 const a=tag('main');
 for(const b of [tag('other',',ASSOC-LANGUAGE="de"'),tag('other',',FORCED=YES'),tag('other',',CHARACTERISTICS="private.accessibility"'),tag('other','','b'),tag('other','','a','AUDIO'),tag('other').replace('"en"','"en-US"')])
  assert.doesNotMatch(run(a,b),/advisory/);
 assert.match(run(a,tag('other',',FORCED=NO').replace('"en"','"EN"')),/advisory,2/);
 const c=tag('first',',CHARACTERISTICS="org.a,org.b"');
 const csv=run(c,tag('second',',CHARACTERISTICS="org.b,org.a"'),c.replace('first','third'));
 assert.match(csv,/3,SUBTITLES,autoselect_profile_advisory,2\r\n4,SUBTITLES,autoselect_profile_advisory,2/);
 assert.doesNotMatch(csv,/org[.]|first|third/);
});
