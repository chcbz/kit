(() => {
'use strict';
const id='threemf-single-mesh-unit-envelope';
const core='http://schemas.microsoft.com/3dmanufacturing/core/2015/02';
const rel='http://schemas.openxmlformats.org/package/2006/relationships';
const start='http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel';
const sizes={micron:0.001,millimeter:1,centimeter:10,inch:25.4,foot:304.8,meter:1000};
const identity=[1,0,0,0,1,0,0,0,1,0,0,0];
const numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const axes=['X','Y','Z'];
const parts='3D/verification.model';
const relationshipSample='<Relationships xmlns="'+rel+'"><Relationship Id="model" Target="/'+parts+'" Type="'+start+'"/></Relationships>';
const typeSample='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>';
const points=[[0,0,0],[1,0,0],[1,.5,0],[0,.5,0],[0,0,.25],[1,0,.25],[1,.5,.25],[0,.5,.25]];
const facets=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
const sampleModel=unit=>'<model xmlns="'+core+'"'+(unit?' unit="'+unit+'"':'')+'><resources><object id="1" type="model"><mesh><vertices>'+
  points.map(([x,y,z])=>'<vertex x="'+x+'" y="'+y+'" z="'+z+'"/>').join('')+'</vertices><triangles>'+
  facets.map(([a,b,c])=>'<triangle v1="'+a+'" v2="'+b+'" v3="'+c+'"/>').join('')+
  '</triangles></mesh></object></resources><build><item objectid="1"/></build></model>';
const fixture=sampleModel('inch'), implicitFixture=sampleModel('');
const sampleCapture=JSON.stringify({unit:'inch',implicit:false,spans:[1,.5,.25],triangleCount:12,fictional:true});
function text(bytes){
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
  catch{throw Error('Choose a 3MF with UTF-8 relationship and model parts.');}
}
function parse(xml,namespace,local){
  if(/<!DOCTYPE|<!ENTITY|\u0000/i.test(xml))throw Error('DTD and custom entity declarations are not supported.');
  const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
  if(root?.namespaceURI!==namespace||root.localName!==local||doc.getElementsByTagNameNS('*','parsererror').length)
    throw Error('Not a well-formed 3MF '+local+' document in the expected namespace.');
  return root;
}
const child=(node,name,ns=core)=>Array.from(node.children).filter(x=>x.namespaceURI===ns&&x.localName===name);
function one(node,tag){
  const found=child(node,tag);
  if(found.length!==1)throw Error('Expected one core '+tag+' element in the supported scope.');
  return found[0];
}
function modelPath(b){
  const root=parse(text(b),rel,'Relationships');
  const candidates=child(root,'Relationship',rel).filter(el=>el.getAttribute('Type')===start);
  if(candidates.length!==1)throw Error('Expected exactly one 3MF StartPart relationship.');
  const r=candidates[0],mode=r.getAttribute('TargetMode'),target=r.getAttribute('Target');
  if(mode!==null&&mode!=='Internal'||!target||target.length>400||/[?#:\\]/.test(target))
    throw Error('Choose a local 3MF StartPart model path in the package.');
  let pieces;
  try{pieces=target.replace(/^\//,'').split('/').map(piece=>decodeURIComponent(piece));}
  catch{throw Error('Invalid percent encoding in the model path.');}
  if(pieces.some(p=>!p||p==='.'||p==='..'||/[:\\/\u0000-\u001f]/.test(p))||!pieces.at(-1).toLowerCase().endsWith('.model'))
    throw Error('Unsupported StartPart model path.');
  return pieces.join('/');
}
function coord(value){
  if(typeof value!=='string'||!numeric.test(value)||!Number.isFinite(Number(value))||Math.abs(Number(value))>1e9)
    throw Error('A mesh coordinate is not a supported finite value.');
  return Number(value);
}
function measure(model,fictional=false){
  const root=parse(model,core,'model');
  if(root.getAttribute('requiredextensions')?.trim())throw Error('Required 3MF extensions are outside this one-mesh check.');
  const implicit=!root.hasAttribute('unit'),unit=implicit?'millimeter':root.getAttribute('unit');
  if(!Object.hasOwn(sizes,unit))throw Error('Unknown or empty 3MF model unit.');
  const resources=one(root,'resources'),item=one(one(root,'build'),'item');
  if((item.getAttribute('printable')!==null&&!['1','true'].includes(item.getAttribute('printable')))||
    Array.from(item.attributes).some(a=>a.localName==='path') )
    throw Error('Only a printable local mesh build item is supported.');
  const transform=item.getAttribute('transform');
  if(transform!==null){
    let values;
    try{values=transform.trim().split(/\s+/).map(coord);}catch{throw Error('The build transform is not an identity matrix.');}
    if(values.length!==12||values.some((n,i)=>n!==identity[i]))
      throw Error('The build transform is not an identity matrix; inspect this assembly in a 3MF viewer instead.');
  }
  const oid=item.getAttribute('objectid'), objects=child(resources,'object').filter(x=>x.getAttribute('id')===oid);
  if(!/^[1-9]\d{0,9}$/.test(oid??'')||objects.length!==1||child(objects[0],'components').length)
    throw Error('The build item must name exactly one local mesh object, not a component assembly.');
  const obj=objects[0],type=obj.getAttribute('type');
  if(type!==null&&type!=='model')throw Error('Only a printable model mesh object is supported.');
  const mesh=one(obj,'mesh');
  const vertices=child(one(mesh,'vertices'),'vertex'),triangles=child(one(mesh,'triangles'),'triangle');
  if(!vertices.length||vertices.length>100000||!triangles.length||triangles.length>150000)
    throw Error('Use 1–100,000 vertices and 1–150,000 triangles in the selected mesh.');
  const coords=vertices.map(el=>['x','y','z'].map(k=>coord(el.getAttribute(k))));
  const used=new Uint8Array(coords.length),low=[Infinity,Infinity,Infinity],high=low.map(()=>-Infinity);
  for(const triangle of triangles){
    for(const key of ['v1','v2','v3']){
      const raw=triangle.getAttribute(key);
      if(!/^\d{1,7}$/.test(raw??'')||Number(raw)>=coords.length)throw Error('A triangle references a missing vertex.');
      const i=Number(raw);
      if(used[i])continue;
      used[i]=1;
      coords[i].forEach((x,axis)=>{low[axis]=Math.min(low[axis],x);high[axis]=Math.max(high[axis],x);});
    }
  }
  return {unit,implicit,spans:high.map((max,axis)=>max-low[axis]),triangleCount:triangles.length,fictional};
}
function compare({capture,expectedMm,tolerance}){
  let r;
  try{r=JSON.parse(capture);}catch{throw Error('Open a supported local 3MF package first.');}
  if(!r||!Object.hasOwn(sizes,r.unit)||typeof r.implicit!=='boolean'||(r.implicit&&r.unit!=='millimeter')||
    !Array.isArray(r.spans)||r.spans.length!==3||r.spans.some(n=>!Number.isFinite(n)||n<0||n>2e9)||
    !Number.isSafeInteger(r.triangleCount)||r.triangleCount<1||r.triangleCount>150000)
    throw Error('No supported single-mesh measurement is available.');
  const raw=String(expectedMm??'').trim();
  const wanted=raw?raw.split(/\s*,\s*|\s*×\s*|\s+/).map(coord):null;
  if(wanted&&(wanted.length!==3||wanted.some(x=>x<0)))throw Error('Enter three nonnegative expected dimensions in mm: X, Y and Z.');
  const tol=wanted?coord(String(tolerance??'').trim()||'0'):0;
  if(tol<0)throw Error('Tolerance must be nonnegative.');
  const mm=r.spans.map(n=>n*sizes[r.unit]);
  const out=mm.map((v,i)=>wanted&&Math.abs(v-wanted[i])>tol+8*Number.EPSILON*Math.max(1,v,wanted[i]));
  return {r,mm,wanted,tol,out};
}
const caveat='Axis-aligned extents of referenced vertices only. Not an assembly, slicer, bed-fit, mesh validity or printability check.';
const fmt=n=>Number(n.toPrecision(10)).toString();
const dims=arr=>arr.map(fmt).join(' × ');
globalThis.KitPack=[{
 id,title:'3MF single-mesh size and unit check',zh:'3MF 单网格尺寸与单位核对',
 desc:'Read the model unit and X/Y/Z mesh extents from a local 3MF package. See the physical size in millimeters and compare it with a delivery brief, without opening a slicer.',
 zhDesc:'本地读取 3MF 主模型单位与单网格三轴尺寸，换算为毫米并可与交付尺寸对照，不上传文件或启动切片器。',
 evidence:['https://github.com/3MFConsortium/spec_core/blob/master/3MF%20Core%20Specification.md#34-model','https://github.com/HKUDS/CLI-Anything/issues/661','https://github.com/Snapmaker/Luban/issues/1759','https://github.com/bambulab/BambuStudio/issues/11745'],
 fields:[['capture','Local primary 3MF mesh dimensions',sampleCapture,'area'],['expectedMm','Expected X, Y, Z in millimeters (optional)','25.4, 12.7, 6.35','text'],['tolerance','Allowed difference per axis (mm; blank is zero)','0.01','text']],
 fixture:{relationshipSample,typeSample,parts,fixture,implicitFixture},
 isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
 async readLocal(file,canceled){
   const bytes=await globalThis.KitThreeMfModelZip(file,canceled,modelPath),model=text(bytes);
   return JSON.stringify(measure(model,model===fixture||model===implicitFixture));
 },
 run(input){
   const {r,mm,tol,wanted,out}=compare(input);
   return ['Declared model unit: '+r.unit+(r.implicit?' (default; no unit attribute).':'.'),
    'Referenced mesh size: '+dims(r.spans)+' model units.',
    'Physical X × Y × Z: '+dims(mm)+' mm.',
    wanted?'Expected X × Y × Z: '+dims(wanted)+' mm (±'+fmt(tol)+' mm per axis). Outside tolerance: '+(axes.filter((_,i)=>out[i]).join(', ')||'none')+'.':'No expected dimensions supplied.',
    caveat].join('\n');
 },
 reviewCsv(input){
   const {wanted,out}=compare(input);
   return ['axis,result',...axes.map((ax,i)=>ax+','+(wanted?(out[i]?'outside_tolerance':'within_tolerance'):'not_compared'))].join('\r\n')+'\r\n';
 },
 expected:'Declared model unit: inch.\nReferenced mesh size: 1 × 0.5 × 0.25 model units.\nPhysical X × Y × Z: 25.4 × 12.7 × 6.35 mm.\nExpected X × Y × Z: 25.4 × 12.7 × 6.35 mm (±0.01 mm per axis). Outside tolerance: none.\n'+caveat
}];
})();
