'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const tool=vm.runInNewContext(fs.readFileSync(require.resolve('./free-database-handoff.js'),'utf8')+
  '\nglobalThis.KitPack').find(t=>t.id==='actual-firefly-dry-run-report-compare');
const [baseline,current]=tool.fireflyDryRunFixtures;
const modify=(raw,fn)=>{const d=JSON.parse(raw);fn(d);return JSON.stringify(d);};
test('WAL sample report exposes source rows and planned groups separately, with position-free CSV codes',()=>{
  assert.equal(tool.run({baseline,current}),tool.expected);
  assert.equal(tool.reviewCsv({baseline,current}),'counter_code,direction\r\nactual_transactions_active_rows,decreased\r\nplanned_total,decreased\r\nplanned_regular,decreased\r\n');
  assert.match(tool.run({baseline:current,current:baseline}),/planned_regular: 6 → 7 \(\+1\)/);
  assert.ok(tool.isFictionalRun({baseline:current,current}));
});
test('Invalid input never creates output or silently substitutes zero',()=>{
  for(const [update,message] of [
    [d=>{d.dry_run=false;},/executed reports/],
    [d=>{d.currency='GBP';},/Currencies differ/],
    [d=>{delete d.actual_summary.transactions_active_rows;},/invalid transactions_active_rows/],
    [d=>{d.skipped.rules=2**53;},/invalid rules/],
    [d=>{d.planned_transactions.regular++;},/group totals/i],
    [d=>{d.planned_transactions.refund=0;},/unsupported planned transaction kind/]
  ]) assert.throws(()=>tool.run({baseline,current:modify(current,update)}),message);
});
test('Sparse known plan kinds may be zero; ignored data never reappears',()=>{
  const noTransfers=modify(current,d=>{
    delete d.planned_transactions.transfer;d.planned_transactions.total--;
    d.actual_db='/sensitive/customer.sqlite';d.firefly_url='https://example.invalid/private';
    d.warnings=['sensitive'];
  });
  const report=tool.run({baseline,current:noTransfers});
  assert.match(report,/planned_transfer: 1 → 0/);
  assert.doesNotMatch(report,/sensitive|example\.invalid/);
  assert.match(tool.run({baseline:current,current}),/0 changed[\s\S]*do not establish identical/);
  assert.equal(tool.reviewCsv({baseline:current,current}),'counter_code,direction\r\n');
});
