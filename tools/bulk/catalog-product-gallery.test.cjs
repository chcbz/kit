'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-catalog-product-gallery.js');
const t=globalThis.KitPack[0], {galleryMixed:mixed,galleryControl:control}=t.quickDemos;
const heading='approved_record,observed_record,gallery_position,finding\r\n';
const json=JSON.stringify;
test('finds stale, missing and changed featured references without payloads',()=>{
 assert.equal(t.run(mixed),t.expected);
 assert.equal(t.reviewCsv(mixed),heading+'1,1,1,unexpected_gallery_reference\r\n2,2,,featured_differs\r\n2,2,2,missing_gallery_reference\r\n');
 assert.match(t.run(control),/matches: 2\./);
 assert.equal(t.reviewCsv(control),heading);
});
test('checks only approved scope and treats absent captures as unverified',()=>{
 const approved=json([{sku:'0001',featured:null,gallery:[]}]);
 const input={approved,observed:json([{sku:'1',featured:null,gallery:[]}])};
 assert.match(t.run(input),/compared: 0.*Outside-scope observed SKU groups: 1/);
 assert.equal(t.reviewCsv(input),heading+'1,,,missing_product_capture\r\n');
 assert.match(t.run({...input,observed:'[]'}),/destination product row unverified/);
 assert.throws(()=>t.run({approved:'[]',observed:'[]'}),/at least one/);
});
test('blocks malformed snapshots without exposing keys and skips ambiguous duplicates',()=>{
 const r={sku:'Private',featured:null,gallery:['secret','secret']};
 assert.equal(t.reviewCsv({approved:json([r]),observed:json([r])}),heading+'1,1,,repeated_gallery_reference\r\n');
 assert.equal(t.reviewCsv({approved:json([r]),observed:json([r,r])}),heading+'1,,,duplicate_product_capture\r\n,1,,duplicate_product_capture\r\n,2,,duplicate_product_capture\r\n');
 assert.throws(()=>t.run({approved:json([{...r,featured:5}]),observed:'[]'}),/Approved row 1: require sku, featured/);
 assert.throws(()=>t.run({approved:json([{...r,gallery:['x\n']}]),observed:'[]'}),/Approved row 1/);
});
test('reordered/reformatted snippets are excluded but genuine inputs remain distinct',()=>{
 for(const input of [mixed,control]){
  const reformat=v=>json(JSON.parse(v).reverse().map(r=>({...r,gallery:r.gallery.reverse()})));
  assert.equal(t.isFictionalRun({approved:'\uFEFF'+reformat(input.approved),observed:reformat(input.observed)+'\r\n'}),true);
 }
 assert.equal(t.isFictionalRun({...control,observed:control.observed.replace('3.jpg','other.jpg')}),false);
});
test('paste-first worksheet preserves literal SKU, first physical line and gallery positions',()=>{
 const a='sku\trole\timage_ref\r\n001\tgallery\told.jpg\r\n\r\n1\tnone\t\r\n001\tfeatured\tcover.jpg';
 const b='sku\trole\timage_ref\n1\tnone\t\n001\tfeatured\tcover.jpg\n001\tgallery\tnew.jpg';
 const input={approved:a,observed:b};
 assert.equal(t.reviewCsv(input),heading+'2,3,1,missing_gallery_reference\r\n2,3,1,unexpected_gallery_reference\r\n');
 assert.match(t.run(input),/compared: 2; exact featured and gallery matches: 1/);
 assert.match(t.run(input),/approved gallery reference absent \(gallery position 1\) \[approved TSV line 2\]/);
 assert.match(t.run(input),/extra gallery reference in readback \(gallery position 1\) \[observed TSV line 4\]/);
});
test('featured differences and gallery findings cite only known worksheet lines',()=>{
 const a='sku\trole\timage_ref\n001\tgallery\ta.jpg\n\n001\tfeatured\tprivate-cover.jpg';
 const b='sku\trole\timage_ref\n001\tfeatured\tother.jpg\n001\tgallery\ta.jpg';
 assert.match(t.run({approved:a,observed:b}),/featured image reference differs \[approved TSV line 4; observed TSV line 2\]/);
 const mixed={approved:a,observed:json([{sku:'001',featured:null,gallery:[]}])};
 assert.match(t.run(mixed),/featured image reference differs \[approved TSV line 4\]/);
 assert.doesNotMatch(t.run(mixed),/observed TSV|private-cover|a\.jpg/);
 assert.equal(t.reviewCsv(mixed),heading+'2,1,,featured_differs\r\n2,1,1,missing_gallery_reference\r\n');
});
test('worksheets and JSON can be paired without counting fictional inputs as real usage',()=>{
 const {approved,observed}=t.sheets;
 assert.equal(t.reviewCsv({approved,observed:mixed.observed}),heading+'2,1,1,unexpected_gallery_reference\r\n3,2,,featured_differs\r\n3,2,2,missing_gallery_reference\r\n');
 assert.equal(t.isFictionalRun({approved:'\uFEFF'+approved.replace(/\n/g,'\r\n'),observed}),true);
 assert.equal(t.isFictionalRun({approved,observed:observed.replace('2.jpg','private.jpg')}),false);
});
test('does not treat an unverified blank or contradictory roles as evidence of a clear',()=>{
 const h='sku\trole\timage_ref\n',approved=h+'X\tnone\t';
 assert.throws(()=>t.validateTsvFile('observed',h+'X\tgallery\t'),/line 2: use exact SKU/);
 assert.throws(()=>t.run({approved:h+'X\tnone\t\nX\tgallery\tfile.jpg',observed:'[]'}),/conflict/);
 assert.throws(()=>t.run({approved,observed:h+'X\tfeatured\ta\nX\tfeatured\tb'}),/conflict/);
 assert.equal(t.reviewCsv({approved,observed:h}),heading+'2,,,missing_product_capture\r\n');
});
test('Maho public clone example identifies only the two missing references and is excluded from run counts',()=>{
 const {galleryCloneMissing:bad,galleryCloneControl:fixed}=t.quickDemos;
 assert.equal(t.reviewCsv(bad),heading+'1,1,1,missing_gallery_reference\r\n1,1,2,missing_gallery_reference\r\n');
 assert.equal(t.reviewCsv(fixed),heading);
 assert.match(t.run(fixed),/exact featured and gallery matches: 1/);
 assert.equal(t.isFictionalRun(bad),true);
 assert.equal(t.isFictionalRun(fixed),true);
});
