'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const verify=require('../../public/redirect-desk/verify-signoff.js');

test('exports matching URL rows separately from the known in-file warnings without changing the full export',()=>{
  const sheet=verify.rugSheet+'\n/old-light,/products/light,3,/products/light,\n/old-missing,/missing,4,/missing,';
  const revision=verify.rugLoop+'\n/old-light,/products/light';
  const {rows,followups}=verify.review(sheet,revision);
  const opts={followups,old:'https://old.example',next:'https://new.example'};
  assert.deepEqual(verify.launchRows(rows,followups,'warning').map(r=>r.source),['/old-rug']);
  assert.deepEqual(verify.launchRows(rows,followups,'no-warning').map(r=>r.source),['/old-light']);
  const all=verify.launchWorksheet(rows,opts);
  const warning=verify.launchWorksheet(rows,{...opts,scope:'warning'});
  const noWarning=verify.launchWorksheet(rows,{...opts,scope:'no-warning'});
  assert.match(all,/old-rug/);assert.match(all,/old-light/);assert.doesNotMatch(all,/old-missing/);
  assert.match(warning,/https:\/\/old\.example\/old-rug/);assert.match(warning,/redirect loop/);assert.doesNotMatch(warning,/old-light/);
  assert.match(noWarning,/https:\/\/new\.example\/products\/light/);assert.doesNotMatch(noWarning,/old-rug|redirect loop/);
  assert.equal(warning.split('\r\n')[0],all.split('\r\n')[0]);
  assert.throws(()=>verify.launchRows(rows,followups,'passed'),/scope/);
});
