(() => {
'use strict';
const id='gltf-external-resource-path-review';
const maxPaths=5000, maxManifest=320000;
const asset=JSON.stringify({asset:{version:'2.0'},buffers:[{uri:'mesh.bin',byteLength:42}],images:[{uri:'../textures/Base%20Color.png'},{uri:'../textures/normals.png'}]},null,2);
const entry='models/asset.gltf';
const missing=entry+'\nmodels/mesh.bin\ntextures/base Color.png';
const complete=entry+'\nmodels/mesh.bin\ntextures/Base Color.png\ntextures/normals.png';
const caveat='Names only. No rendering, schema validation, file-content checks or network requests.';
const unsafe=/[\\\u0000-\u001f\u007f]/;
function paths(text){
  const list=String(text??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n').filter(Boolean);
  if(!list.length||list.length>maxPaths||String(text).length>240000)throw Error('Supply 1–5,000 file paths with at most 240,000 characters.');
  for(const [i,p] of list.entries()){
    if(p.length>1024||unsafe.test(p)||/^[A-Za-z]:/.test(p)||p.split('/').some(k=>k===''||k==='.'||k==='..'))
      throw Error('Use a relative file path with forward slashes on inventory item '+(i+1)+'.');
  }
  return new Set(list);
}
function refs(text){
  if(typeof text!=='string'||text.length>maxManifest)throw Error('Use a glTF JSON file up to 320,000 characters.');
  let doc;try{doc=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('Open a glTF 2.0 JSON file, not a binary GLB.');}
  if(doc?.asset?.version!=='2.0')throw Error('Expected a glTF asset with version 2.0.');
  const items=[];
  for(const kind of ['buffers','images']){
    if(!Object.hasOwn(doc,kind))continue;
    if(!Array.isArray(doc[kind])||doc[kind].length>1000)throw Error('Use up to 1,000 entries in each buffers and images array.');
    for(const [i,item] of doc[kind].entries()){
      if(!item||typeof item!=='object'||Array.isArray(item))throw Error('Invalid '+kind+' entry '+(i+1)+'.');
      items.push({kind,position:i+1,uri:item.uri,view:item.bufferView});
    }
  }
  return items;
}
function resolve(uri,parent){
  if(typeof uri!=='string')return {result:'manual_reference'};
  if(/^data:/i.test(uri))return {result:'embedded'};
  if(uri.length>1024||uri!==uri.trim()||!uri||/^[a-z][a-z0-9+.-]*:|^\/|[?#]/i.test(uri)||unsafe.test(uri))
    return {result:'manual_reference'};
  try{
    const pieces=uri.split('/'),dir=parent.slice();
    if(pieces.some(p=>!p))return {result:'manual_reference'};
    for(const raw of pieces){
      const p=decodeURIComponent(raw);
      if(unsafe.test(p)||/[\/]/.test(p))return {result:'manual_reference'};
      if(p==='.'||p==='..'){
        if(raw!==p)return {result:'manual_reference'};
        if(p==='..'){
          if(!dir.length)return {result:'outside_root'};
          dir.pop();
        }
      }else dir.push(p);
    }
    if(['.','..'].includes(pieces.at(-1)))return {result:'manual_reference'};
    return {path:dir.join('/')};
  }catch{return {result:'manual_reference'};}
}
function inspect({manifest,entryPath,listing}){
  const listed=paths(listing);
  if(typeof entryPath!=='string'||!/\.gltf$/i.test(entryPath)||!listed.has(entryPath))
    throw Error('Enter the exact .gltf path as listed in the delivery folder or inventory.');
  const parent=entryPath.split('/').slice(0,-1),folded=new Set([...listed].map(p=>p.toLowerCase()));
  return refs(manifest).map(({kind,position,uri,view})=>{
    const resolved=uri===undefined&&kind==='images'&&Number.isSafeInteger(view)&&view>=0?{result:'embedded'}:resolve(uri,parent);
    const {path}=resolved;
    return {kind,position,path,result:resolved.result||(listed.has(path)?'exact_path':folded.has(path.toLowerCase())?'case_only':'missing_path')};
  });
}
function show(input){
  const rows=inspect(input);
  const flags=rows.filter(r=>!['embedded','exact_path'].includes(r.result));
  return [flags.length+' of '+rows.length+' buffer/image entries need review.',
    ...rows.slice(0,50).map(r=>r.kind+' '+r.position+': '+r.result+(r.path?' — '+r.path:'')),
    ...(rows.length>50?['Showing the first 50 entries. The CSV includes the rest without paths.']:[]),caveat].join('\n');
}
const quickDemos={missing:{manifest:asset,entryPath:entry,listing:missing},control:{manifest:asset,entryPath:entry,listing:complete}};
const normalize=x=>String(x??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
globalThis.KitPack=[{
 id,title:'glTF external resource path check',zh:'glTF 外部资源路径核对',
 desc:'Compare glTF 2.0 buffer and image paths with a local delivery folder. Spot missing files or capitalization mismatches before handing off an unpacked model.',
 zhDesc:'对照 glTF 2.0 声明与本地交付目录，找出缺失的外部缓冲文件、纹理及路径大小写差异。',
 evidence:['https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#uris','https://github.com/pmndrs/native/issues/8','https://github.com/SuboptimalEng/three-js-tutorials/issues/3','https://github.com/omnigent-ai/omnigent/issues/6655'],
 fields:[['manifest','glTF 2.0 JSON',asset,'area'],['entryPath','glTF path relative to delivery folder',entry,'text'],['listing','Delivery file paths (one per line)',missing,'area']],
 quickDemos,maxInputChars:600000,
 validateTextFileForField(text,key){if(key==='manifest')refs(text);else paths(text);},
 holdFailedFileInputs:true,failedFileLabels:{manifest:'glTF file',listing:'file path inventory'},
 isFictionalRun(input){return [missing,complete].includes(normalize(input.listing))&&normalize(input.manifest)===asset&&input.entryPath===entry;},
 run:show,
 reviewCsv(input){return ['resource,position,result',...inspect(input).map(r=>[r.kind,r.position,r.result].join(','))].join('\r\n')+'\r\n';},
 expected:'2 of 3 buffer/image entries need review.\nbuffers 1: exact_path — models/mesh.bin\nimages 1: case_only — textures/Base Color.png\nimages 2: missing_path — textures/normals.png\n'+caveat
}];
})();
