'use strict';
// Regression: removing maxlength to keep pasted text intact gives the native
// property a value of -1. File pickers must use the same limit as the runner.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

for(const [moduleName,pickerId] of [
 ['srt-file-import','picker'],
 ['delivery-manifest-import','manifest-src'],
 ['audacity-file-import','audacity-file']
]){
 for(const legacy of [false,true]){
  test(moduleName+' reads '+(legacy?'legacy maxlength':'data-kit-text-limit'),async()=>{
   const nodes=new Map();
   function el(id){
    if(!nodes.has(id))nodes.set(id,{
     value:'',disabled:false,events:{},dataset:legacy?{}:{kitTextLimit:'8'},maxLength:legacy?8:-1,
     hasAttribute(){return false;},dispatchEvent(){},
     addEventListener(type,fn){this.events[type]=fn;}
    });
    return nodes.get(id);
   }
   const picker=el(pickerId);
   vm.runInNewContext(fs.readFileSync(require.resolve('./'+moduleName+'.js'),'utf8'),{
    document:{getElementById:el,querySelector:()=>picker},
    KitPack:[{id:'delivery-hash-compare',validateManifest(){}},{id:'audacity-label-ranges',run(){}}],
    TextDecoder,Event,DOMException
   });
   let reads=0;
   async function load(content){
    const file=new Blob([content]);
    picker.files=[{size:file.size,arrayBuffer(){reads++;return file.arrayBuffer();}}];
    await picker.events.change();
   }
   await load('12345678');
   assert.equal(el('f-src').value,'12345678');
   await load('123456789');
   assert.doesNotMatch(el('tool-status').textContent,/opened locally/);
   assert.notEqual(el('f-src').value,'123456789');
   await load('x'.repeat(36));
   assert.equal(reads,2,'reject oversized files before reading bytes');
   await load('ok');
   assert.equal(el('f-src').value,'ok');
  });
 }
}
