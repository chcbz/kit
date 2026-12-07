'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../bulk/media.js');
const tool=globalThis.KitPack.find(item=>item.id==='srt-paper-edit');
const def=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
test('paper edit preserves the existing text preview and exact times in CSV',()=>{
  assert.equal(tool.run(def),tool.expected);
  assert.equal(tool.reviewCsv(def),'\uFEFFsource_block,in_ms,out_ms,caption_text\r\n1,1000,3000,"Welcome!"\r\n');
});
test('paper edit has one row per block, even if cue numbers repeat',()=>{
  const src='8\n00:51:07,001 --> 00:51:07,901\n<i>Café, 夜</i>\n"second line"\n\n8\n00:00:00,121 --> 00:00:01,007\n=plain caption';
  assert.equal(tool.reviewCsv({src}),
    '\uFEFFsource_block,in_ms,out_ms,caption_text\r\n1,3067001,3067901,"<i>Café, 夜</i> ""second line"""\r\n2,121,1007,"\'=plain caption"\r\n');
});
test('dangerous spreadsheet prefixes are treated as text; invalid SRT stops export',()=>{
  for(const prefix of ['=','@','-','+','＝','＋','－','＠']){
    const src='1\n00:00:00,000 --> 00:00:01,000\n  '+prefix+'caption';
    assert.ok(tool.reviewCsv({src}).includes(",\"' "+prefix+'caption"'));
  }
  assert.throws(()=>tool.reviewCsv({src:'1\n00:00:01,000 --> 00:00:01,000\nCaption'}),/positive/);
});
