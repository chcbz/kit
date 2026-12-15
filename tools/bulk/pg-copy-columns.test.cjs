'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),resolve=require('./pg-copy-columns.js');
test('COPY identifiers are not CSV header labels',()=>{
 assert.deepEqual(resolve(' sku, Name ,"Name","Color, code", "a""b",_A$2'),['sku','name','Name','Color, code','a"b','_a$2']);
 assert.deepEqual(resolve('" 名称 ",\n"'+ '中'.repeat(21)+'"'),[' 名称 ','中'.repeat(21)]);
 for(const input of ['','sku,','sku,,id','sku,name,Name','a,"a"','""','"x','(a,b)','a.b','a;','COPY t (a)','name -- note','"a\nb"','["id"]','"'+ '中'.repeat(22)+'"','a'.repeat(64),'a'.repeat(70001),'Å'])
  assert.throws(()=>resolve(input));
 const many=Array.from({length:1000},(_,i)=>'a'+i).join(',');
 assert.equal(resolve(many).length,1000);
 assert.throws(()=>resolve(many+',a1000'));
});
