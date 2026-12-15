const test=require('node:test'),assert=require('node:assert/strict');
require('./free-pdf-package-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='pdf-extracted-snippet-spacing-review');
test('keep empty, count whitespace and reject absent column',()=>{
 const data={snippets:'1\tSecret\t\r\n2\tSecret\t \u00a0'};
 assert.match(t.run(data),/line 1: no extracted text supplied\.\nPage 2.*Whitespace-only field: 2 code points/);
 assert.equal(t.reviewCsv(data),'input_line,physical_pdf_page,issue_code\r\n1,1,no_extracted_text\r\n2,2,no_extracted_text\r\n');
 assert.throws(()=>t.run({snippets:'1\tSecret'}),/last tab/);
});
test('one-based Unicode positions on both sides without snippet disclosure',()=>{
 const data={snippets:'\n9\t😀Secret\ufeff\t😀\u200bSecret'};
 assert.match(t.run(data),/line 2: .*Approved contains U\+FEFF at code point 8.*Extracted contains U\+200B at code point 2/);
 assert.doesNotMatch(t.run(data)+t.reviewCsv(data),/Secret|😀/);
 assert.match(t.reviewCsv(data),/2,9,content_changed/);
});
test('fictional runs and default snapshot',()=>{
 for(const x of Object.values(t.quickDemos))assert.ok(t.isFictionalRun(x));
 assert.match(t.run(t.quickDemos.softBreak),/U\+00AD/);
 assert.equal(t.run({snippets:t.fields[0][2]}),t.expected);
});

test('OCR present on both sides: compare both readings against the same approved text',()=>{
 const x=t.quickDemos.ocrInvoice;
 assert(t.isFictionalRun(x));
 assert.match(t.run(x),/exact: 1; whitespace only: 0; content changed: 1/);
 assert.equal(t.reviewCsv(x),'input_line,physical_pdf_page,issue_code\r\n2,1,content_changed\r\n');
});
