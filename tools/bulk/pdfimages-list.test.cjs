'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-pdf-package-handoff.js');
const t=KitPack.find(x=>x.id==='pdfimages-effective-ppi-review');
const list=t.fields[0][2].replace(/\n/g,'\r\n');
const wide=Buffer.from('\ufeff'+list,'utf16le');
test('PowerShell and UTF-8 text agree without changing the source line endings',()=>{
 for(const buf of [wide,Buffer.from(wide).swap16(),Buffer.from(list),Buffer.from('\ufeff'+list)]){
  const value=t.decodeTextFile(Uint8Array.from(buf).buffer);
  assert.equal(value,list);t.validateTextFile(value);
  assert.equal(t.run({list:value,target:'600'}),t.expected);
  assert.ok(t.isFictionalRun({list:value}));
 }
});
test('reject binary, broken UTF-16, guessed wide text and invalid listings',()=>{
 for(const bad of [wide.subarray(0,-1),wide.subarray(2),Buffer.from([0xff,0xfe,0x00,0xd8]),Buffer.from('text\ufffd'),Buffer.from('%PDF-1.7')])
  assert.throws(()=>t.decodeTextFile(bad));
 for(const bad of ['PS> '+list,list+'other report',list+list,'x'.repeat(50001)])assert.throws(()=>t.validateTextFile(bad));
});

test('compare a misplaced scan to its target without inferring the paper size',()=>{
 const scan=ppi=>list.replace('6000  6000','2550  3300').replace('500   500',ppi);
 const report=ppi=>t.run({list:scan(ppi),target:'300'});
 assert.match(report('96 96'),/26\.56 × 34\.38 in \(not page size\)\.\nFull raster limits at 300 PPI: 8\.5 × 11 in/);
 assert.match(report('300 150'),/8\.5 × 22 in/);
 assert.doesNotMatch(report('inf 96'),/Estimated full image/);
 assert.doesNotMatch(report('301 301'),/Estimated full image/);
 assert.match(report('9999999 150'),/<0\.01 × 22 in/);
 assert.equal(t.reviewCsv({list:scan('96 96'),target:'300'}),'physical_page,poppler_image_number,issue_code\r\n1,0,below_both\r\n');
});

test('the Poppler three-page exercise is excluded but changes still count',()=>{
 const list=t.ppiScan;
 assert.ok(t.isFictionalRun({list:list.replace(/\n/g,'\r\n')}));
 assert.ok(!t.isFictionalRun({list:list.replace('2550','2551')}));
 assert.equal(t.reviewCsv({list,target:'300'}),'physical_page,poppler_image_number,issue_code\r\n1,0,rounded_boundary\r\n2,1,below_both\r\n3,2,below_both\r\n');
});
