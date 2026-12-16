'use strict';
const test=require('node:test'),a=require('node:assert/strict'),{gzipSync}=require('node:zlib');
const {measure,countEntries}=require('./sitemap-size-import.js');
const read=(data,name='example.xml')=>measure(Object.assign(new Blob([data]),{name}),new AbortController().signal);
test('reject non-UTF8, doctypes, falsely labelled and truncated compressed inputs',async()=>{
 a.throws(()=>countEntries('<!DOCTYPE foo>'),/DTD/);
 a.throws(()=>countEntries('<?xml version="1.0" encoding="UTF-16"?>'),/UTF-8/);
 await a.rejects(read(Buffer.from([255])),/UTF-8/);
 await a.rejects(read('<urlset/>','bad.gz'),/signature/);
 await a.rejects(read(gzipSync('<urlset/>').slice(0,-5)),/damaged/);
 await a.rejects(read(gzipSync('')),/empty/);
});
test('8 MiB auto-count cap is separate from the 50 MiB protocol cap',async()=>{
 const size=8388609;
 a.deepEqual(await read(gzipSync(Buffer.alloc(size,32))),{bytes:size,urls:null});
 a.equal(countEntries('<'.repeat(220001)),null);
});
test('stream includes the exact last byte and stops on overflow without draining input',async()=>{
 const chunk=new Uint8Array(1024*1024);
 for(const more of [false,true]){
  let i=0,cancelled=false;
  const file={size:1,slice:()=>new Blob([' ']),stream:()=>new ReadableStream({
   pull(c){if(++i<=50)c.enqueue(chunk);else if(more)c.enqueue(new Uint8Array(1));else c.close();},
   cancel(){cancelled=true;}
  })};
  const result=measure(file,new AbortController().signal);
  if(more){await a.rejects(result,/Over 52,428,800/);a.ok(cancelled);}
  else a.deepEqual(await result,{bytes:52428800,urls:null});
 }
});
test('cancel before opening and do not accept excessive source size',async()=>{
 const ac=new AbortController();ac.abort();
 a.equal(await measure(new Blob(['test']),ac.signal),undefined);
 await a.rejects(measure({size:67108865},ac.signal),/64 MiB/);
});
