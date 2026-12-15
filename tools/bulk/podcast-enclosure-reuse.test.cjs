'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-delivery.js');
const tool=KitPack.find(t=>t.id==='podcast-rss-enclosure-attribute-check');
const project=groups=>({src:['enclosure_count,url,length,type',...tool.projectItems(groups)].join('\n')});
const row=(n,suffix='')=>['https://private.invalid/'+n+'.mp3'+suffix,'9000','audio/mpeg'];
test('distinguish multiple tags per item, repeated links across items and missing attributes',()=>{
 const input=project([[[row(1)[0],null,null]],[row(2),row(2)],[row(3)],[row(3)]]);
 assert.equal(tool.reviewCsv(input),'item,finding\r\n1,length_missing\r\n1,type_missing\r\n2,enclosure_multiple_same_url\r\n4,url_reused_from_item_3\r\n');
 assert.equal(tool.run(input),tool.run(tool.quickDemos.reuse));
 assert(!tool.isFictionalRun(input));
 assert(tool.isFictionalRun(tool.quickDemos.reuse));
 assert.doesNotMatch(input.src+tool.reviewCsv(input),/private|9000|audio/);
});
test('compare only exact usable URLs from single enclosures and preserve independent errors',()=>{
 const input=project([[row(1),row(2)],[row(2)],[row(2,'?v=1')],[[row(2)[0],'0',null]],[],[row(2)]]);
 assert.equal(tool.reviewCsv(input),'item,finding\r\n1,enclosure_multiple\r\n4,url_reused_from_item_2\r\n4,length_invalid\r\n4,type_missing\r\n5,enclosure_missing\r\n6,url_reused_from_item_2\r\n');
 const bad=['https://u:p@private.invalid/feed','9000','audio/mpeg'];
 assert.doesNotMatch(tool.run(project([[bad,bad],[bad],[bad]])),/same_url|url_reused/);
});
test('reject impossible pointers and preserve all 1500 item positions',()=>{
 const {src}=project(Array.from({length:1500},()=>[row(1)]));
 assert.match(tool.reviewCsv({src}),/1500,url_reused_from_item_1/);
 assert.throws(()=>tool.run({src:src.replace('repeat:1','repeat:2')}),/Invalid first item/);
 assert.throws(()=>tool.run({src:src.replace('repeat:1','repeat:01')}),/Invalid enclosure/);
 assert.equal(tool.reviewCsv(tool.quickDemos.repaired),'item,finding\r\n');
});
