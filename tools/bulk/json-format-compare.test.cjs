const test=require('node:test'),assert=require('node:assert/strict');
require('./free-json-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='json-i-json-duplicate-member-review');
const compare=require('./json-duplicate-navigator.js');
const check=(a,b)=>compare(a,b,s=>t.nfcPairs(s));
test('Formatting keeps repeated names, exact numbers and escaped strings',()=>{
 const raw=String.raw`{"a":-0,"a":1e+20,"id":9007199254740993,"s":"a \" b\\c"}`;
 assert.equal(check(raw,'\n  '+raw.replaceAll(':',':\t').replaceAll(',',',\n ')+'\r\n'),null);
 assert.deepEqual(check('{"a":1,"a":2}','{ "a": 2 }'),{token:4,original:6,copy:8});
 for(const [a,b] of [['-0','0'],['1e+20','1E20'],['9007199254740993','9007199254740992'],['"a b"','"ab"'],['"é"','"\\u00e9"'],['{"x":0,"y":1}','{"y":1,"x":0}']])assert.ok(check(a,b));
 assert.deepEqual(check('["😀",1]','[ "😀", 2]'),{token:4,original:7,copy:9});
});
test('Reject invalid JSON and out-of-budget inputs before reporting a match',()=>{
 for(const s of ['1 2','[0,]','"bad\\q"','[NaN]',' '.repeat(50000)+'1','['.repeat(71)+'1'+']'.repeat(71)])assert.throws(()=>check('12',s));
});
const pretty=s=>compare.preview(s,x=>t.nfcPairs(x));
test('Indentation retains raw strings, duplicate names, number spellings and empty containers',()=>{
 const input=String.raw`{"x":9007199254740993,"x":-0,"\u0078":[1e+20," } , \" [ : ",{},[]]}`;
 const output=pretty(input);
 assert.equal(output,String.raw`{
  "x": 9007199254740993,
  "x": -0,
  "\u0078": [
    1e+20,
    " } , \" [ : ",
    {},
    []
  ]
}`);
 assert.equal(pretty(output),output);
 for(const s of [' [null,true,false] ','"<b>not markup</b>"','  -0 ','1.0E-009','{"a":[],"a":{}}'])
   assert.equal(check(s,pretty(s)),null);
});
test('No partial preview for invalid or over-budget JSON',()=>{
 assert.throws(()=>pretty('{"x":1,}'));
 assert.throws(()=>pretty('['.repeat(71)+'0'+']'.repeat(71)));
 assert.throws(()=>pretty('['+'0,'.repeat(12000)+'0]'),/Indented output/);
 assert.equal(pretty('"'+ 'x'.repeat(49998)+'"').length,50000);
});
