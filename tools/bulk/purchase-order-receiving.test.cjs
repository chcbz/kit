'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
require('./commerce.js');
const tool=KitPack.find(t=>t.id==='purchase-order-receiving');
const fixture=(...rows)=>({csv:['line,ordered,good,damaged',...rows].join('\n')});

test('full receiving review preserves matched lines and CSV source order',()=>{
 const input=fixture('PO-17-01,20,16,2','PO-17-02,10,8,2','PO-17-03,6,7,0','PO-17-04,8,8,0');
 const [head,...lines]=tool.reconciliationCsv(input).trimEnd().split('\r\n');
 assert.match(head,/"snapshot_status","review_notes"$/);
 assert.deepEqual(lines,[
  '"1","PO-17-01","20","16","2","18","2","0","exception",""',
  '"2","PO-17-02","10","8","2","10","0","0","exception",""',
  '"3","PO-17-03","6","7","0","7","0","1","exception",""',
  '"4","PO-17-04","8","8","0","8","0","0","matched",""'
 ]);
 assert.equal(tool.reviewCsv(input),'\uFEFF"data_row","order_line","ordered","good","damaged","received_total","missing_vs_order","extra_vs_order","review_notes"\r\n'+lines.slice(0,3).map(line=>line.replace(',"exception"','')).join('\r\n')+'\r\n');
});

test('all-intact snapshots still have a full record and spreadsheet-safe line IDs',()=>{
 const input=fixture('=A1,8.00,8,0','0002,5,5,0');
 assert.equal(tool.run(input),'All lines received intact.');
 assert.equal(tool.reviewCsv(input).trimEnd().split('\r\n').length,1);
 assert.match(tool.reconciliationCsv(input),/"'=A1","8","8","0","8","0","0","matched"/);
 assert.match(tool.reconciliationCsv(input),/"0002","5","5","0","5","0","0","matched"/);
});

test('bad snapshots block all receiving exports, including duplicates after matched lines',()=>{
 for(const exportCsv of [tool.reviewCsv,tool.reconciliationCsv,tool.goodShortfallCsv]){
  assert.throws(()=>exportCsv(fixture('A,8,8,0','A,8,8,0')),/Duplicate purchase-order line at data rows 1 and 2/);
  assert.throws(()=>exportCsv(fixture('A,8,8,0','B,8,8,')),/Damaged at data row 2/);
 }
});

test('good-unit shortfall keeps source rows and never nets oversupply across lines',()=>{
 const input=fixture('A,10,8,2','B,10,12,0','C,10,9,3','D,10,10,2','E,20,16,2');
 const [header,...rows]=tool.goodShortfallCsv(input).trimEnd().split('\r\n');
 assert.match(header,/"missing_vs_order","extra_vs_order","good_shortfall_vs_order","review_notes"$/);
 assert.deepEqual(rows,[
  '"1","A","10","8","2","10","0","0","2",""',
  '"3","C","10","9","3","12","0","2","1",""',
  '"5","E","20","16","2","18","2","0","4",""'
 ]);
 assert.equal(tool.goodShortfallCsv(fixture('A,10,10,2')).trimEnd(),header);
 assert.match(tool.goodShortfallCsv(fixture('=A1,2,1,1')),/"\'=A1"/);
});

test('shortfall preview separates physical shortage from damage without losing source rows',()=>{
 const input=fixture('A,10,8,2','B,10,12,0','C,10,9,3','D,10,10,2','E,20,16,2');
 const review=tool.goodShortfallReview(input);
 assert.equal(review.count,3);
 assert.equal(review.physicallyShort,1);
 assert.deepEqual(review.preview.map(r=>[r.i,r.line,r.goodShortfall,r.missing]),[[1,'A',2,0],[3,'C',1,0],[5,'E',4,2]]);
 assert.deepEqual(tool.goodShortfallReview(fixture('A,10,10,2')),{count:0,physicallyShort:0,preview:[]});
 assert.throws(()=>tool.goodShortfallReview(fixture('A,10,9,','B,10,9,0')),/Damaged at data row 1/);
});

test('only the preview is capped; the shortfall export still contains every matching line',()=>{
 const input=fixture(...Array.from({length:12},(_,i)=>`L${i+1},2,1,0`));
 const review=tool.goodShortfallReview(input);
 assert.equal(review.count,12);
 assert.equal(review.physicallyShort,12);
 assert.equal(review.preview.length,10);
 assert.equal(review.preview.at(-1).i,10);
 assert.equal(tool.goodShortfallCsv(input).trimEnd().split('\r\n').length,13);
});

test('all receiving outputs reject padded or multi-line line IDs before interpreting counts',()=>{
 for(const run of [tool.run,tool.reviewCsv,tool.reconciliationCsv]){
  assert.throws(()=>run(fixture('A,8,8,0','" A",8,8,0')),/Purchase-order line ID at data row 2 has leading or trailing whitespace/);
  assert.throws(()=>run(fixture('"A\n",8,8,0')),/Purchase-order line ID at data row 1 must be on one line/);
  assert.throws(()=>run(fixture('A\u2028B,8,8,0')),/Purchase-order line ID at data row 1 must be on one line/);
  assert.doesNotThrow(()=>run(fixture('001 A, 8 , 8.00 , 0')));
 }
});

test('fictional-sample signature ignores CSV formatting and order but not real changes',()=>{
 const sample=fixture('001 A,8,8,0','B,5,3,1').csv;
 const signature=csv=>tool.normalizeRawExample('csv',csv);
 assert.equal(signature(sample),signature('\uFEFFline,ordered,good,damaged\r\n"B", 5.00 , 3 ,1\r\n"001 A",8,8,0\r\n'));
 assert.notEqual(signature(sample),signature(fixture('001 A,8,8,0','B,5,3,2').csv));
 assert.notEqual(signature(sample),signature(fixture('01 A,8,8,0','B,5,3,1').csv));
});
