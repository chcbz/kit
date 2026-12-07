'use strict';
const test=require('node:test');
const a=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const ctx={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../bulk/print.js'),'utf8'),ctx);
const tool=ctx.KitPack.find(item=>item.id==='pdf-production-box-audit');
const run=(media,bleed,trim,minimum)=>tool.run({media,bleed,trim,minimum});

// KDP interior guidance specifies adding 0.125 in on the top, bottom and outer edge.
// https://kdp.amazon.com/en_US/help/topic/GVBQ3CMEQW3W2VL6
// 6×9 in -> 432×648 pt trim; outside 0.125 in -> 9 pt (72 pt/in).
// These are example boxes built from the physical dimensions, not a KDP certification.
const page='0,0,441,666',recto='0,9,432,657',verso='9,9,441,657';

test('uniform original numeric/string default preserved exactly',()=>{
 const sample=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
 a.equal(tool.run(sample),tool.expected);
 a.equal(tool.run({...sample,minimum:9}),tool.expected);
});
test('left-bound interior: inner edge may be zero, outside/top/bottom must reach nine',()=>{
 a.equal(run(page,page,recto,'0,9,9,9'),
   'Nested media / bleed / trim: yes\nTrim-to-bleed L/B/R/T: 0 / 9 / 9 / 9 pt\nBox check: passes');
 a.equal(run(page,page,verso,'9,9,0,9'),
   'Nested media / bleed / trim: yes\nTrim-to-bleed L/B/R/T: 9 / 9 / 0 / 9 pt\nBox check: passes');
 a.match(run(page,page,verso,'0,9,9,9'),/Box check: review\nBelow minimum: Right$/);
});
test('uniform zero would hide a short top; per-edge minimum detects it',()=>{
 const topShort='0,0,441,664';
 a.match(run(page,topShort,recto,'0'),/Box check: passes$/);
 a.equal(run(page,topShort,recto,'0 9 9 9'),
   'Nested media / bleed / trim: yes\nTrim-to-bleed L/B/R/T: 0 / 9 / 9 / 7 pt\nBox check: review\nBelow minimum: Top');
});
test('edge export identifies the 2 pt shortfall without classifying geometry as proof of artwork',()=>{
 const header='edge,trim_to_bleed_pt,minimum_pt,shortfall_pt,bleed_within_media,trim_within_bleed,needs_review,source_pdf_page';
 const values={media:page,bleed:'0,0,441,664',trim:recto,minimum:'0,9,9,9'};
 a.equal(tool.reviewCsv(values),[header,'Left,0,0,0,yes,yes,no,','Bottom,9,9,0,yes,yes,no,',
  'Right,9,9,0,yes,yes,no,','Top,7,9,2,yes,yes,yes,',''].join('\r\n'));
 a.match(tool.reviewCsv({...values,sourcePage:'7'}),/Top,7,9,2,yes,yes,yes,7\r\n$/);
 a.throws(()=>tool.reviewCsv({...values,sourcePage:'=7'}),/Invalid source PDF page/);
 a.match(tool.reviewCsv({...values,media:'0,0,440,666',bleed:page}),/Right,9,9,0,no,yes,yes/);
 a.throws(()=>tool.reviewCsv({...values,minimum:'0,9,9'}),/Minimum bleed/);
});
test('nesting still required even when all four margins are sufficient',()=>{
 const clipped='0,0,440,666';
 a.match(run(clipped,page,recto,'0,9,9,9'),/^Nested media \/ bleed \/ trim: no\n[\s\S]*Box check: review$/);
});
test('edge preview accounts separately for clearance, required bleed and both nesting failures',()=>{
 const rows=tool.edgeReview({media:'0,0,440,666',bleed:'0,0,441,664',trim:'0,9,432,665',minimum:'0,9,9,9'});
 a.equal(JSON.stringify(rows[2]),JSON.stringify({edge:'Right',clearance:'9',minimum:'9',shortfall:'0',pastMedia:'1',pastBleed:'0'}));
 a.equal(JSON.stringify(rows[3]),JSON.stringify({edge:'Top',clearance:'-1',minimum:'9',shortfall:'10',pastMedia:'0',pastBleed:'1'}));
});
test('do not silently guess missing edges, accept negatives or scale non-finite values',()=>{
 for(const q of ['', '0,9,9', '0,,9,9,9', '0,9,-1,9', '0 Infinity 9 9','0,9,9,9,0','12.4px','10000001'])
   a.throws(()=>run(page,page,recto,q),/Minimum bleed/);
});
test('decimal margins exactly meet the minimum with either coordinate origin',()=>{
 a.equal(run('0,0,2,2','0.2,0.2,1.8,1.8','0.3,0.3,1.7,1.7','0.1'),
   'Nested media / bleed / trim: yes\nTrim-to-bleed L/B/R/T: 0.1 / 0.1 / 0.1 / 0.1 pt\nBox check: passes');
 a.match(run('-2,-2,2,2','-1.8,-1.8,1.8,1.8','-1.7,-1.7,1.7,1.7','1e-1'),/Box check: passes$/);
});
test('a millionth of a point short does not pass at a large coordinate origin',()=>{
 a.match(run('9999998,0,10000000,2','9999998.2,0.2,9999999.8,1.8','9999998.299999,0.3,9999999.7,1.7','0.1'),
   /0\.099999 \/ 0\.1 \/ 0\.1 \/ 0\.1 pt\nBox check: review\nBelow minimum: Left$/);
 a.throws(()=>run('0,0,2,2','0.2,0.2,1.8,1.8','0.3,0.3,1.7,1.7','0.1000001'),/six decimal/);
 a.throws(()=>run('-+1,0,2,2','0.2,0.2,1.8,1.8','0.3,0.3,1.7,1.7','0.1'),/signed decimal/);
});
