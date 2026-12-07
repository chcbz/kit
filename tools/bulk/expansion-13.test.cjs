'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-commerce.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const fields=t=>Object.fromEntries(t.fields.map(([id,,sample])=>[id,sample]));

test('tracking checks exact parcel IDs, order assignments and repeated rows',()=>{
 const t=tools.get('split-shipment-tracking-readback'),x=fields(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,published:x.expected}),/Findings: 0/);
 assert.match(t.run({...x,published:x.expected.replace('000246','246')}),/000246: missing for O7\nStore line 3: UPS \/ 246 not in supplied/);
 assert.match(t.run({...x,published:x.expected+'\nO9\tUPS\t000245'}),/expected O7; found O9/);
 assert.throws(()=>t.run({...x,expected:x.expected+'\nO9\tUPS\t000245'}),/one order per carrier/);
});
test('tracking review CSV shares only finding codes and original source row numbers',()=>{
 const t=tools.get('split-shipment-tracking-readback'),h='order\tcarrier\ttracking';
 const expected=h+'\n=PRIVATE\tPRIVATE-CARRIER\t000001\n\nO9\tUPS\t000009';
 const published=h+'\nO7\tPRIVATE-CARRIER\t000001\n\nO7\tPRIVATE-CARRIER\t000001\nO6\tUPS\t000006';
 const header='finding,warehouse_row,store_row,first_store_row\r\n';
 assert.equal(t.reviewCsv({expected,published}),header+
  'REPEATED_STORE_ROW,2,4,2\r\nDIFFERENT_STORE_ORDER,2,2,\r\nMISSING_IN_STORE,4,,\r\nNOT_IN_WAREHOUSE,,5,\r\n');
 assert.equal(t.reviewCsv({expected,published:expected}),header);
 assert.throws(()=>t.reviewCsv({expected,published:'no header'}),/sample TSV header/);
});
test('store lists are opt-in, preserve zeroes and cite the original source line',()=>{
 const t=tools.get('split-shipment-tracking-readback'),x=fields(t),h='order\tcarrier\ttracking';
 const published=h+'\nO7\tUPS\t000245; 000246\n\nO8\tUPS\t000247';
 assert.match(t.run({...x,published}),/000245: missing/);
 assert.match(t.run({...x,published,storeLayout:'semicolon'}),/Store source rows: 2\nStore tracking entries: 3\nFindings: 0/);
 const input={...x,storeLayout:'semicolon',published:h+'\nO7\tUPS\t000245\n\nO7\tUPS\t000245; 000245; 000246\nO9\tUPS\t000247'};
 assert.equal(t.reviewCsv(input),'finding,warehouse_row,store_row,first_store_row\r\nREPEATED_STORE_ROW,2,4,2\r\nREPEATED_TRACKING_IN_CELL,2,4,2\r\nDIFFERENT_STORE_ORDER,4,5,\r\n');
 for(const v of ['000245;;000246','000245;','000245;'+ 'x'.repeat(161)])
  assert.throws(()=>t.reviewCsv({...input,published:h+'\nO7\tUPS\t'+v}),/Store line 2/);
 assert.throws(()=>t.reviewCsv({...input,storeLayout:'auto'}),/supported store tracking/);
});
test('billed weight tolerance has an exact boundary and checks invoice coverage',()=>{
 const t=tools.get('parcel-billed-weight-variance-review'),x=fields(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,invoice:x.invoice.replace('3.05','3.051')}),/P2: billed 0.051 kg above/);
 assert.match(t.run({...x,invoice:x.invoice.replace('3.05','2.949')}),/P2: billed 0.051 kg below/);
 assert.throws(()=>t.run({...x,invoice:x.invoice+'\nP1\t5.1'}),/one final weight/);
 assert.throws(()=>t.run({...x,unit:'oz'}),/kg or lb/);
});
test('parcel weights accept mixed CSV and TSV without losing quoted IDs or source rows',()=>{
 const t=tools.get('parcel-billed-weight-variance-review'),x=fields(t);
 const baseline='parcel\tbillable_weight\n0001\t4.50\nKEY,2\t3.00',invoice='\uFEFF"parcel","billable_weight"\r\n\r\n"0001",5.00\r\n"KEY,2",3.00\r\n1,2.00';
 assert.equal(t.reviewCsv({...x,baseline,invoice}),'expected_line,invoice_line,issue\r\n2,3,above_tolerance\r\n,5,not_in_expected\r\n');
 assert.equal(t.normalizeExample('invoice',x.invoice),t.normalizeExample('invoice',x.invoice.replaceAll('\t',',')));
 for(const bad of ['parcel,billable_weight,fee\n1,2,3','parcel,billable_weight\n"0001,5','parcel,billable_weight\n"key\npart",5','parcel,billable_weight\n001,2\n001,3','parcel,billable_weight\n,3'])
  assert.throws(()=>t.validateTextFileForField(bad,'invoice'),/Invoice/);
});
test('billed weight handoff preserves both physical positions without weights or parcel IDs',()=>{
 const t=tools.get('parcel-billed-weight-variance-review'),x=fields(t),header='expected_line,invoice_line,issue\r\n';
 assert.equal(t.reviewCsv(x),header+'2,2,above_tolerance\r\n4,,missing_in_invoice\r\n,4,not_in_expected\r\n');
 const baseline=x.baseline.replace('P1','=PRIVATE'),invoice=x.invoice.replace('P1','=PRIVATE').replace('\nP2','\n\nP2').replace('3.05','2.949');
 assert.equal(t.reviewCsv({...x,baseline,invoice}),header+'2,2,above_tolerance\r\n3,4,below_tolerance\r\n4,,missing_in_invoice\r\n,5,not_in_expected\r\n');
 assert.equal(t.reviewCsv({...x,invoice:x.baseline}),header);
 assert.throws(()=>t.reviewCsv({...x,invoice:x.invoice+'\nP1\t5.1'}),/one final weight/);
});
test('billed weight converts mixed units exactly before comparing tolerance and keeps export redacted',()=>{
 const t=tools.get('parcel-billed-weight-variance-review'),x=t.billedWeightUnitExample;
 assert.equal(t.run(x),'Expected parcels: 2\nInvoice parcels: 2\nFindings: 1\nP2: billed ≈0.045147 kg above expected');
 assert.equal(t.reviewCsv(x),'expected_line,invoice_line,issue\r\n3,3,above_tolerance\r\n');
 assert.match(t.run({...x,tolerance:'0.035'}),/P1: billed ≈0.035924 kg above/);
 const header='parcel\tbillable_weight\n';
 const exact={...x,tolerance:'0.050',baseline:header+'P1\t45359.187',invoice:header+'P1\t100000'};
 assert.match(t.run(exact),/Findings: 0$/);
 assert.match(t.run({...exact,tolerance:'0.049'}),/P1: billed 0.05 kg above/);
 assert.match(t.run({...x,unit:'lb',invoiceUnit:'kg',tolerance:'0.01',baseline:header+'P1\t10',invoice:header+'P1\t4.5'}),/P1: billed ≈0.079198 lb below/);
 assert.throws(()=>t.run({...x,invoiceUnit:'oz'}),/kg or lb/);
});
