'use strict';
const A=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),vm=require('node:vm');
const {glb}=require('../../ops/gltf-extension-fixture.cjs');
const [t]=vm.runInNewContext(fs.readFileSync(require.resolve('./free-gltf-extension-gate.js'),'utf8')+';KitPack',
 {TextDecoder,TextEncoder,DataView});
const manifest=t.fields[0][2],fake=(used,required)=>JSON.stringify({asset:{version:'2.0'},extensionsUsed:used,extensionsRequired:required});
test('required, optional, blank inventory and subset findings stay separate',()=>{
 A.match(t.run({manifest,support:'-'}),/Required outside.*KHR_draco_mesh_compression\.\nOptional outside.*KHR_texture_basisu/);
 A.match(t.run({manifest,support:''}),/Inventory only/);
 A.match(t.run({manifest:fake([],['EXT_example']),support:'EXT_example'}),/required but absent from used: EXT_example/);
});
test('EXT declaration is not interchangeable with KHR support',()=>{
 A.match(t.run({manifest:fake(['EXT_meshopt_compression'],['EXT_meshopt_compression']),support:'KHR_meshopt_compression'}),/Required outside.*EXT_meshopt_compression/);
 A.throws(()=>t.run({manifest:fake(['EXT_test','EXT_test'],[]),support:''}),/distinct/);
});
test('GLB import does not read the BIN header or payload and keeps only top-level declarations',async()=>{
 const bin=Buffer.alloc(64,0x38),bytes=glb(manifest,bin),reads=[];
 const file=new Blob([bytes]);
 const got=await t.readLocal({size:file.size,slice(a,b){reads.push([a,b]);return file.slice(a,b);}});
 A.equal(got,manifest);A.ok(reads.every(([,end])=>end<=bytes.length-bin.length-8));
 A.ok(t.isFictionalRun({manifest:got}));
 const text=await t.readLocal(new Blob([JSON.stringify({asset:{version:'2.0',generator:'private'},extras:{customer:'secret'}})]));
 A.doesNotMatch(text,/private|secret/);
});
test('reject truncated chunks, changed file lengths and non-UTF8',async()=>{
 const bytes=glb(manifest);
 await A.rejects(t.readLocal(new Blob([bytes.subarray(0,-1)])),/complete GLB/);
 bytes.writeUInt32LE(3,12);
 await A.rejects(t.readLocal(new Blob([bytes])),/first JSON chunk/);
 await A.rejects(t.readLocal(new Blob([Buffer.from([255,255,255,255])])),/UTF-8/);
});
test('meshopt comparison agrees with required-name checks for all four receivers',()=>{
 const names=['EXT_meshopt_compression','KHR_meshopt_compression'];
 for(const [mode,allowed] of [['EXT',[names[0]]],['KHR',[names[1]]],['neither',[]],['both',names]]){
  const summary=t.compareMeshopt(mode);
  for(const name of names){
   const result=t.run({manifest:fake([name],[name]),support:allowed.join('\n')||'-'});
   const missing=!allowed.includes(name);
   A.ok(summary.includes(name.slice(0,3)+' variant: '+(missing?'missing '+name:'all required names listed')+'.'));
   A.ok(result.includes('Required outside the supplied support list: '+(missing?name:'none')+'.'));
   A.equal(result.includes('Name mismatch:'),missing&&allowed.length===1);
  }
 }
});
test('duplicate root declarations cannot erase required extensions on paste or file import',async()=>{
 const repeated=String.raw`{"asset":{"version":"2.0"},"extensionsUsed":["KHR_draco_mesh_compression"],"extensionsRequired":["KHR_draco_mesh_compression"],"extensionsRequir\u0065d" : []}`;
 A.throws(()=>t.run({manifest:repeated,support:'-'}),/Duplicate top-level extensionsRequired/);
 for(const input of [repeated,glb(repeated)])await A.rejects(t.readLocal(new Blob([input])),/Duplicate top-level extensionsRequired/);
 for(const key of ['asset','extensionsUsed']){
  const json='{"'+key+'":null,'+manifest.slice(1);
  A.throws(()=>t.run({manifest:json}),new RegExp('Duplicate top-level '+key));
 }
 const safe=JSON.stringify({...JSON.parse(manifest),extras:[{extensionsRequired:[],label:'"}] "extensionsRequired": \\'}],note:'extensionsRequired'});
 A.match(t.run({manifest:safe,support:'-'}),/Required outside.*KHR_draco_mesh_compression/);
});
test('both key positions use original file bytes including BOM, UTF-8, CRLF and GLB framing',async()=>{
 const first='"extensionsUsed"',second=String.raw`"extensionsU\u0073ed"`;
 const text='\uFEFF  {\r\n"asset":{"version":"2.0"},"extras":"🌐汉字",'+first+':[],\r\n'+second+':[]}';
 const bytes=Buffer.from(text);
 for(const file of [bytes,glb(text)]){
  const offsets=[first,second].map(k=>file.indexOf(k));
  await A.rejects(t.readLocal(new Blob([file])),err=>err.message.includes('File byte offsets (zero-based): '+offsets.join(' and ')+'.'));
 }
 const pos=[first,second].map(k=>text.indexOf(k)+1);
 A.throws(()=>t.run({manifest:text}),err=>err.message.includes('Editor positions (one-based UTF-16): '+pos.join(' and ')+'.'));
});
