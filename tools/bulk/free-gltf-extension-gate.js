'use strict';
(()=>{
 const a='KHR_draco_mesh_compression',b='KHR_texture_basisu';
 const example=JSON.stringify({asset:{version:'2.0'},extensionsUsed:[a,b],extensionsRequired:[a]},null,2);
 const control=JSON.stringify({asset:{version:'2.0'},extensionsUsed:[a,b],extensionsRequired:[]},null,2);
 const token=/^[A-Za-z][A-Za-z0-9_]{0,127}$/;
 const trim=s=>String(s??'').replace(/^\uFEFF/,'').trim();
 function names(value,label){
  if(value===undefined)return [];
  if(!Array.isArray(value)||value.length>256||value.some(x=>typeof x!=='string'||!token.test(x))||new Set(value).size!==value.length)
   throw Error(label+' must be a list of distinct extension names.');
  return value;
 }
 // Scan only after syntax validation. JSON.parse alone silently keeps the last list.
 function checkRootKeys(text,offset){
  let depth=0;
  const seen=new Map();
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(c==='{'||c==='[')depth++;
   else if(c==='}'||c===']')depth--;
   else if(c==='"'){
    const start=i++;
    while(i<text.length&&text[i]!=='"'){
     if(text[i]==='\\')i++;
     i++;
    }
    if(depth!==1)continue;
    let j=i+1;
    while(j<text.length&&/\s/.test(text[j]))j++;
    if(text[j]!==':')continue;
    const name=JSON.parse(text.slice(start,i+1));
    if(!['asset','extensionsUsed','extensionsRequired'].includes(name))continue;
    if(seen.has(name)){
     const first=seen.get(name);
     const position=offset===undefined
       ?'Editor positions (one-based UTF-16): '+(first+1)+' and '+(start+1)
       :'File byte offsets (zero-based): '+[first,start].map(i=>offset+new TextEncoder().encode(text.slice(0,i)).length).join(' and ');
     throw Error('Duplicate top-level '+name+'. '+position+'. Check the opening quotes in the original source.');
    }
    seen.set(name,start);
   }
  }
 }
 function parse(raw,offset){
  const text=trim(raw);
  if(!text||text.length>524288)throw Error('Open glTF 2.0 JSON of up to 512 KiB.');
  let doc;try{doc=JSON.parse(text);}catch{throw Error('Invalid glTF JSON.');}
  checkRootKeys(String(raw),offset);
  if(doc?.asset?.version!=='2.0'||Array.isArray(doc))throw Error('Expected a glTF 2.0 asset.');
  return {used:names(doc.extensionsUsed,'extensionsUsed'),required:names(doc.extensionsRequired,'extensionsRequired')};
 }
 async function readLocal(file,stale=()=>false){
  const limit=524288;
  async function bytes(at,len){
   if(stale()||at+len>file.size)throw Error('Incomplete or canceled local GLB read.');
   const data=await file.slice(at,at+len).arrayBuffer();
   if(stale()||data.byteLength!==len)throw Error('Incomplete or canceled local GLB read.');
   return new DataView(data);
  }
  if(!Number.isSafeInteger(file.size)||file.size<4)throw Error('Choose a complete GLB 2.0 or glTF JSON file.');
  const first=await bytes(0,4);
  let data,offset=0;
  if(first.getUint32(0)===0x676c5446){
   const h=await bytes(0,20),len=h.getUint32(12,true);
   if(h.getUint32(4,true)!==2||h.getUint32(8,true)!==file.size||
      h.getUint32(16)!==0x4a534f4e||!len||len%4||len>limit||20+len>file.size)
    throw Error('Expected a complete GLB 2.0 header and a bounded first JSON chunk (up to 512 KiB).');
   offset=20;
   data=await bytes(offset,len);
  }else{
   if(file.size>limit)throw Error('glTF JSON file exceeds 512 KiB.');
   data=await bytes(0,file.size);
  }
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data);}catch{throw Error('Expected UTF-8 glTF JSON.');}
  const {used,required}=parse(text,offset);
  return JSON.stringify({asset:{version:'2.0'},extensionsUsed:used,extensionsRequired:required},null,2);
 }
 const meshopt=['EXT_meshopt_compression','KHR_meshopt_compression'];
 function compareMeshopt(mode){
  const supported=meshopt.filter(name=>mode==='both'||name.startsWith(mode+'_'));
  return meshopt.map(name=>name.split('_')[0]+' variant: '+(supported.includes(name)?'all required names listed':'missing '+name)+'.').join(' ');
 }
 function run({manifest,support}){
  const {used,required}=parse(manifest),s=trim(support);
  if(s.length>35000)throw Error('Limit the support list to 256 names.');
  const list=s==='-'?[]:s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(s)names(list,'Receiver support list');
  const known=new Set(list),requiredSet=new Set(required),usedSet=new Set(used);
  const undeclared=required.filter(x=>!usedSet.has(x));
  const absent=required.filter(x=>!known.has(x));
  const optional=used.filter(x=>!requiredSet.has(x)&&!known.has(x));
  const out=['Listed as used: '+(used.join(', ')||'none')+'.','Listed as required: '+(required.join(', ')||'none')+'.'];
  if(undeclared.length)out.push('Declaration mismatch: required but absent from used: '+undeclared.join(', ')+'.');
  if(s){
   out.push('Required outside the supplied support list: '+(absent.join(', ')||'none')+'.');
   for(const name of meshopt){
    const other=meshopt.find(x=>x!==name);
    if(absent.includes(name)&&known.has(other))
     out.push('Name mismatch: '+other+' is listed, but does not declare support for '+name+'. Confirm the exact name with the receiver.');
   }
   out.push('Optional outside the supplied support list: '+(optional.join(', ')||'none')+'.');
  }else out.push('Inventory only: no receiver support list provided.');
  return [...out,'Declaration check only, not a validator. Does not inspect fallback assets, decode geometry or textures, or confirm that a receiver can render the file.'].join('\n');
 }
 globalThis.KitPack=[{
  id:'gltf-required-extension-receiver-check',title:'GLB required extensions vs. receiver support',zh:'GLB 必需扩展与接收端支持核对',
  desc:'Open a GLB or glTF locally and compare required and optional extension declarations with the receiver’s supported extensions. Reads the JSON chunk without loading meshes or textures.',
  zhDesc:'本地读取 GLB 或 glTF 的扩展声明，按接收端提供的清单区分未覆盖的必需和可选项，不加载网格或纹理。',
  evidence:['https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#specifying-extensions','https://github.com/awslabs/visual-asset-management-system/issues/924','https://github.com/f3d-app/f3d/issues/1707','https://github.com/rerun-io/rerun/issues/6365'],
  fields:[['manifest','glTF JSON extension declaration',example,'area'],['support','Confirmed receiver extensions, one per line','','area']],
  control,readLocal,compareMeshopt,
  run,
  isFictionalRun({manifest}){return [example,control].includes(trim(manifest));},
  expected:run({manifest:example,support:''})
 }];
})();
