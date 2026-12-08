'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-statement-window-handoff.js');
const [tool]=globalThis.KitPack;
const input=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
const template=tool.fixture.split('\n')[0];
const run=(rows,bounds={})=>tool.run({...input,rows,...bounds});
const tsv=(...rows)=>[template,...rows.map(row=>row.join('\t'))].join('\n');
test('unsorted periods, two different findings and redacted physical positions',()=>{
  assert.equal(tool.run(input),tool.expected);
  assert.match(run(tool.repairedFixture),/Findings: 0.*\nBalance bridges compared: 2 of 2/);
  assert.equal(tool.reviewCsv(input),'from_line,to_line,issue\r\n2,4,uncovered_dates\r\n3,2,bridge_balance_mismatch\r\n');
});
test('nested overlaps neither manufacture a gap nor permit bridge checks',()=>{
  const rows=tsv(['2026-01-03','2026-03-29','0','1'],['2026-02-01','2026-02-02','-','-'],['2026-03-30','2026-03-30','1','-']);
  assert.match(run(rows),/Findings: 3\./);
  assert.match(run(rows),/Balance comparison skipped/);
  assert.match(run(rows),/lines 2 and 3: 2026-02-01 to 2026-02-02 \(2 shared days\)/);
  assert.match(run(rows),/2026-01-01 to 2026-01-02/);
  assert.match(run(rows),/2026-03-31 to 2026-03-31/);
});
test('leap-day date continuity, missing balance and exact decimal precision',()=>{
  const rows=tsv(['2024-02-29','2024-02-29','-','999999999999999999.00000001'],['2024-03-01','2024-03-01','999999999999999999.00000002','0'],['2024-03-02','2024-03-02','','0']);
  const text=run(rows,{start:'2024-02-29',finish:'2024-03-02'});
  assert.match(text,/Findings: 2.*\nBalance bridges compared: 1 of 2/);
  assert.match(text,/balance not supplied/);
  assert.throws(()=>run(rows,{start:'2023-02-29'}),/invalid calendar date/);
  assert.throws(()=>run(tool.repairedFixture,{start:'2026-01-02'}),/outside the expected dates/);
});
test('reordered equivalent examples stay excluded from real-use events',()=>{
  for(const {rows} of Object.values(tool.quickDemos)){
    const [header,...periods]=rows.split('\n');
    assert.ok(tool.isFictionalRun({rows:'\uFEFF'+[header,...periods.reverse()].join('\r\n')+'\r\n'}));
  }
});
test('cutover overlap is reported even when stated balances agree',()=>{
  const input=tool.quickDemos.cutoverOverlap;
  assert.match(tool.run(input),/Findings: 1\.\nBalance comparison skipped/);
  assert.match(tool.run(input),/lines 2 and 4: 2026-03-01 \(1 shared day\)/);
  assert.equal(tool.reviewCsv(input),'from_line,to_line,issue\r\n2,4,overlapping_periods\r\n');
  assert.ok(!tool.isFictionalRun({rows:input.rows.replace('115.00','116.00')}));
});
test('coverage without consecutive statements never implies a balance check',()=>{
  const one=tsv(['2026-01-01','2026-03-31','40','60']);
  assert.match(run(one),/Findings: 0\.\nBalance comparison not checked: no consecutive statement periods\./);
  const gap=tsv(['2026-01-01','2026-02-27','20','45'],['2026-03-01','2026-03-31','45','75']);
  assert.match(run(gap),/Findings: 1\.\nBalance comparison not checked:[^\n]+\nUncovered dates: 2026-02-28/);
  assert.equal(tool.reviewCsv({...input,rows:gap}),'from_line,to_line,issue\r\n2,3,uncovered_dates\r\n');
});
