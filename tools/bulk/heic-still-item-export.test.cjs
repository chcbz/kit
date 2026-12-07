'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-image-profile-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='heic-still-item-export-count-review');
const cat=(...parts)=>Buffer.concat(parts.map(x=>Buffer.from(x)));
const n=(x,w)=>{const b=Buffer.alloc(w);b.writeUIntBE(x,0,w);return b;};
const box=(type,...parts)=>{const body=cat(...parts);return cat(n(body.length+8,4),type,body);};
const full=(ver=0,flags=0)=>cat(n(ver,1),n(flags,3));
const ent=(id,type,flags=0,v=2)=>box('infe',full(v,flags),n(id,v===3?4:2),n(0,2),type,[0]);
const ref=(type,from,to,v=0)=>box(type,n(from,v?4:2),n(1,2),n(to,v?4:2));
const ftyp=box('ftyp','mif1',n(0,4),'mif1','heic','hevc');
const build=({primary=1,v=0,extra=[],inline=[],entries,refs}={})=>{
 const w=v?4:2;
 entries??=[ent(primary,'grid',0,v?3:2),ent(primary+1,'hvc1',0,v?3:2),ent(primary+2,'hvc1',0,v?3:2),ent(primary+3,'hvc1',1,v?3:2),ent(primary+4,'hvc1',0,v?3:2),ent(primary+5,'hvc1',0,v?3:2)];
 refs??=[ref('thmb',primary+2,primary,v),ref('auxl',primary+4,primary,v),ref('dimg',primary,primary+5,v)];
 return cat(ftyp,box('meta',full(),box('hdlr',full(),n(0,4),'pict'),box('pitm',full(v),n(primary,w)),box('iinf',full(v),n(entries.length,w),...entries),...inline,box('iref',full(v),...refs)),...extra);
};
test('hidden, thumbnails, auxiliary images and grid components are excluded, with no media reads',async()=>{
 const header=build(),bytes=cat(header,box('mdat',Buffer.alloc(16384)));
 const file={size:bytes.length,slice(a,b){assert.ok(b<=header.length+8);return new Blob([bytes.subarray(a,b)]);}};
 const capture=await tool.readLocal(file);
 assert.deepEqual(JSON.parse(capture),{primary:1,visible:2,excluded:4});
 assert.match(tool.run({capture,exported:'1'}),/Fewer output files/);
 assert.match(tool.run({capture,exported:'2'}),/count matches; identity is not verified/);
 assert.match(tool.run({capture,exported:'3'}),/More output files/);
});
test('32-bit item IDs retain their value',async()=>{
 const capture=await tool.readLocal(new Blob([build({primary:70000,v:1})]));
 assert.deepEqual(JSON.parse(capture),{primary:70000,visible:2,excluded:4});
});
test('never reads an inline idat payload inside the meta container',async()=>{
 const bytes=build({inline:[box('idat',Buffer.alloc(8192,0x5a))]});
 const start=bytes.indexOf('idat')+4,end=start+8192;
 const file={size:bytes.length,slice(a,b){assert.ok(b<=start||a>=end);return new Blob([bytes.subarray(a,b)]);}};
 assert.equal(JSON.parse(await tool.readLocal(file)).visible,2);
});
test('unsupported, malformed or mixed timed input fails closed',async()=>{
 const parse=bytes=>tool.readLocal(new Blob([bytes]));
 await assert.rejects(parse(build({extra:[box('moov')]})),/Timed tracks/);
 await assert.rejects(parse(build({entries:[ent(1,'hvc1'),ent(2,'zzzz')],refs:[]})),/unrecognized item type/);
 await assert.rejects(parse(build({entries:[ent(1,'hvc1'),ent(1,'hvc1')],refs:[]})),/duplicate/);
 await assert.rejects(parse(build({refs:[ref('thmb',3,999)]})),/Invalid reference destination/);
 await assert.rejects(parse(build().subarray(0,-1)),/Box length/);
});
