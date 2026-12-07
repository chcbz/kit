(() => {
'use strict';
const id='h5p-library-version-presence-review';
const layers=['preloadedDependencies','dynamicDependencies','editorDependencies'];
const norm=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
const object=a=>a&&typeof a==='object'&&!Array.isArray(a);
const machine=/^[A-Za-z][A-Za-z0-9_.-]{0,95}$/;
const number=v=>['string','number'].includes(typeof v)&&/^[0-9]{1,7}$/.test(String(v));
const library=(machineName,majorVersion,minorVersion,rest={})=>({machineName,majorVersion,minorVersion,...rest});
const exampleContent={mainLibrary:'H5P.ExampleLesson',preloadedDependencies:[library('H5P.ExampleLesson',1,0)]};
const required=library('H5P.ExampleWidget',1,2);
const authoring=library('H5PEditor.ExampleWidget',1,2);
const packageLibraries=(widgetMinor,withEditor)=>[
  library('H5P.ExampleLesson',1,0,{preloadedDependencies:[required],editorDependencies:[authoring]}),
  library('H5P.ExampleWidget',1,widgetMinor),
  ...(withEditor?[authoring]:[])
];
const missingLibraries=packageLibraries(1,false),controlLibraries=packageLibraries(2,true);
const exampleInstalled='H5P.ExampleWidget 1.2\nH5PEditor.ExampleWidget 1.2';
const pack=libraries=>JSON.stringify({content:exampleContent,libraries});
function row(a,label){
  if(!object(a)||typeof a.machineName!=='string'||!machine.test(a.machineName)||!number(a.majorVersion)||!number(a.minorVersion))
    throw Error('Invalid machine name or major/minor at '+label+'.');
  const name=a.machineName;
  return {name,key:name+' '+Number(a.majorVersion)+'.'+Number(a.minorVersion)};
}
function inventory(raw){
  const text=norm(raw);
  if(text.length>48000)throw Error('Keep the destination inventory under 48,000 characters.');
  if(!text||text==='-')return {known:text==='-',rows:[]};
  const rows=[], seen=new Set();
  for(const [i,line] of String(raw).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n').entries()){
    if(!line.trim())continue;
    const m=/^(\S+)\s+(\d{1,7})\.(\d{1,7})$/.exec(line.trim());
    if(!m)throw Error('Use “MachineName 1.2” on destination inventory line '+(i+1)+'.');
    const record=row(library(m[1],m[2],m[3]),'destination inventory line '+(i+1));
    if(!seen.has(record.key)){seen.add(record.key);rows.push(record);}
  }
  return {known:true,rows};
}
function project(source,label,withIdentity){
  if(!object(source))throw Error(label+' must be a JSON object.');
  const data={};
  if(withIdentity){
    const record=row(source,label);
    data.machineName=record.name;data.majorVersion=Number(source.majorVersion);data.minorVersion=Number(source.minorVersion);
  }else{
    if(typeof source.mainLibrary!=='string'||!machine.test(source.mainLibrary))throw Error('h5p.json does not declare a usable mainLibrary.');
    data.mainLibrary=source.mainLibrary;
  }
  for(const kind of layers){
    const items=source[kind];
    if(items===undefined)continue;
    if(!Array.isArray(items)||items.length>800)throw Error(label+' '+kind+' is not a supported array.');
    data[kind]=items.map((entry,i)=>{
      const record=row(entry,label+' '+kind+' row '+(i+1));
      return library(record.name,Number(entry.majorVersion),Number(entry.minorVersion));
    });
  }
  if(!withIdentity&&!data.preloadedDependencies?.some(dep=>dep.machineName===data.mainLibrary))
    throw Error('The main library is not identified by a preloaded dependency in h5p.json.');
  return data;
}
function inspect({capture,installed}){
  const raw=norm(capture);
  if(!raw||raw.length>400000)throw Error('Open a supported .h5p package before checking.');
  let json;
  try{json=JSON.parse(raw);}catch{throw Error('Open a package with valid JSON metadata.');}
  if(!object(json)||!Array.isArray(json.libraries)||json.libraries.length>200)
    throw Error('Library metadata is unavailable or exceeds the 200-library limit.');
  const content=project(json.content,'h5p.json',false);
  const libs=json.libraries.map((obj,i)=>project(obj,'library metadata '+(i+1),true));
  const site=inventory(installed);
  const inPackage=new Set(), onSite=new Set(site.rows.map(item=>item.key)), names=new Set(site.rows.map(item=>item.name));
  for(const obj of libs){
    const rec=row(obj,'library metadata');
    if(inPackage.has(rec.key))throw Error('Two packaged library.json files declare the same library and major/minor. Resolve the duplicate first.');
    inPackage.add(rec.key);names.add(rec.name);
  }
  const checks=[];
  for(const [i,obj] of [content,...libs].entries()){
    for(const kind of layers){
      for(const [j,dep] of (obj[kind]||[]).entries()){
        const req=row(dep,kind);
        const state=onSite.has(req.key)?'installed_exact':inPackage.has(req.key)?'package_exact_only':
          !site.known?(names.has(req.name)?'different_package_version_site_unknown':'not_in_package_site_unknown'):
          names.has(req.name)?'different_version_only':'absent_from_supplied_inventories';
        checks.push([i,kind,j+1,state,req.key]);
        if(checks.length>3500)throw Error('Use a package with at most 3,500 dependency declarations.');
      }
    }
  }
  return {checks,siteKnown:site.known};
}
const expl={
  installed_exact:'exact version listed on destination',
  package_exact_only:'exact version in package, not confirmed installed',
  different_package_version_site_unknown:'package has a different version; destination not supplied',
  not_in_package_site_unknown:'not in package; destination not supplied',
  different_version_only:'only a different version appears in supplied inventories',
  absent_from_supplied_inventories:'not in package or supplied destination list'
};
const caveat='Only declared dependencies in h5p.json and bundled library.json files; no installed-library transitive dependencies, runtime, compatibility, installation permissions or file-content checks.';
function show(values){
  const {checks,siteKnown}=inspect(values);
  const present=checks.filter(x=>['installed_exact','package_exact_only'].includes(x[3])).length;
  return ['Exact version seen: '+present+'/'+checks.length+' declared references.',
    'Destination inventory: '+(siteKnown?'supplied':'not supplied')+'.',
    ...checks.slice(0,70).map(([i,kind,row,state,key])=>(i?'Library metadata '+i:'Content metadata')+', '+kind+' '+row+': '+key+' — '+expl[state]+'.'),
    ...(checks.length>70?['First 70 references shown; CSV includes all.']:[]),caveat].join('\n');
}
globalThis.KitPack=[{
  id,title:'H5P package library version presence check',zh:'H5P 安装包依赖库版本核对',
  desc:'Read H5P package metadata locally and compare requested library versions with bundled metadata and an optional destination LMS inventory. Distinguish a missing library from the wrong version.',
  zhDesc:'本地读取 H5P 包依赖声明，与包内及可选 LMS 库清单对照，区分缺库、版本不同与目标站未知。',
  evidence:['https://h5p.org/documentation/developers/json-file-definitions#h5ppreloadedDependencies','https://h5p.org/library-definition','https://h5p.org/node/1509143','https://github.com/h5p/h5p-course-presentation/issues/313','https://github.com/Lumieducation/H5P-Nodejs-library/pull/4625'],
  fields:[['capture','Metadata from local H5P package',pack(missingLibraries),'area'],['installed','Destination library list (optional)', '', 'area']],
  maxInputChars:400000, fixture:{content:exampleContent,missingLibraries,controlLibraries,installed:exampleInstalled},
  holdFailedFileInputs:true,failedFileLabels:{installed:'destination library list'},
  validateTextFile(text){inventory(text);},
  isFictionalRun({capture,installed}){
    return [pack(missingLibraries),pack(controlLibraries)].includes(norm(capture))&&['','-',exampleInstalled].includes(norm(installed));
  },
  async readLocal(file,canceled){
    const {indexData,parts}=await globalThis.KitH5pMetadataZip(file,canceled);
    const decoder=new TextDecoder('utf-8',{fatal:true});
    const parse=(bytes,label)=>{
      try{return JSON.parse(decoder.decode(bytes));}
      catch{throw Error(label+' is not valid UTF-8 JSON.');}
    };
    const content=project(parse(indexData,'h5p.json'),'h5p.json',false);
    const libraries=parts.map((bytes,i)=>project(parse(bytes,'library metadata '+(i+1)),'library metadata '+(i+1),true));
    const capture=JSON.stringify({content,libraries});
    inspect({capture});
    return capture;
  },
  run:show,
  reviewCsv(values){
    const {checks}=inspect(values);
    return ['metadata_position,dependency_kind,dependency_position,result',...checks.map(([i,k,j,s])=>[i,k,j,s].join(','))].join('\r\n')+'\r\n';
  },
  expected:'Exact version seen: 1/3 declared references.\nDestination inventory: not supplied.\nContent metadata, preloadedDependencies 1: H5P.ExampleLesson 1.0 — exact version in package, not confirmed installed.\nLibrary metadata 1, preloadedDependencies 1: H5P.ExampleWidget 1.2 — package has a different version; destination not supplied.\nLibrary metadata 1, editorDependencies 1: H5PEditor.ExampleWidget 1.2 — not in package; destination not supplied.\n'+caveat
}];
})();
