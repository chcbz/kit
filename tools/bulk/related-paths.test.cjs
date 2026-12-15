'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
test('Multiple related paths must share one definition instead of overwriting each other',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../../ops/build-bulk.cjs'),'utf8');
 const block=source.split('  const related={')[1].split('  }[t.id];')[0];
 const names=new Set();
 for(const [,key] of block.matchAll(/^\s*['"]([a-z0-9-]+)['"]\s*:/gm)){
   assert(!names.has(key),'Duplicate related links key: '+key);
   names.add(key);
 }
 assert(names.has('png-ihdr-sample-depth-readback'));
});
