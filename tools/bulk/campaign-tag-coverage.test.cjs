'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./commerce.js');
const tool=globalThis.KitPack.find(x=>x.id==='campaign-tag-coverage');
const clean='https://shop.example/?utm_source=letter&utm_medium=email&utm_campaign=spring';
const head='source_line,parameter,issue\r\n';
test('Umami walkthrough keeps the multiline title and changes only two destination tags',()=>{
 const {umamiBefore:before,umamiAfter:after}=tool.quickDemos;
 assert.deepEqual({...before,links:before.links.replace('utm_medium=email\n','utm_medium=email&utm_campaign=launch\n').replace('&utm_source=partner','')},after);
 assert.equal(tool.reviewCsv(before),head+'2,utm_campaign,missing\r\n4,utm_source,repeated\r\n');
 assert.equal(tool.reviewCsv(after),head);
 for(const {links} of [before,after]){
  assert.equal(tool.isFictionalRun({links:'\uFEFF'+links.replaceAll('\n','\r\n')+'\r\n'}),true);
  assert.equal(tool.isFictionalRun({links:links.replace('shop.example','real.example')}),false);
 }
});
test('findings preserve physical lines and distinguish missing, blank and duplicate tags',()=>{
 const links=clean+'\r\n  \r\nhttps://shop.example/?utm_source=private&ut%6d_source=%20&utm_medium=email#utm_campaign=private';
 assert.equal(tool.run({links}),'Row 1: complete\nRow 3: empty utm_source; repeated utm_source; missing utm_campaign');
 assert.equal(tool.reviewCsv({links}),head+'3,utm_source,empty\r\n3,utm_source,repeated\r\n3,utm_campaign,missing\r\n');
 assert.equal(tool.reviewCsv({links:clean}),head);
});
test('invalid input identifies the affected line without echoing its URL',()=>{
 for(const invalid of ['javascript:private','https://u:private@shop.example/','https://shop.example/has private','https:private']){
  for(const check of [tool.run,tool.reviewCsv]){
   assert.throws(()=>check({links:clean+'\n\n'+invalid}),e=>/^Input line 3:/.test(e.message)&&!e.message.includes('private'));
  }
 }
});
test('approved values compare decoded query values exactly, without leaking either value',()=>{
 const links=clean.replace('letter','May%2BLaunch')+'\n'+clean.replace('letter','May+Launch')+'\n'+clean.replace('letter','may%2BLaunch');
 const settings={links,utm_source:'May+Launch',utm_medium:'email'};
 assert.equal(tool.run(settings),'Row 1: complete\nRow 2: unexpected value for utm_source\nRow 3: unexpected value for utm_source');
 assert.equal(tool.reviewCsv(settings),head+'2,utm_source,unexpected_value\r\n3,utm_source,unexpected_value\r\n');
 assert.equal(tool.reviewCsv({links:clean+'&utm_source=letter',utm_source:'private'}),head+'1,utm_source,repeated\r\n');
 assert.throws(()=>tool.run({links:clean,utm_source:' private '}),e=>/surrounding whitespace/.test(e.message)&&!e.message.includes('private'));
});
test('CSV destination headings select only destinations and retain physical positions',()=>{
 const links='\ufeffLink,Title,Destination URL,,Status\r\nhttps://short.example/a,"PRIVATE\r\nTITLE",https://shop.example/?utm_source=letter&utm_medium=email,,Active\r\nhttps://short.example/b,,"'+clean+'",,Active';
 const input={links,format:'csv'};
 assert.equal(tool.run(input),'Row 2: missing utm_campaign\nRow 4: complete');
 assert.equal(tool.reviewCsv(input),head+'2,utm_campaign,missing\r\n');
 assert.equal(tool.reviewCsv({...input,links:links.replace('Destination URL','Long URL')}),head+'2,utm_campaign,missing\r\n');
 assert.equal(tool.reviewCsv({links:'url,Notes\n'+clean+',"one,two"',format:'csv'}),head);
 assert.equal(tool.isFictionalRun({links:'\ufeff'+tool.csvFixture.replaceAll('\n','\r\n')+'\r\n'}),true);
 assert.equal(tool.isFictionalRun({links}),false);
});
test('CSV does not guess duplicate destinations or echo malformed cell values',()=>{
 for(const col of ['Destination URL,Long URL','url,url','Link,Alias'])assert.throws(()=>tool.run({links:col+'\n'+clean+','+clean,format:'csv'}),/exactly one destination column/);
 assert.throws(()=>tool.run({links:'url,Note\n'+clean,format:'csv'}),/Input line 2: CSV column count/);
 for(const value of ['', 'https://secret:private@shop.example/','https://secret.example/ has private'])
  assert.throws(()=>tool.run({links:'url,Note\n'+value+',some text',format:'csv'}),e=>/^Input line 2:/.test(e.message)&&!/secret|private/.test(e.message));
});
