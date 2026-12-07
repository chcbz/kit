'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./commerce.js');
const tool=globalThis.KitPack.find(t=>t.id==='image-alt-backlog');
const fixture=(...rows)=>({csv:['sku,file,decorative,alt',...rows].join('\n')});
test('needs-text review keeps source row and ignores decorative and previously described images',()=>{
  const data=fixture('0001,front.jpg,no,','0001,divider.svg,yes,','0001,side.jpg,no,Side view','0002,"back, large.jpg",no,');
  assert.equal(tool.run(data),'0001: front.jpg\n0002: back, large.jpg');
  assert.equal(tool.reviewCsv(data),'\uFEFF"data_row","sku","file","proposed_alt_text","review_notes"\r\n"1","0001","front.jpg","",""\r\n"4","0002","back, large.jpg","",""\r\n');
  assert.match(tool.run(fixture('0001,divider.svg,yes,')),/Not an accessibility verdict/);
  assert.equal(tool.run({csv:tool.fields[0][2]}),tool.expected);
});
test('unknown decorative flags stop the review; formula-shaped identifiers are exported as text',()=>{
  assert.throws(()=>tool.reviewCsv(fixture('A,front.jpg,no,','A,side.jpg,,View')),/Decorative at data row 2/);
  assert.match(tool.reviewCsv(fixture('=2+3,@front.jpg,no,')),/"'=2\+3","'@front.jpg","",""/);
  assert.throws(()=>tool.run(fixture('A,"front\n.jpg",no,')),/Filename at data row 1/);
});
