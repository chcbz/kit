'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-zip-handoff.js','utf8')+'\nKitPack.find(t=>t.id==="zip-delivery-case-collision-review")',{TextDecoder,TextEncoder});
for(const [label,alias,kind] of [['case','Guide.txt','ASCII letter case'],['NFC','cafe\u0301.txt','Unicode NFC']]){
 const name=label==='case'?'guide.txt':'café.txt';
 for(const reversed of [false,true])test(label+' alias alongside an exact destination, reversed='+reversed,()=>{
  const pair=[name,alias];if(reversed)pair.reverse();
  const data={entries:name,target:[pair[0],pair[0],pair[1]].join('\n')};
  const out=tool.run(data),csv=tool.reviewCsv(data);
  assert.ok(out.includes('Findings: 2.')&&out.includes('part 1 ('+kind+')'),out);
  assert.equal(csv,'source,line,other_source,other_line,issue_code\r\narchive,1,destination,'+(reversed?3:1)+',existing_same_path\r\narchive,1,destination,'+(reversed?1:3)+',existing_folded_path\r\n');
 });
}
test('a group of exact copies does not invent aliases or repeat rows',()=>{
 assert.match(tool.run({entries:'doc',target:'doc\ndoc'}),/Findings: 1\./);
 assert.match(tool.run({entries:'doc',target:'DOC\nDoc'}),/Findings: 1\./);
});
