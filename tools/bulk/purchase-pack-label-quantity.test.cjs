'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-purchase-uom-receipt.js'),'utf8'),ctx);
const tool=ctx.KitPack.find(t=>t.id==='purchase-receipt-pack-label-quantity-review');
const [packs,accepted]=tool.fields.map(x=>x[2]),head=packs.split('\n')[0];
const table=(...rows)=>[head,...rows].join('\n');
test('finds offsetting label errors even when labels, observed stock and accepted total add to 3300',()=>{
  assert.equal(tool.run({packs,accepted}),tool.expected);
  assert.match(tool.expected,/Physical pack sum agrees with accepted receipt total 3300/);
  assert.match(tool.expected,/Printed label total: 3300 \(agrees in total\)/);
  assert.match(tool.expected,/Pack positions to review: 2/);
  assert.equal(tool.reviewCsv({packs,accepted}),'tsv_line,issue\r\n3,label_below_physical\r\n4,label_above_physical\r\n');
  assert.equal(tool.reviewCsv(tool.quickDemos.packLabelControl),'tsv_line,issue\r\n');
});
test('accepts quoted spreadsheet CSV, preserves physical positions, and excludes CSV copies of samples',()=>{
  const csv='\uFEFF'+packs.split('\n').map(line=>line.split('\t').map(cell=>'"'+cell+'"').join(',')).join('\r\n');
  assert.ok(tool.isFictionalRun({packs:csv}));
  assert.match(tool.run({packs:csv,accepted}),/CSV line 3: label quantity below/);
  assert.equal(tool.reviewCsv({packs:csv,accepted}),'csv_line,issue\r\n3,label_below_physical\r\n4,label_above_physical\r\n');
  const real=tool.blankCsv+'2,\r\n3.5,3.5';
  assert.ok(!tool.isFictionalRun({packs:real}));
  assert.equal(tool.reviewCsv({packs:real,accepted:'5.5'}),'csv_line,issue\r\n2,label_unverified\r\n');
  assert.throws(()=>tool.run({packs:tool.blankCsv+'2\t2',accepted:'2'}),/CSV line 2/);
  assert.throws(()=>tool.run({packs:tool.blankCsv+'2,"1\n2"',accepted:'2'}),/CSV line 2/);
});
test('uses exact fractional stock-unit arithmetic and does not mistake blank labels for zero',()=>{
  const packs=table('0.1\t0.10','0.2\t','0.004001\t0.004000');
  const r=tool.run({packs,accepted:'0.304001'});
  assert.match(r,/observed stock quantity: 0\.304001/);
  assert.match(r,/agrees with accepted receipt total 0\.304001/);
  assert.match(r,/Unreadable or missing labels: 1; label total not verified/);
  assert.equal(tool.reviewCsv({packs,accepted:'0.31'}),'tsv_line,issue\r\n,physical_below_receipt\r\n3,label_unverified\r\n4,label_below_physical\r\n');
  assert.equal(tool.reviewCsv({packs,accepted:'0.30'}),'tsv_line,issue\r\n,physical_above_receipt\r\n3,label_unverified\r\n4,label_below_physical\r\n');
  assert.doesNotMatch(tool.reviewCsv({packs,accepted:'0.31'}),/0\.30/);
});
test('keeps receipt reconciliation separate when the accepted total is not supplied',()=>{
  const packs=table('7.5\t7.5');
  assert.match(tool.run({packs,accepted:''}),/Accepted receipt total not supplied/);
  assert.equal(tool.reviewCsv({packs,accepted:''}),'tsv_line,issue\r\n,receipt_total_unverified\r\n');
  assert.throws(()=>tool.run({packs,accepted:'0'}),/positive accepted total/);
});
test('BOM and CRLF copies are recognized as examples and cannot be paired with a real nonexample total',()=>{
  const demo='\ufeff'+packs.replaceAll('\n','\r\n')+'\r\n';
  assert.equal(tool.run({packs:demo,accepted}),tool.expected);
  assert.equal(tool.isFictionalRun({packs:demo,accepted}),true);
  assert.equal(tool.isFictionalRun(tool.quickDemos.packLabelControl),true);
  assert.equal(tool.isFictionalRun({packs:table('3300\t3300'),accepted}),false);
  assert.throws(()=>tool.run({packs:demo,accepted:'2'}),/fictional receipt total/);
});
test('fails closed on invalid records and keeps all rows beyond the preview in the download',()=>{
  for(const row of ['0\t1','1\t0','1\t-2','1\t1e1','1.0000001\t1','1','1\t2\t3','1\tsecret']){
    assert.throws(()=>tool.validateTsvFile('packs',table(row)),e=>!e.message.includes('secret'));
  }
  const tally=n=>table(...Array.from({length:n},()=> '10\t11'));
  assert.match(tool.run({packs:tally(61),accepted:'610'}),/Preview shows 60 positions/);
  assert.equal(tool.reviewCsv({packs:tally(61),accepted:'610'}).trimEnd().split('\r\n').length,62);
  assert.throws(()=>tool.validateTsvFile('packs',tally(501)),/1–500/);
});
