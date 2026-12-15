'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-contact-handoff.js');
const t=KitPack.find(x=>x.id==='vcard-folded-line-octet-readback');
test('75 octets include continuation space, never split UTF-8 or discard escaped content',()=>{
 for(let n=0;n<=75;n++)for(const part of ['a','é','文','🌿','a\u0301','\\,','  ']){
  const line='NOTE:'+'x'.repeat(n)+part.repeat(170);
  const output=t.refold(line);
  assert(output.endsWith('\r\n'));
  const parts=output.slice(0,-2).split('\r\n');
  assert(parts.every((p,i)=>Buffer.byteLength(p)<=75&&(!i||p.startsWith(' '))));
  assert.equal(output.slice(0,-2).replace(/\r\n /g,''),line);
  assert.equal(t.refold(output),output);
  assert.match(t.run({data:output}),/Findings: 0\./);
 }
});
test('preserve intended spaces and reject ambiguous physical input',()=>{
 assert.equal(t.refold('FN:Pat\n  Example\r\nNOTE:Tab\n\tcontinuation'),'FN:Pat Example\r\nNOTE:Tabcontinuation\r\n');
 assert.equal(t.refold('NOTE:'+'あ'.repeat(24)),'NOTE:'+'あ'.repeat(23)+'\r\n あ\r\n');
 for(const input of [' orphan','FN:Pat\n ','FN:Pat\n\nNOTE:a','FN:A\rFN:B','FN:\ud800',''])assert.throws(()=>t.refold(input));
});
