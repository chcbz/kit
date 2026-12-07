const test=require('node:test');
const assert=require('node:assert/strict');
require('./media.js');
const run=(src,limit)=>KitPack.find(x=>x.id==='prompter-card-breaks').run({src,limit});
test('reports the physical input line including blank CRLF lines without echoing script',()=>{
 assert.throws(()=>run('\r\nHello there\r\n \r\n'+Array(100).fill('private').join(' '),2),
  {message:'Input line 4 has 100 words; limit is 2. Split the line or raise the limit.'});
});
test('keeps whole spoken lines on cards and ignores blank separators',()=>{
 assert.equal(run('Welcome back everyone.\n\nOur next story begins.',5),'CARD 1\nWelcome back everyone.\n\nCARD 2\nOur next story begins.');
});
