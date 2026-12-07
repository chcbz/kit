'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./exp-commerce.js');
const tool=KitPack.find(t=>t.id==='catalog-product-page-capture-check');
const sample={src:tool.fields[0][2],last:'4',total:'6'};
const header='page,source_line,other_page,other_source_line,issue\r\n';

test('six raw rows hide a cross-page overlap, one unobserved page and one count difference',()=>{
  assert.equal(tool.run(sample),tool.expected);
  assert.equal(tool.reviewCsv(sample),header+'2,4,1,3,duplicate_across_pages\r\n3,,,,page_not_observed\r\n,,,,unique_count_short\r\n');
  assert.equal(tool.reviewCsv({...sample,src:tool.correctedExample}),header);
  assert.match(tool.run({...sample,src:tool.correctedExample}),/Findings: 0$/);
});
test('physical rows and exact IDs stay distinct and out-of-scope rows cannot satisfy coverage',()=>{
  const input={src:'\uFEFFpage\tproduct_id\r\n2\t0007\r\n\r\n1\t7\r\n2\t0007\r\n1\t0007\r\n3\tSecretID',last:'2',total:'1'};
  assert.equal(tool.reviewCsv(input),header+'2,5,2,2,duplicate_within_page\r\n1,6,2,2,duplicate_across_pages\r\n3,7,,,page_out_of_scope\r\n,,,,unique_count_over\r\n');
  assert.doesNotMatch(tool.run(input)+tool.reviewCsv(input),/0007|SecretID/);
  assert.match(tool.run({...input,total:''}),/Distinct IDs on expected pages: 2; no independent count supplied/);
});
test('malformed captures fail closed and both fictional CSVs remain examples in TSV',()=>{
  const tsv=raw=>raw.replace(/,/g,'\t').split('\n').reverse();
  for(const demo of [sample.src,tool.correctedExample]){
    const rows=tsv(demo),first=rows.pop();
    assert.equal(tool.isFictionalRun({src:'\uFEFF'+[first,...rows].join('\r\n')+'\r\n'}),true);
  }
  const run=src=>tool.run({...sample,src});
  assert.throws(()=>run('page,ID\n1,abc'),/two column headers/);
  assert.throws(()=>run('page,product_id\n1,'),/Line 2/);
  assert.throws(()=>run('page,product_id\n1," A"'),/without whitespace/);
  assert.throws(()=>run('page,product_id\n1,xyz,abc'),/Line 2/);
  assert.throws(()=>run('page,product_id\n0,xyz'),/whole number/);
  assert.throws(()=>tool.run({...sample,last:'9999999'}),/Expected last page/);
});
test('saved WooCommerce JSON appends only safe exact IDs with an explicit page number',()=>{
  const append=(base,page,json)=>tool.appendRestPage({base,page,json});
  const {projected,count}=append(sample.src,'1','[{"id":123,"name":"PRIVATE"},{"id":"0007"},{"id":"9007199254740993"}]');
  assert.equal(count,3);
  assert.equal(projected,'page,product_id\n1,123\n1,0007\n1,9007199254740993');
  assert.deepEqual(append('page\tproduct_id\r\n','2','[{"id":7}]'),{projected:'page\tproduct_id\r\n2\t7',count:1});
  assert.deepEqual(append('page\tproduct_id\r\n1\t7','2','[{"id":7}]'),{projected:'page\tproduct_id\r\n1\t7\r\n2\t7',count:1});
  assert.throws(()=>append(projected,'1','[{"id":22}]'),/already has rows/);
  assert.throws(()=>append('','2','[{"id":9007199254740993}]'),/safe-integer/);
  assert.throws(()=>append('','2','[{"id":"000"}]'),/positive/);
  assert.throws(()=>append('','2','{"data":[{"id":2}]}'),/nonempty JSON array/);
  assert.throws(()=>append('','','[{"id":2}]'),/Request page/);
});
