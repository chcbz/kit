'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
require('./free-matroska-font-attachment.js');
const [tool]=globalThis.KitPack, {mixed,control}=tool.quickDemos;
const capture=(...rows)=>({capture:JSON.stringify({attachments:rows.map(([file_name,content_type])=>({file_name,content_type}))})});
const header='attachment_position,issue\r\n';
test('fixture tees apart legacy, optional suffix guess and official mismatch',()=>{
  assert.equal(tool.run(mixed),tool.expected);
  assert.equal(tool.reviewCsv(mixed),header+'1,octet_stream_optional_suffix_guess\r\n2,rfc_legacy_type\r\n3,official_suffix_disagrees\r\n');
  assert.equal(tool.reviewCsv(control),header);
});
test('generic SFNT does not assert a particular sfnt flavor; common guess differs from WOFF/OTC',()=>{
  const input=capture(['some.TTC',' FONT/SFNT '],['maybe.WOFF2','application/octet-stream'],['maybe.otc','application/octet-stream']);
  assert.match(tool.run(input),/Official declarations: 1/);
  assert.equal(tool.reviewCsv(input),header+'2,octet_stream_no_listed_suffix_guess\r\n3,octet_stream_no_listed_suffix_guess\r\n');
});
test('unlisted type can be recognized by a specific player, kept distinct from RFC legacy types',()=>{
  const input=capture(['name.bin','application/x-font-otf'],['dont-share.OTF',undefined],['non-font.jpg','image/jpeg']);
  assert.equal(tool.reviewCsv(input),header+'1,non_rfc_fontlike_declaration\r\n2,missing_content_type\r\n');
});
test('no attachments is valid; failed or mismatching input is not',()=>{
  assert.match(tool.run(capture()),/Non-font entries skipped: 0/);
  assert.throws(()=>tool.validateJsonFile('capture','{"streams":[]}'),/attachments array/);
  assert.throws(()=>tool.validateJsonFile('capture','{"attachments":[],"errors":["failed"]}'),/did not finish/);
  assert.throws(()=>tool.validateJsonFile('capture','{"attachments":[null]}'),/position 1/);
  assert.throws(()=>tool.validateJsonFile('capture','{"attachments":[],"container":{"recognized":false}}'),/did not finish/);
});
test('flag positions are array order, not IDs, and do not leak captured strings',()=>{
  const input={capture:'\uFEFF{"attachments":[{"id":555,"file_name":"=private.TTC","content_type":"application/octet-stream"}]}'};
  assert.equal(tool.reviewCsv(input),header+'1,octet_stream_optional_suffix_guess\r\n');
  assert.equal(tool.isFictionalRun(input),false);
  assert.equal(tool.isFictionalRun(mixed),true);
});

test('ffprobe counts attachments only and does not export stream indexes or filenames',()=>{
  const {probe}=tool.quickDemos;
  assert.equal(tool.isFictionalRun(probe),true);
  assert.match(tool.run(probe),/Official declarations: 1[\s\S]*Attachment position 2/);
  assert.equal(tool.reviewCsv(probe),header+'2,octet_stream_optional_suffix_guess\r\n');
  assert.doesNotMatch(tool.run(probe),/display\.ttc|cover\.jpg/);
  const capture=JSON.stringify({streams:[{codec_type:'attachment',tags:{FILENAME:'private.ttf',MIMETYPE:'font/otf'}},{codec_type:'attachment',tags:{filename:'name.otf'}}]});
  assert.equal(tool.reviewCsv({capture}),header+'1,official_suffix_disagrees\r\n2,missing_content_type\r\n');
});
test('ffprobe rejects mixed reports, failed probes, partial rows and no evidence',()=>{
  const streams=[{codec_type:'attachment',tags:{filename:'a.ttf'}}];
  for(const x of [{streams,attachments:[]},{streams,error:{}},{streams:[...streams,null]},{streams:[{codec_type:'video'}]},{streams:[{codec_type:'attachment'}]},{streams:[{codec_type:'attachment',tags:{filename:'x',FILENAME:'y'}}]}])
    assert.throws(()=>tool.reviewCsv({capture:JSON.stringify(x)}));
});
