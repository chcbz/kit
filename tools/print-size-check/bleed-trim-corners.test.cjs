'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const ctx={};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../bulk/print.js'),'utf8'),ctx);
const tool=ctx.KitPack.find(t=>t.id==='asymmetric-bleed-artboard');
function check(input,board,tl,br) {
  a.equal(tool.run(input),[
    'Artboard: '+board+' mm',
    'Trim origin from artboard top left: ('+tl+') mm',
    'Bottom-right trim corner (X from left, Y from top): ('+br+') mm',
  ].join('\n'));
}
test('original built-in example keeps its input and top-left output',()=>{
  const input=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
  a.deepEqual(input,{w:'210',h:'297',left:'3',right:'5',top:'4',bottom:'3'});
  check(input,'218 × 304','3, 4','213, 301');
  a.equal(tool.run(input),tool.expected);
});
test('non-symmetric edges place right and bottom rulers at artboard minus those edges',()=>{
  check({w:'90',h:'130',left:'6',right:'2',top:'7',bottom:'10'},'98 × 147','6, 7','96, 137');
});
test('zero bleed makes the trim frame coincide with the whole artboard',()=>{
  check({w:'80',h:'110',left:'0',right:'0',top:'0',bottom:'0'},'80 × 110','0, 0','80, 110');
});
test('decimal units use the same top-left physical coordinate system',()=>{
  check({w:'88.75',h:'55.25',left:'1.75',right:'3.5',top:'0.5',bottom:'2.25'},'94 × 58','1.75, 0.5','90.5, 55.75');
});
