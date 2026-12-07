const test=require('node:test');
const assert=require('node:assert/strict');
require('./commerce.js');
const tool=KitPack.find(t=>t.id==='variant-option-collisions');
const run=rows=>tool.run({csv:'product,color,size,sku\n'+rows});

test('distinguishes slash-bearing fields and locates every occurrence',()=>{
  assert.equal(run('Camp / Trail,Blue,M,001\nCamp / Trail,blue,m,002\nCamp,Trail / Blue,M,003\nCamp,trail / blue,M,004\nCamp / Trail,Blue,M,001'),
    'Product "Camp / Trail" · Color "Blue" · Size "M": "001" [data rows 1, 5]; "002" [data row 2]\n'+
    'Product "Camp" · Color "Trail / Blue" · Size "M": "003" [data row 3]; "004" [data row 4]');
});
test('repeats of the same SKU do not conflict; distinct case spellings do',()=>{
  assert.equal(run('A,B,C,S\na,b,c,S'),'No conflicting variant assignments.');
  assert.match(run('A,B,C,S\na,b,c,s'),/"S" \[data row 1\]; "s" \[data row 2\]/);
});
test('malformed identifiers point back to the offending record',()=>{
  assert.throws(()=>run('A,B,C,S\na,b,c,"one\ntwo"'),/SKU at data row 2 must be on one line/);
  assert.throws(()=>run('A,B,C,S\na,,c,s'),/Color at data row 2 is missing/);
});
