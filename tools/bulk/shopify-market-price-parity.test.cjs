'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-shopify-market-price-parity.js');
const tool=globalThis.KitPack[0];
const fixture=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
test('joins reordered rows by exact variant and country, with positional findings only',()=>{
 assert.equal(tool.run(fixture),tool.expected);
 assert.doesNotMatch(tool.expected,/24\.50|gid:\/\/|EUR|USD/);
});
test('decimal strings are exact, null is not zero, and mixed currencies block both comparisons',()=>{
 const header=fixture.preview.split('\n')[0];
 const table=(currency,price,compare)=>header+'\r\ngid://shopify/ProductVariant/800\tDE\t'+currency+'\t'+price+'\t'+compare+'\r\n';
 const preview=table('EUR','9007199254740992.01','none');
 assert.match(tool.run({preview,readback:table('EUR','9007199254740992.02','0')}),/PRICE_DIFF, COMPARE_AT_DIFF/);
 const result=tool.run({preview,readback:table('USD','9007199254740992.01','0')});
 assert.match(result,/CURRENCY_DIFF/);
 assert.doesNotMatch(result,/PRICE_DIFF|COMPARE_AT_DIFF/);
 assert.match(tool.run({preview,readback:table('EUR','09007199254740992.0100','none')}),/Equal pairs: 1/);
});
test('invalid or ambiguous rows fail the entire comparison with safe physical positions',()=>{
 assert.throws(()=>tool.run({...fixture,readback:fixture.readback.replace('\t30\t40','\t30\t')}),/Readback line 2: invalid row/);
 assert.throws(()=>tool.run({...fixture,preview:fixture.preview+'\n'+fixture.preview.split('\n')[1]}),/Preview line 6: duplicate.*line 2/);
 assert.throws(()=>tool.run({...fixture,readback:fixture.readback.replace('variant_gid','sku')}),/Readback: use the exact/);
});
test('fictional inputs and mixed sample/real pairs do not count as genuine use',()=>{
 assert.equal(tool.isFictionalRun({...fixture,readback:fixture.readback.replace('701','801')}),true);
 assert.equal(tool.isFictionalRun({preview:fixture.preview.replaceAll('701','801'),readback:fixture.readback.replaceAll('701','801')}),false);
});
