(() => {
'use strict';
const spec='https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT';
const f=(key,label,value,type='text')=>[key,label,value,type];
const U16=65535n,U32=4294967295n,U64=18446744073709551615n;
function num(raw,label,max=U64){
  const s=String(raw??'').trim();
  if(!/^(?:\d{1,20}|0x[0-9a-f]{1,16})$/i.test(s)||BigInt(s)>max)throw Error(label+' requires an unsigned integer up to '+max+'.');
  return BigInt(s);
}
function bytes(raw,label,max=65535,empty=false){
  const s=String(raw??'').replace(/[ \t\r\n]/g,'');
  if((!empty&&!s.length)||s.length%2||s.length>max*2||/[^0-9a-f]/i.test(s))
    throw Error(label+' requires paired hex bytes (at most '+max+').');
  return Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
}
function le(b,i,n){
  let out=0n;
  for(let j=n-1;j>=0;j--)out=(out<<8n)|BigInt(b[i+j]);
  return out;
}
const crcHex=x=>'0x'+x.toString(16).padStart(8,'0');
const zipJsNames={zipJsCrcValid:{legacy:'636166652e747874',dump:'014075633a636166c3a92e747874'},
  zipJsCrcStale:{legacy:'636166652e747874',dump:'0184a38d50636166c3a92e747874'}};
const normalizedHex=value=>String(value??'').replace(/[ \t\r\n]/g,'').toLowerCase();
function crc32(b){
  let crc=0xffffffff;
  for(const x of b){
    crc^=x;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^0xffffffff)>>>0;
}
const courseEntries='course/imsmanifest.xml\ncourse/launch/index.html\ncourse/content.css';
const rootCourseEntries=courseEntries.split('\n').map(name=>name.slice('course/'.length)).join('\n');
const scormCaseSiblingEntries=rootCourseEntries+'\nIMSMANIFEST.XML\nlaunch/Index.html';
const scormExampleKey=value=>String(value??'').split(/\r\n?|\n/).filter(x=>x.length).sort().join('\n');
const scormExamples=new Set([scormExampleKey(courseEntries),scormExampleKey(rootCourseEntries),scormExampleKey(scormCaseSiblingEntries)]);
function launchCandidateLines(candidates,label){
  // Quote filename previews; the input line preserves the complete name, even if truncated here.
  return [...candidates.slice(0,5).map(({name,line})=>{
    const chars=Array.from(name),short=chars.length>160;
    const preview=JSON.stringify(chars.slice(0,160).join(''))
      .replace(/[\u0080-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
    return '  '+label+' — input line '+line+': '+preview+(short?' (truncated; see input line)':'');
  }),...(candidates.length>5?['  Showing the first 5 '+label.toLowerCase()+' entries in input order.']:[])];
}
const gerberJobName='sample-board-job.gbrjob';
const gerberPaths=['F_Cu.gtl','In1_Cu.g1','In2_Cu.g2','B_Cu.gbl'];
function gerberExample(broken){
  return JSON.stringify({GeneralSpecs:{LayerNumber:4},FilesAttributes:[
    ...gerberPaths.map((Path,i)=>({Path,FileFunction:'Copper,L'+(i+1)+','+['Top','Inr','Inr','Bot'][i]}))
      .filter((_,i)=>!broken||i!==2),{Path:'Edge_Cuts.gm1',FileFunction:'Profile'}
  ]},null,2);
}
const gerberBad=gerberExample(true),gerberGood=gerberExample(false);
const gerberBadZip=[gerberJobName,gerberPaths[0],gerberPaths[3],'Edge_Cuts.gm1'].join('\n');
const gerberGoodZip=[gerberJobName,...gerberPaths,'Edge_Cuts.gm1'].join('\n');
const gerberCaseZip=gerberGoodZip+'\nin1_cu.g1';
const gerberMovedZip=gerberGoodZip.replace('In1_Cu.g1','backup/In1_Cu.g1');
const gerberExampleKeys=new Set([gerberBad,gerberGood].map(e=>JSON.stringify(JSON.parse(e))));
const gerberNameKeys=new Set([gerberBadZip,gerberGoodZip,gerberCaseZip,gerberMovedZip].map(scormExampleKey));
function isGerberExampleField(key,value){
  if(key==='jobPath')return value===gerberJobName;
  if(key==='entries')return gerberNameKeys.has(scormExampleKey(value));
  try{return gerberExampleKeys.has(JSON.stringify(parseJob(value)));}catch{return false;}
}
const asciiFold=s=>s.replace(/[A-Z]/g,c=>c.toLowerCase());
function gerberPath(s){
  return typeof s==='string'&&s.length>0&&s.length<=1024&&!/[\\:\x00-\x1f\x7f]/.test(s)&&
    s.split('/').every(part=>part!==''&&part!=='.'&&part!=='..');
}
function parseJob(input){
  const raw=String(input??'').replace(/^\uFEFF/,'');
  if(!raw||raw.length>100000)throw Error('Provide a UTF-8 job file of at most 100,000 editor characters.');
  let data;
  try{data=JSON.parse(raw);}catch{throw Error('Provide the original Gerber Job JSON, not a layer file or ZIP.');}
  if(!data||!Array.isArray(data.FilesAttributes)||!data.FilesAttributes.length||data.FilesAttributes.length>1024)
    throw Error('The job needs 1–1,024 entries in FilesAttributes.');
  const layers=data.GeneralSpecs?.LayerNumber;
  if(!Number.isInteger(layers)||layers<1||layers>256)
    throw Error('The job needs GeneralSpecs.LayerNumber as an integer from 1 to 256. Do not infer it from the ZIP.');
  return data;
}
function gerberReview({job,entries,jobPath}){
  const {GeneralSpecs:{LayerNumber:layers},FilesAttributes:rows}=parseJob(job);
  const location=String(jobPath??'');
  if(location&&(!gerberPath(location)||!/\.gbrjob$/i.test(location)))
    throw Error('Enter a literal .gbrjob member path with / separators, or leave it blank to compare from the ZIP root.');
  const input=String(entries??'');
  if(input.length>160000)throw Error('Use a ZIP name list of at most 160,000 characters.');
  const names=input.split(/\r\n?|\n/).filter(name=>name&&!name.endsWith('/'));
  if(!names.length||names.length>2000||names.some(name=>!gerberPath(name)))
    throw Error('Provide 1–2,000 literal file paths without absolute paths, parent segments or backslashes.');
  const basenames=new Map(),elsewhere=new Map();
  const exact=new Map(),folded=new Map(),issues=[],roles=new Set(),seenPaths=new Set();
  for(const name of names){
    const leaf=name.slice(name.lastIndexOf('/')+1);
    basenames.set(leaf,(basenames.get(leaf)||0)+1);
    exact.set(name,(exact.get(name)||0)+1);
    const lower=asciiFold(name);
    folded.set(lower,(folded.get(lower)||0)+1);
  }
  const issue=(row,layer,code)=>issues.push([row,layer,code]);
  function checkPath(path,row,layer,jobMember=false){
    const count=exact.get(path)||0;
    const foldedCount=folded.get(asciiFold(path))||0;
    if(!foldedCount&&!jobMember){
      const hits=basenames.get(path.slice(path.lastIndexOf('/')+1));
      if(hits)elsewhere.set(row,hits);
    }
    if(count>1)issue(row,layer,jobMember?'job_duplicate_zip_entries':'duplicate_zip_entries');
    else if(!count)issue(row,layer,foldedCount?
      (jobMember?'job_case_only_zip_match':'case_only_zip_match'):(jobMember?'job_missing_from_zip':'path_missing_from_zip'));
    else if(foldedCount>1)issue(row,layer,jobMember?'job_zip_case_collision':'zip_case_collision');
  }
  const prefix=location.slice(0,location.lastIndexOf('/')+1);
  if(location)checkPath(location,'','',true);
  rows.forEach((r,i)=>{
    const row=i+1;
    const f=r?.FileFunction,match=typeof f==='string'&&/^Copper,L([1-9][0-9]{0,2}),(Top|Inr|Bot)(?:,[^\r\n]+)?$/.exec(f);
    const layer=match?Number(match[1]):'';
    if(match){
      if(layer>layers)issue(row,layer,'copper_layer_outside_declared_count');
      else{
        if(roles.has(layer))issue(row,layer,'repeated_copper_layer_declaration');
        roles.add(layer);
        if(layers>1&&match[2]!== (layer===1?'Top':layer===layers?'Bot':'Inr'))issue(row,layer,'copper_side_needs_review');
      }
    }else if(typeof f!=='string'||!f.trim())issue(row,'','missing_file_function');
    else if(/^\s*copper\b/i.test(f))issue(row,'','unsupported_copper_function');
    if(!gerberPath(r?.Path)){issue(row,layer,'unsupported_job_relative_path');return;}
    const path=prefix+r.Path;
    if(seenPaths.has(path))issue(row,layer,'repeated_job_path');
    seenPaths.add(path);
    checkPath(path,row,layer);
  });
  for(let layer=1;layer<=layers;layer++)if(!roles.has(layer))issue('',layer,'missing_copper_declaration');
  return {layers,declared:roles.size,issues,elsewhere};
}
async function scormArchiveNames(file,canceled=()=>false,{explicitUtf8=false,rejectEmpty=false}={}){
  const need=(ok,message)=>{if(!ok)throw Error(message);};
  const size=file.size,view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
  const bounds='ZIP directory metadata is missing or outside the supported bounds.';
  async function read(start,length){
    need(!canceled(),'Local read canceled.');
    need(start>=0&&length>=0&&start+length<=size,bounds);
    const data=new Uint8Array(await file.slice(start,start+length).arrayBuffer());
    need(!canceled(),'Local read canceled.');need(data.length===length,bounds);return data;
  }
  const base=Math.max(0,size-65557),tail=await read(base,size-base),e=view(tail);
  let at=-1;
  for(let i=tail.length-22;i>=0;i--){
    if(e.getUint32(i,true)===0x06054b50&&i+22+e.getUint16(i+20,true)===tail.length){at=i;break;}
  }
  need(at>=0,'No ordinary ZIP end record found. Paste the archive entry names instead.');
  const count=e.getUint16(at+10,true),length=e.getUint32(at+12,true),start=e.getUint32(at+16,true);
  need(!e.getUint16(at+4,true)&&!e.getUint16(at+6,true)&&e.getUint16(at+8,true)===count&&count<=2000&&length<=1048576&&start+length===base+at,
    'Only ordinary single-disk ZIP directories up to 2,000 entries and 1 MiB are supported. For ZIP64 or other layouts, paste entry names.');
  const data=await read(start,length),d=view(data),names=[];
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  let i=0;
  for(let n=0;n<count;n++){
    need(i+46<=length&&d.getUint32(i,true)===0x02014b50&&d.getUint16(i+34,true)===0,bounds);
    const size=d.getUint16(i+28,true),next=i+46+size+d.getUint16(i+30,true)+d.getUint16(i+32,true);
    need(size>0&&next<=length,bounds);
    let name;
    const nameBytes=data.subarray(i+46,i+46+size);
    if(explicitUtf8&&!(d.getUint16(i+8,true)&2048)&&nameBytes.some(x=>x>127))
      throw Error('A non-ASCII name is not explicitly marked UTF-8. Paste the names from a trusted listing instead.');
    try{name=decoder.decode(nameBytes);}catch{throw Error('Cannot read a ZIP name as UTF-8. Paste the original entry names instead.');}
    need(!/[\x00-\x1f\x7f]/.test(name),'A ZIP name contains control characters.');
    names.push(name);i=next;
  }
  need(i===length,bounds);
  need(!rejectEmpty||names.length>0,'The ZIP contains no member names. Choose another ZIP or paste an entry list.');
  return names.join('\n');
}
const scormAssetDemo='imsmanifest.xml\nlesson/index.html\nstyles/main.css\nlibs/Widgets.js';
const scormReferenceDemo='../styles/main.css?v=1\n../libs/widgets.js\n../libs/dragdrop.js';
function assetTarget(reference,base){
  if(/^[A-Za-z][A-Za-z0-9+.-]*:|^\/\//.test(reference))return [null,'external_or_scheme'];
  if(/^\//.test(reference))return [null,'server_root_unknown'];
  const path=reference.split(/[?#]/,1)[0];
  if(!path||path.endsWith('/')||/[\\\x00-\x1f\x7f]/.test(path))return [null,'unsupported_reference'];
  const out=base.slice();
  for(const part of path.split('/')){
    if(part==='.')continue;
    if(part==='..'){
      if(!out.length)return [null,'outside_archive'];
      out.pop();continue;
    }
    let decoded;
    try{decoded=decodeURIComponent(part);}catch{return [null,'unsupported_reference'];}
    if(!decoded||decoded==='.'||decoded==='..'||/[\/\\\x00-\x1f\x7f]/.test(decoded))return [null,'unsupported_reference'];
    out.push(decoded);
  }
  if(path.endsWith('/.')||path.endsWith('/..')||path==='.'||path==='..')return [null,'unsupported_reference'];
  return [out.join('/'),null];
}
const assetCodes={
  exact:'one exact ZIP entry',
  missing:'no exact or case-only ZIP entry',
  case_only:'case-only ZIP candidate; verify spelling',
  duplicate:'duplicate exact ZIP entries; ambiguous',
  external_or_scheme:'external or special-scheme reference; not checked',
  server_root_unknown:'server-root path; deployment mount point is unknown',
  outside_archive:'relative path leaves the archive root; not checked',
  unsupported_reference:'not a supported relative file reference',
};
function assetAudit({entries,document,refs}){
  const raw=String(entries??''), text=String(refs??''), doc=String(document??'');
  if(raw.length>140000||text.length>18000||doc.length>1000)throw Error('Limit the ZIP names, document path and copied references to the displayed input scope.');
  const rows=raw.split(/\r\n?|\n/).filter(Boolean), paths=doc.split('/');
  if(!rows.length||rows.length>2000||rows.some(x=>/[\x00-\x1f\x7f]/.test(x)))throw Error('Supply 1 to 2,000 exact ZIP entry names without control characters.');
  if(!/\.(?:html?|xhtml)$/i.test(doc)||/[\\\x00-\x1f\x7f]/.test(doc)||paths.some(x=>!x||x==='.'||x==='..'))throw Error('Use the exact archive-relative HTML filename, not a URL or dot-segment path.');
  const exact=new Map(),fold=new Set();
  for(const name of rows){exact.set(name,(exact.get(name)||0)+1);fold.add(name.toLowerCase());}
  if(exact.get(doc)!==1)throw Error('The supplied HTML filename must match exactly one ZIP entry before checking relative assets.');
  const references=text.split(/\r\n?|\n/).map((value,i)=>[i+1,value.replace(/^ +| +$/g,'')]).filter(([,value])=>value);
  if(!references.length||references.length>100)throw Error('Supply 1 to 100 copied src or href values, one per line.');
  const base=paths.slice(0,-1);
  return references.map(([line,value])=>{
    const [target,skip]=assetTarget(value,base);
    const hits=target===null?0:exact.get(target)||0;
    return [line,skip||(hits===1?'exact':hits>1?'duplicate':fold.has(target.toLowerCase())?'case_only':'missing'),target];
  });
}
const scormNs=['http://www.imsproject.org/xsd/imscp_rootv1p1p2','http://www.imsglobal.org/xsd/imscp_v1p1'];
const manifestFixture=fixed=>`<manifest xmlns="${scormNs[0]}" identifier="demo">
  <organizations default="practice"><organization identifier="practice">
    <title>Fictional course</title>
    <item identifier="folder"><title>Lessons</title>
      <item identifier="opening" identifierref="Intro"><title>Opening</title></item>
      <item identifier="recap" identifierref="${fixed?'Recap':'recap'}"><title>Recap</title></item>
      <item identifier="quiz" identifierref="${fixed?'Quiz':'QuizMissing'}"><title>Quiz</title></item>
    </item>
  </organization></organizations>
  <resources><resource identifier="Intro" href="intro.html"/><resource identifier="Recap" href="recap.html"/><resource identifier="Quiz" href="quiz.html"/></resources>
</manifest>`;
const scormRefLabels={invalid_reference:'blank or unsupported identifierref',case_only:'no exact target; check letter case',
 missing_resource:'no matching resource ID',ambiguous_resource:'more than one resource has this exact ID'};
const validScormId=s=>typeof s==='string'&&s.length>0&&s.length<=240&&!/[\s\u0000-\u001f\u007f]/.test(s);
const demoScormRefs={resources:3,organizations:1,items:4,references:3,
  findings:[['1.1.2','case_only'],['1.1.3','missing_resource']],fictional:true};
function scormManifestReferences(xml){
  if(/<!DOCTYPE/i.test(xml))throw Error('DOCTYPE declarations are not supported.');
  const declared=xml.match(/^<\?xml\s[^?]*\bencoding\s*=\s*(['"])([^'"]+)\1/i)?.[2];
  if(declared&&declared.toLowerCase()!=='utf-8')throw Error('Use a UTF-8 imsmanifest.xml.');
  const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement,ns=root?.namespaceURI;
  if(root?.localName!=='manifest'||!scormNs.includes(ns)||
     doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length)
    throw Error('Expected a well-formed imsmanifest.xml in a supported SCORM content-package namespace.');
  if(scormNs.some(uri=>root.getElementsByTagNameNS(uri,'manifest').length))
    throw Error('Nested manifests are outside this check; use an export with only one manifest.');
  const children=(node,name)=>Array.from(node.children).filter(x=>x.namespaceURI===ns&&x.localName===name);
  const orgBlocks=children(root,'organizations'),resourceBlocks=children(root,'resources');
  if(orgBlocks.length!==1||resourceBlocks.length!==1)throw Error('Expected exactly one top-level organizations block and one resources block.');
  const orgs=children(orgBlocks[0],'organization'),resources=children(resourceBlocks[0],'resource');
  if(!orgs.length||orgs.length>100||resources.length>2000)
    throw Error('Use 1–100 organizations and at most 2,000 direct resource declarations.');
  const ids=new Map(),fold=new Set();
  resources.forEach((res,i)=>{
    const id=res.getAttribute('identifier');
    if(!validScormId(id))throw Error('Invalid or missing resource identifier at resource position '+(i+1)+'.');
    ids.set(id,(ids.get(id)||0)+1);
    fold.add(id.toLowerCase());
  });
  const findings=[];
  let items=0,references=0;
  const visit=(parent,position,depth)=>{
    children(parent,'item').forEach((item,i)=>{
      if(++items>2000||depth>30)throw Error('Use at most 2,000 items, up to 30 item levels deep.');
      const path=position+'.'+(i+1),ref=item.getAttribute('identifierref');
      if(ref!==null){
        references++;
        const count=ids.get(ref)||0;
        const issue=!validScormId(ref)?'invalid_reference':count>1?'ambiguous_resource':count===1?'':fold.has(ref.toLowerCase())?'case_only':'missing_resource';
        if(issue)findings.push([path,issue]);
      }
      if(children(item,'item').length)visit(item,path,depth+1);
    });
  };
  orgs.forEach((org,i)=>visit(org,String(i+1),1));
  const shape=s=>s.replace(/\r\n?/g,'\n').trim().replace(/>\s+</g,'><');
  return {resources:resources.length,organizations:orgs.length,items,references,findings,
    fictional:[manifestFixture(false),manifestFixture(true)].some(demo=>shape(demo)===shape(xml))};
}
function scormReferenceCapture(value){
  let input;
  try{input=JSON.parse(value);}catch{}
  if(!input||!Number.isInteger(input.organizations)||input.organizations<1||input.organizations>100||
    !['resources','items','references'].every(k=>Number.isInteger(input[k])&&input[k]>=0&&input[k]<=2000)||
    input.references>input.items||!Array.isArray(input.findings)||input.findings.length>input.references||
    !input.findings.every(row=>Array.isArray(row)&&row.length===2&&/^[1-9]\d{0,3}(?:\.[1-9]\d{0,3}){1,30}$/.test(row[0])&&Object.hasOwn(scormRefLabels,row[1])))
    throw Error('Open a local SCORM ZIP or extracted imsmanifest.xml, or load the fictional example first.');
  return input;
}
const pathCaseSample='Exports/Layer-X.stl\nExports/layer-x.stl\nManual\nmanual/Intro.txt\nExports/Side.3mf\nREADME.txt';
const pathCaseTarget='Exports/side.3mf\nREADME.txt\nreference.txt';
const pathCaseClear='Exports/Layer-X.stl\nExports/Layer-X-v2.stl\nmanual/Intro.txt\nExports/Side-v2.3mf\nReleaseNotes.txt';
const reportArchiveFixtures={
 conflict:[['orders/day.csv','qty\n7\n'],['orders/Day.csv','qty\n0\n']],
 control:[['orders/day.csv','qty\n7\n'],['orders/day-alt.csv','qty\n0\n']],
 'folder-alias':[['Docs/A.txt','Sample A\n'],['docs/B.txt','Sample B\n']],
 'folder-control':[['Docs/A.txt','Sample A\n'],['Docs/B.txt','Sample B\n']]
};
const linkedFixtureHtml='<!doctype html><title>Fictional export</title><a href="documents/Guide.txt">Technical guide</a> <a href="documents/guide.txt">Quick guide</a>\n';
const linkedDeliveryFixtures={
 incomplete:[['index.html',linkedFixtureHtml],['documents/Guide.txt','fictional technical instructions\n']],
 both:[['index.html',linkedFixtureHtml],['documents/Guide.txt','fictional technical instructions\n'],['documents/guide.txt','fictional quick instructions\n']]
};
const linkedDeliveryExpected='documents/Guide.txt\ndocuments/guide.txt';
const unicodeExample=entries=>({entries,target:'',expectedPaths:''});
const unicodeNames={
 windowsParts:{entries:'photos/NUL.txt\nCOM1/front.jpg',target:'',expectedPaths:''},
 renamedParts:{entries:'photos/empty.txt\ncamera-1/front.jpg',target:'',expectedPaths:''},
  accentPair:unicodeExample('reports/caf\u00e9.csv\nreports/cafe\u0301.csv'),
  eastAsianPairs:unicodeExample('\ud55c.txt\n\u1112\u1161\u11ab.txt\n\u314e\u314f\u3134.txt\n\u30d0.txt\n\u30cf\u3099.txt'),
  separateFolders:unicodeExample('first/caf\u00e9.csv\nsecond/cafe\u0301.csv')
};
const pathCaseFixtures=[pathCaseSample,...Object.values(unicodeNames).map(x=>x.entries),pathCaseClear,...Object.values({...reportArchiveFixtures,...linkedDeliveryFixtures}).map(rows=>rows.map(([name])=>name).join('\n'))];
const caseText=raw=>String(raw??'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
const pathKey=s=>s.normalize('NFC').replace(/[A-Z]/g,c=>c.toLowerCase());
const validCaseParts=(name,parts)=>name.length<=1024&&parts.length<=40&&parts.every(p=>p&&p!=='.'&&p!=='..'&&!/[\\:\u0000-\u001f\u007f]/.test(p)&&!p.endsWith('.')&&!p.endsWith(' '));
// Windows device names stay reserved before an extension, even on parent folders.
const winPartChecks={
 windows_device_name:part=>/^(?:con|prn|aux|nul|(?:com|lpt)[1-9¹²³])(?:\.|$)/i.test(part),
 windows_reserved_character:part=>/[<>"|?*]/.test(part)
};
const zipCaseLabels={windows_device_name:'reserved Windows device name',windows_reserved_character:'reserved Windows filename character',same_file_path:'archive file path repeats exactly',folded_file_path:'distinct archive filenames match under the selected name comparison',
 folded_directory_path:'distinct archive directory names match under the selected comparison; folder trees may combine',
 file_directory_path:'a file and a directory, including an implied parent, use the same comparison key',
 existing_same_path:'destination already has this exact file path',existing_folded_path:'destination has a differently spelled file at the same comparison key',
 existing_file_directory_path:'archive and destination disagree about file versus directory at this key',
 existing_folded_directory_path:'destination has a differently spelled directory at this comparison key; folder trees may combine',
 unsupported_path:'path is outside the supported name model; skipped',
 expected_unsupported_path:'expected path is not a supported literal file path; skipped',expected_repeated_path:'expected file path repeats in the checklist; counted once',
 expected_missing_file:'expected file has no exact archive entry',expected_alias_only:'only a differently spelled archive file matches this expected path after folding',
 expected_multiple_entries:'expected file occurs more than once under its exact archive path'};
function firstAliasDifference(left,right){
 const parts=left.split('/'),other=right.split('/');
 const i=parts.findIndex((part,j)=>part!==other[j]);
 if(i<0)return '';
 const a=parts[i],b=other[i];
 const why=a.normalize('NFC')===b.normalize('NFC')?'Unicode NFC':
  asciiFold(a)===asciiFold(b)?'ASCII letter case':'Unicode NFC + ASCII letter case';
 return ' First difference: path part '+(i+1)+' ('+why+').';
}
function zipCaseAudit({entries,target,expectedPaths}){
 const groups=new Map(),counts=[0,0],issues=[],directoryIssues=new Map(),exactCounts=new Map();
 for(const [side,source] of ['archive','destination'].map((s,i)=>[s,i?target:entries])){
  const raw=caseText(source),list=raw.split('\n');
  if(raw.length>140000||list.length>2000)throw Error('Limit each list to 2,000 physical lines and 140,000 characters.');
  for(const [i,name] of list.entries()){
   if(!name)continue;
   counts[side==='archive'?0:1]++;
   const dir=name.endsWith('/'),parts=(dir?name.slice(0,-1):name).split('/');
   if(!validCaseParts(name,parts)){
    issues.push([side,i+1,'',0,'unsupported_path']);continue;
   }
   for(const [code,matches] of Object.entries(winPartChecks)){
    const part=parts.findIndex(matches);
    if(part>=0)issues.push([side,i+1,'',0,code,part+1]);
   }
   let path='';
   for(const [j,part] of parts.entries()){
    path+=(j?'/':'')+part;
    const key=pathKey(path),isFile=j===parts.length-1&&!dir;
    if(!groups.has(key))groups.set(key,{archive:[],destination:[],archiveDir:null,destinationDir:null});
    const g=groups.get(key),entry={side,n:i+1,path};
    if(isFile)g[side].push(entry);
    else {
     const first=g[side+'Dir']??=entry;
     if(side==='archive'){
      g.archiveDirs??=new Map();
      if(!g.archiveDirs.has(path)){
       g.archiveDirs.set(path,entry);
       // A redacted CSV needs only one finding per pair of source rows,
       // even when both an ancestor and its descendant fold together.
       if(first.path!==path)directoryIssues.set('archive:'+i+1+':'+first.n,['archive',i+1,'archive',first.n,'folded_directory_path']);
      }
     }else if(first.path!==path)g.destinationDirAlias??=entry;
    }
   }
  }
 }
 if(!counts[0])throw Error('Open the delivery ZIP or supply its entry list.');
 const emit=(row,other,code)=>issues.push([row.side,row.n,other.side,other.n,code]);
 for(const {archive,destination,archiveDir,destinationDir,archiveDirs,destinationDirAlias} of groups.values()){
  if(archive.length){
   const exact=new Map(),first=archive[0];
   for(const row of archive){
    const previous=exact.get(row.path);
    const count=exactCounts.get(row.path);if(count)count[0]++;else exactCounts.set(row.path,[1,row.n]);
    if(previous)emit(row,previous,'same_file_path');
    else if(row!==first)emit(row,first,'folded_file_path');
    exact.set(row.path,previous??row);
    if(archiveDir)emit(row,archiveDir,'file_directory_path');
    if(destinationDir)emit(row,destinationDir,'existing_file_directory_path');
   }
   const destinations=new Map();
   for(const candidate of destination)if(!destinations.has(candidate.path))destinations.set(candidate.path,candidate);
   // A matching name must not mask a second spelling at the destination.
   // Keep one witness per risk, without a cross product of both lists.
   const [firstDestination,alternative]=destinations.values();
   for(const row of archive)if(firstDestination){
    const exactDestination=destinations.get(row.path);
    if(exactDestination)emit(row,exactDestination,'existing_same_path');
    const alias=firstDestination.path===row.path?alternative:firstDestination;
    if(alias)emit(row,alias,'existing_folded_path');
   }
  }
  if(archiveDir&&destination[0])emit(archiveDir,destination[0],'existing_file_directory_path');
  if(archiveDirs&&destinationDir)for(const row of archiveDirs.values()){
   const peer=row.path===destinationDir.path?destinationDirAlias:destinationDir;
   if(peer)directoryIssues.set('destination:'+row.n+':'+peer.n,
    ['archive',row.n,'destination',peer.n,'existing_folded_directory_path']);
  }
 }
 const raw=caseText(expectedPaths),list=raw.split('\n'),seen=new Map();
 if(raw.length>140000||list.length>2000)throw Error('Limit the expected checklist to 2,000 physical lines and 140,000 characters.');
 const coverage={total:0,once:0};
 for(const [i,name] of list.entries()){
  if(!name)continue;
  const n=i+1;
  if(!validCaseParts(name,name.split('/'))){issues.push(['expected',n,'',0,'expected_unsupported_path']);continue;}
  if(seen.has(name)){issues.push(['expected',n,'expected',seen.get(name),'expected_repeated_path']);continue;}
  seen.set(name,n);coverage.total++;
  const exact=exactCounts.get(name);
  if(exact){if(exact[0]===1)coverage.once++;else issues.push(['expected',n,'archive',exact[1],'expected_multiple_entries']);continue;}
  const alias=groups.get(pathKey(name))?.archive[0];
  issues.push(['expected',n,alias?'archive':'',alias?.n??0,alias?'expected_alias_only':'expected_missing_file']);
 }
 return {counts,coverage,hasArchiveFiles:exactCounts.size>0,hasChecklist:!!raw,
  issues:issues.concat([...directoryIssues.values()]).sort((a,b)=>a[0].localeCompare(b[0])||a[1]-b[1])};
}
globalThis.KitPack=[
  {id:'zip-delivery-case-collision-review',title:'ZIP delivery filename collision check',zh:'ZIP 交付文件名碰撞核对',
   desc:'Check one delivery ZIP and optionally the names already present at its destination. Compare names with Unicode NFC and ASCII letter folding; distinguish exact repeats, case/canonical aliases and file/directory conflicts.',
   zhDesc:'本地检查交付 ZIP，可加目标位置现有清单；按 NFC 与 ASCII 大小写折叠区分完全重名、比较后重名以及文件和目录的冲突。',
   evidence:[spec,'https://github.com/esaueng/OpenZCAD/issues/2368','https://github.com/marmelroy/Zip/issues/171','https://github.com/bjackerman/deckcraft/issues/13'],
   fields:[f('entries','Exact delivery ZIP entry names, one per line',pathCaseSample,'area'),f('target','Optional destination entry names, one per line',pathCaseTarget,'area'),f('expectedPaths','Optional expected file paths, one per line','','area')],clearFixture:pathCaseClear,
   quickDemos:unicodeNames,
   reportArchiveFixtures,linkedDeliveryFixtures,linkedDeliveryExpected,
   readZipNames:(file,canceled)=>scormArchiveNames(file,canceled,{explicitUtf8:true,rejectEmpty:true}),holdFailedFileInputs:true,discardPriorOnFile:true,
   failedFileLabels:{entries:'delivery ZIP entry list',target:'destination entry list (or clear it to run without a destination)'},
   examplePeerNotice:'The untouched fictional list was cleared. Supply its real counterpart if needed.',
   preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
   isFictionalField:(key,value)=>key==='entries'?pathCaseFixtures.includes(caseText(value)):caseText(value)===(key==='target'?pathCaseTarget:linkedDeliveryExpected),
   clearExamplePeersWhen(key,value){return !this.isFictionalField(key,value);},
   isFictionalRun({entries,target,expectedPaths}){return pathCaseFixtures.includes(caseText(entries))&&(!caseText(target)||caseText(target)===pathCaseTarget)&&(!caseText(expectedPaths)||caseText(expectedPaths)===linkedDeliveryExpected);},
   run(input){
    const {counts,issues,coverage,hasArchiveFiles,hasChecklist}=zipCaseAudit(input);
    const rows={archive:caseText(input.entries).split('\n'),destination:caseText(input.target).split('\n'),expected:caseText(input.expectedPaths).split('\n')};
    return ['Archive entries: '+counts[0]+'; destination entries: '+counts[1]+'.',
      ...(!hasArchiveFiles?['No supported archive file entries were checked. Only available directory names and input findings can be reviewed.']:[]),
      ...(hasChecklist?[coverage.total
        ? 'Expected paths present exactly once: '+coverage.once+' of '+coverage.total+' valid unique file paths.'
        : 'No supported expected file paths were checked. List exact file paths, not directories.']:[]),
      !hasArchiveFiles&&!issues.length?'No directory-name findings.':'Findings: '+issues.length+'.',
      ...issues.slice(0,80).map(([side,n,peer,p,code,part])=>side+' line '+n+(part?' path part '+part:'')+(p?' vs '+peer+' line '+p:'')+': '+zipCaseLabels[code]+'.'+
        (['folded_file_path','existing_folded_path','expected_alias_only'].includes(code)?firstAliasDifference(rows[side][n-1],rows[peer][p-1]):'')),
      ...(issues.length>80?['First 80 shown. Inspect any finding by number below or download all positions as CSV.']:[]),
      'Comparison only: NFC plus ASCII letter folding, not a complete filesystem or extraction simulation. ZIP payloads are not opened.'].join('\n');
   },
   // Same ordering as the CSV, but no names or file contents.
   inspectionRows(input){
    return zipCaseAudit(input).issues.map(([side,n,peer,p,code,part])=>({
     pair:p?[[side,n],[peer,p]]:[[side,n]],part:part||0,reason:zipCaseLabels[code]
    }));
   },
   reviewCsv(input){return ['source,line,other_source,other_line,issue_code',...zipCaseAudit(input).issues.map(([s,n,p,k,c])=>[s,n,p,k||'',c].join(','))].join('\r\n')+'\r\n';},
   expected:'Archive entries: 6; destination entries: 3.\nFindings: 4.\narchive line 2 vs archive line 1: distinct archive filenames match under the selected name comparison. First difference: path part 2 (ASCII letter case).\narchive line 3 vs archive line 4: a file and a directory, including an implied parent, use the same comparison key.\narchive line 5 vs destination line 1: destination has a differently spelled file at the same comparison key. First difference: path part 2 (ASCII letter case).\narchive line 6 vs destination line 2: destination already has this exact file path.\nComparison only: NFC plus ASCII letter folding, not a complete filesystem or extraction simulation. ZIP payloads are not opened.'},
  {id:'scorm-zip-root-manifest-check',title:'SCORM ZIP root manifest and launch path check',zh:'SCORM ZIP 根清单与启动文件核对',
   desc:'Read ZIP entry names locally. Check whether imsmanifest.xml is at the archive root and whether an optional exact launch filename exists. Does not open or run course content.',
   zhDesc:'本地核对课程 ZIP 的 imsmanifest.xml 是否在根目录，以及已知启动文件是否存在。不打开或执行课程内容。',
   evidence:['https://scorm.com/scorm-explained/technical-scorm/content-packaging/','https://github.com/raccoongang/edx_xblock_scorm/issues/28'],
   fields:[f('entries','Exact ZIP entry names, one per line',courseEntries,'area'),f('launch','Exact ZIP launch path, optional','launch/index.html')],
   readZip:scormArchiveNames,
   exampleIgnoreFields:['launch'],offlineInvalid:{key:'launch',value:'https://example.test/launch.html'},
   pairedFixtureEntries:rootCourseEntries,
   quickDemos:{wrappedZip:{entries:courseEntries,launch:'launch/index.html'},rootZip:{entries:rootCourseEntries,launch:'launch/index.html'},caseZip:{entries:rootCourseEntries,launch:'Launch/Index.html'},caseSiblingsZip:{entries:scormCaseSiblingEntries,launch:'launch/index.html'}},
   isFictionalRun:({entries})=>scormExamples.has(scormExampleKey(entries)),
   normalizeExample(key,value){return String(value??'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');},
   run({entries,launch}){
     const raw=String(entries??''),path=String(launch??'');
     if(raw.length>140000)throw Error('Use up to 140,000 characters of ZIP entry names.');
     const listed=raw.split(/\r\n?|\n/).map((name,i)=>({name,line:i+1})).filter(row=>row.name.length);
     const rows=listed.map(row=>row.name);
     if(rows.length>2000||rows.some(x=>/[\x00-\x1f\x7f]/.test(x)))throw Error('Use up to 2,000 exact entry names without control characters.');
     if(path&&(/[\\?#%:\x00-\x1f\x7f]/.test(path)||path.split('/').some(x=>!x||x==='.'||x==='..')))
       throw Error('Enter a literal relative ZIP filename, not a URL, an encoded URI or a dot-segment path.');
     const root='imsmanifest.xml',exactRoot=listed.filter(({name})=>name===root);
     const rootVariants=listed.filter(({name})=>name!==root&&name.toLowerCase()===root);
     const nestedRoot=listed.filter(({name})=>name.includes('/')&&name.slice(name.lastIndexOf('/')+1).toLowerCase()===root);
     const exact=exactRoot.length,variants=rootVariants.length,nested=nestedRoot.length;
     const matches=path?rows.filter(x=>x===path).length:0;
     const foldedPath=path.toLowerCase();
     const caseOnly=path?listed.filter(({name})=>name!==path&&name.toLowerCase()===foldedPath):[];
     const folderOnly=path&&!matches?listed.filter(({name})=>name.endsWith('/'+path)):[];
     const next=exact!==1?'Next: restore one exact imsmanifest.xml at the ZIP root, then reopen the rebuilt package.'
       : variants?'Next: resolve the differently cased root manifest names before relying on an LMS import.'
       : !path?'Next: if launch is failing, read the intended filename from the manifest and check its exact ZIP path.'
       : matches!==1?'Next: reconcile the intended launch name with the package, then rerun this check.'
       : caseOnly.length?'Next: verify which spelling the manifest requests and whether case variants survive the target system.'
       :'Next: read the manifest references and reproduce the launch as a learner in the target LMS.';
     return ['Exact root manifest entries: '+exact+'.',
       'Root case variants: '+variants+'; manifest names inside folders: '+nested+'.',
       exact===1?'One exact root manifest name was found.':exact>1?'Duplicate exact root manifests; the package is ambiguous.':nested?'No exact root manifest; a surrounding folder may have been zipped.':'No exact root manifest; check the packaged name and location.',
       ...(exact===1&&variants?['Other case spellings of the root manifest coexist; an exact match does not remove that ambiguity.']:[]),
       ...(exact>1?launchCandidateLines(exactRoot,'Duplicate root manifest'):[]),
       ...launchCandidateLines(rootVariants,'Root manifest case variant'),
       ...launchCandidateLines(nestedRoot,'Manifest inside folder'),
       path?'Exact launch path entries: '+matches+'.':'Launch path not checked.',
       ...(matches>1?['Duplicate exact launch names; the target is ambiguous.']:[]),
       ...(caseOnly.length?[matches?'Case variants alongside the exact launch path: '+caseOnly.length+'. They do not change the exact count.':'Case-only launch candidates: '+caseOnly.length+'. Compare exact spelling.',...launchCandidateLines(caseOnly,matches?'Case sibling':'Case-only')]:[]),
       ...(folderOnly.length?['Launch suffix under an extra folder: '+folderOnly.length+'. Confirm the intended base path.',...launchCandidateLines(folderOnly,'Extra folder')]:[]),
       ...(!matches&&(caseOnly.length||folderOnly.length)?['Candidate names are clues, not confirmed launch targets.']:[]),
       next,
       'Name check only. Manifest content, dependencies and LMS playback were not verified.'].join('\n');
   },expected:'Exact root manifest entries: 0.\nRoot case variants: 0; manifest names inside folders: 1.\nNo exact root manifest; a surrounding folder may have been zipped.\n  Manifest inside folder — input line 1: "course/imsmanifest.xml"\nExact launch path entries: 0.\nLaunch suffix under an extra folder: 1. Confirm the intended base path.\n  Extra folder — input line 2: "course/launch/index.html"\nCandidate names are clues, not confirmed launch targets.\nNext: restore one exact imsmanifest.xml at the ZIP root, then reopen the rebuilt package.\nName check only. Manifest content, dependencies and LMS playback were not verified.'},
  {id:'scorm-item-resource-reference-check',title:'SCORM item resource reference check',zh:'SCORM 课程条目资源引用核对',
   desc:'Open one course ZIP or imsmanifest.xml locally. Check that each declared item identifierref points to exactly one resource ID before LMS import.',
   zhDesc:'本地打开课程 ZIP 或 imsmanifest.xml，检查每个已声明的条目 identifierref 是否精确指向唯一资源 ID。不测试 LMS 播放。',
   evidence:['https://github.com/exelearning/iteexe/issues/369','https://github.com/aec-lms/alom-s-english-center-lms-laravel/issues/379','https://scorm.com/scorm-explained/technical-scorm/content-packaging/'],
   fields:[f('capture','Local item reference findings',JSON.stringify(demoScormRefs),'area')],
   fixture:manifestFixture(false),repairedFixture:manifestFixture(true),
   async readLocal(file,canceled=()=>false){
    const head=new Uint8Array(await file.slice(0,4).arrayBuffer());
    const zip=/\.zip$/i.test(file.name||'')||head.join(',')==='80,75,3,4';
    if(!file.size||!zip&&file.size>524288)throw Error('Choose a course ZIP or nonempty UTF-8 imsmanifest.xml up to 512 KiB.');
    const bytes=zip?await globalThis.KitScormManifestZip(file,canceled):await file.arrayBuffer();
    if(canceled())throw Error('Local read canceled.');
    let xml;
    try{xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('Use a UTF-8 imsmanifest.xml.');}
    return JSON.stringify(scormManifestReferences(xml));
   },
   isFictionalRun({capture}){return scormReferenceCapture(capture).fictional===true;},
   run({capture}){
    const a=scormReferenceCapture(capture);
    return ['Organizations: '+a.organizations+'; items: '+a.items+'; resource declarations: '+a.resources+'.',
      'Declared item references: '+a.references+'; one exact match: '+(a.references-a.findings.length)+'; items with no reference attribute: '+(a.items-a.references)+'.',
      a.references?'Findings: '+a.findings.length+'.':'No item resource references to verify.',
      ...a.findings.slice(0,80).map(([position,issue])=>'Item '+position+': '+scormRefLabels[issue]+'.'),
      ...(a.findings.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
      'Reference check only. Launch files, sequencing, dependencies and LMS playback were not checked.'].join('\n');
   },
   reviewCsv({capture}){return ['item_position,issue',...scormReferenceCapture(capture).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Organizations: 1; items: 4; resource declarations: 3.\nDeclared item references: 3; one exact match: 1; items with no reference attribute: 1.\nFindings: 2.\nItem 1.1.2: no exact target; check letter case.\nItem 1.1.3: no matching resource ID.\nReference check only. Launch files, sequencing, dependencies and LMS playback were not checked.'},
  {id:'scorm-zip-relative-asset-readback',title:'SCORM ZIP relative script and stylesheet check',zh:'SCORM ZIP 相对脚本与样式文件核对',
   desc:'Check copied static script and stylesheet references from one exact HTML file against a course ZIP directory. Separate missing, case-only and duplicate paths without opening or running course content.',
   zhDesc:'核对一份指定 HTML 的静态脚本及样式引用与课程 ZIP 目录，区分缺失、大小写不同及重名。不打开或执行课程内容。',
   evidence:['https://github.com/exelearning/exelearning/issues/2387','https://developer.mozilla.org/en-US/docs/Web/API/URL_API/Resolving_relative_references','https://scorm.com/scorm-explained/technical-scorm/content-packaging/'],
   fields:[f('entries','Exact ZIP entry names, one per line',scormAssetDemo,'area'),f('document','Exact HTML filename in the ZIP','lesson/index.html'),
    f('refs','Copied script src or stylesheet href values, one per line',scormReferenceDemo,'area')],
   readZip:scormArchiveNames, assetFixtureEntries:scormAssetDemo,
   validateZipNames(names){
    if(!names)throw Error('No entry names were found in the supplied ZIP.');
   },
   fixtureFieldsToClear(names,doc,refs){
    if(scormExampleKey(names)===scormExampleKey(scormAssetDemo))return [];
    return [...(doc==='lesson/index.html'?['document']:[]),
     ...(scormExampleKey(refs)===scormExampleKey(scormReferenceDemo)?['refs']:[])];
   },
   isFictionalRun:({entries,refs})=>scormExampleKey(entries)===scormExampleKey(scormAssetDemo)||
    scormExampleKey(refs)===scormExampleKey(scormReferenceDemo),
   run(input){
    const checked=assetAudit(input),matched=checked.filter(([,code])=>code==='exact').length;
    return ['References: '+checked.length+'; exact: '+matched+'; review or skipped: '+(checked.length-matched)+'.',
     ...checked.map(([line,code,target])=>'Line '+line+(target?' ('+target+')':'')+': '+assetCodes[code]+'.'),
     'Name check only. No HTML, manifest, CSS imports, runtime requests or playback were validated.'].join('\n');
   },
   reviewCsv(input){return ['reference_line,result',...assetAudit(input).map(([line,code])=>line+','+code)].join('\r\n')+'\r\n';},
   expected:'References: 3; exact: 1; review or skipped: 2.\nLine 1 (styles/main.css): one exact ZIP entry.\nLine 2 (libs/widgets.js): case-only ZIP candidate; verify spelling.\nLine 3 (libs/dragdrop.js): no exact or case-only ZIP entry.\nName check only. No HTML, manifest, CSS imports, runtime requests or playback were validated.'},
  {id:'gerber-job-zip-layer-readback',title:'Gerber Job and fabrication ZIP layer check',zh:'Gerber Job 与制造 ZIP 铜层核对',
   desc:'Open one local fabrication ZIP containing a Gerber Job, or supply the job separately. Find missing copper declarations and file names without opening any layer contents.',
   zhDesc:'本地用 Gerber Job 核对制造 ZIP，区分未声明的铜层和声明过但压缩包中没有的文件；不打开图层内容。',
   evidence:['https://www.ucamco.com/en/gerber/gerber-job-file','https://github.com/2AMLogic/kicad-tools/issues/3562','https://github.com/tscircuit/circuit-json-to-gerber/issues/78'],
   fields:[f('job','Original Gerber Job JSON',gerberBad,'area'),f('entries','Exact ZIP entry names, one per line',gerberBadZip,'area'),
     f('jobPath','Gerber Job member path inside this ZIP (optional)',gerberJobName)],
   quickDemos:{
     otherFolder:{job:gerberGood,entries:gerberMovedZip,jobPath:gerberJobName},
     correctFolder:{job:gerberGood,entries:gerberGoodZip,jobPath:gerberJobName}
   },
   goodJob:gerberGood,goodEntries:gerberGoodZip,caseEntries:gerberCaseZip,discardPriorOnFile:true,holdFailedFileInputs:true,
   preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,isFictionalField:isGerberExampleField,
   clearExamplePeersWhen(key,value){return Boolean(String(value).trim())&&!isGerberExampleField(key,value);},
   readZipNames:scormArchiveNames,
   async readJobArchive(file,canceled){
     const {data,path,names}=await globalThis.KitGerberJobZip(file,canceled);
     let job;
     try{job=new TextDecoder('utf-8',{fatal:true}).decode(data);}
     catch{throw Error('The Gerber Job must be UTF-8.');}
     const values={job,entries:names.join('\n'),jobPath:path};
     gerberReview(values);
     return values;
   },
   validateTextFile:parseJob,
   isFictionalRun({job,entries,jobPath}){
     if(!isGerberExampleField('job',job))return false;
     const path=String(jobPath??''),prefix=path.slice(0,path.lastIndexOf('/')+1);
     const lines=String(entries??'').split(/\r\n?|\n/).filter(Boolean);
     return (!path||path===prefix+gerberJobName)&&lines.every(name=>name.startsWith(prefix))&&
       isGerberExampleField('entries',lines.map(name=>name.slice(prefix.length)).join('\n'));
   },
   run(input){
     const {layers,declared,issues,elsewhere}=gerberReview(input);
     return ['Job declares '+layers+' copper layers; recognized in-range layer numbers: '+declared+'.','Findings: '+issues.length+'.',
       ...issues.slice(0,80).map(([i,l,c])=>(i?'Job row '+i+(l?' (L'+l+')':''):l?'L'+l:'Job member')+': '+c.replaceAll('_',' ')+'.'+
         (c==='path_missing_from_zip'&&elsewhere.has(i)?' Same filename elsewhere in ZIP: '+elsewhere.get(i)+' entr'+(elsewhere.get(i)===1?'y':'ies')+'. Check the folder; no substitute selected.':'')),
       ...(issues.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
       'Directory names and job declarations only. Does not verify Gerber contents, drill requirements or fabrication readiness.'].join('\n');
   },
   reviewCsv(input){return ['job_row,copper_layer,issue',...gerberReview(input).issues.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Job declares 4 copper layers; recognized in-range layer numbers: 3.\nFindings: 2.\nJob row 2 (L2): path missing from zip.\nL3: missing copper declaration.\nDirectory names and job declarations only. Does not verify Gerber contents, drill requirements or fabrication readiness.'},
  {id:'zip-local-file-data-start-readback',title:'ZIP local file data start readback',zh:'ZIP 本地文件数据起点核对',
   desc:'Find where the bytes after a ZIP local file header begin from its on-disk offset and the two recorded byte lengths. Compare to an optional measured position. Encrypted entries may put an encryption header there.',
   zhDesc:'以本地文件头偏移和名称、额外字段字节数计算文件头后的位置。加密条目可能先放置加密头，不把此位置当作已解密载荷。',
   evidence:[spec],fields:[f('offset','Local header offset on disk','4096'),f('name','File name length in bytes','13'),f('extra','Local extra field length in bytes','24'),f('actual','Measured start (optional)','4160')],
   run({offset,name,extra,actual}){
     const start=num(offset,'Header offset'),size=30n+num(name,'Name length',U16)+num(extra,'Local extra length',U16),end=start+size;
     if(end>U64)throw Error('Computed position exceeds the supported 64-bit range.');
     const delta=String(actual??'').trim()===''?null:num(actual,'Measured start')-end;
     return 'Local header including variable fields: '+size+' bytes.\nFirst byte after the local header: '+end+'.'+
       (delta===null?'':'\nMeasured minus computed start: '+delta+' bytes.');
   },expected:'Local header including variable fields: 67 bytes.\nFirst byte after the local header: 4163.\nMeasured minus computed start: -3 bytes.'},
  {id:'zip-data-descriptor-size-readback',title:'ZIP data descriptor CRC and size readback',zh:'ZIP 数据描述符 CRC 与长度核对',
   desc:'Read one already isolated data descriptor with a known 32-bit or ZIP64 size width and known signature presence. An unsigned CRC can look like the signature, so this does not guess where the record begins.',
   zhDesc:'按指定的 32 位或 ZIP64 字段宽度、是否带签名，读出已截取的描述符。CRC 可能碰巧等于签名，因此不自动猜记录起点。',
   evidence:[spec],fields:[f('width','Size field width (32 or 64)','32'),f('signature','Signature present (yes or no)','yes'),f('dump','Exact descriptor bytes in hex','50 4b 07 08 26 39 f4 cb 03 00 00 00 09 00 00 00')],
   run({width,signature,dump}){
     const w=String(width??'').trim(),s=String(signature??'').trim().toLowerCase();
     if(!['32','64'].includes(w))throw Error('Choose a 32 or 64 bit size field width.');
     if(!['yes','no'].includes(s))throw Error('Specify signature presence as yes or no.');
     const count=w==='64'?8:4,i=s==='yes'?4:0,b=bytes(dump,'Descriptor',24),need=i+4+2*count;
     if(b.length!==need)throw Error('This layout requires exactly '+need+' descriptor bytes.');
     if(i&&le(b,0,4)!==0x08074b50n)throw Error('Expected the optional 50 4b 07 08 signature.');
     return 'Descriptor length: '+need+' bytes.\nRecorded CRC-32: '+crcHex(le(b,i,4))+'.\nCompressed: '+le(b,i+4,count)+' bytes; uncompressed: '+le(b,i+4+count,count)+' bytes.';
   },expected:'Descriptor length: 16 bytes.\nRecorded CRC-32: 0xcbf43926.\nCompressed: 3 bytes; uncompressed: 9 bytes.'},
  {id:'zip-central-entry-span-review',title:'ZIP central directory entry span review',zh:'ZIP 中央目录条目跨度核对',
   desc:'Calculate the end of one central file header including its name, extra and comment bytes, then compare against an exclusive directory boundary. A fitting entry does not prove a valid central directory.',
   zhDesc:'按名称、额外字段和注释的字节数，计算一个中央目录文件记录的结束位置，并与目录结束边界核对；不验证整份目录。',
   evidence:[spec],fields:[f('offset','Entry start on disk','812000'),f('name','Name byte length','18'),f('extra','Extra field byte length','28'),f('comment','Comment byte length','12'),f('end','Central directory end (exclusive)','812101')],
   run({offset,name,extra,comment,end}){
     const start=num(offset,'Entry start'),stop=num(end,'Directory end'),size=46n+num(name,'Name length',U16)+num(extra,'Extra length',U16)+num(comment,'Comment length',U16);
     if(start>stop)throw Error('Entry starts after the supplied directory boundary.');
     const actual=start+size,slack=stop-actual;
     return 'Entry length: '+size+' bytes.\nNext byte after the entry: '+actual+'.\n'+
       (slack<0n?'Entry extends '+(-slack)+' bytes beyond the directory end.':slack+' bytes remain before the directory end.');
   },expected:'Entry length: 104 bytes.\nNext byte after the entry: 812104.\nEntry extends 3 bytes beyond the directory end.'},
  {id:'zip-eocd-directory-boundary-review',title:'ZIP EOCD directory boundary review',zh:'ZIP EOCD 目录与文件末端核对',
   desc:'Check an ordinary single-disk, non-ZIP64 end-of-central-directory record against its observed position and file length. Reports a gap without assuming the gap is an error; does not search bytes for the record.',
   zhDesc:'核对普通单卷非 ZIP64 文件的中央目录、已知 EOCD 位置、注释和文件总长度；保留间隔说明，不在文件内搜索。',
   evidence:[spec],fields:[f('directory','Central directory start offset','260'),f('length','Central directory declared byte size','84'),f('eocd','Observed EOCD start offset','344'),f('comment','EOCD archive-comment byte length','4'),f('file','Archive file length','370')],
   run({directory,length,eocd,comment,file}){
     const a=num(directory,'Directory offset',U32),s=num(length,'Directory byte size',U32),b=num(eocd,'EOCD offset'),c=num(comment,'Comment length',U16),size=num(file,'File length');
     if(a===U32||s===U32)throw Error('The 0xffffffff marker requires ZIP64 metadata; do not use this ordinary EOCD check.');
     const end=a+s,last=b+22n+c,delta=b-end,tail=size-last;
     return 'Directory ends at byte position '+end+'.\n'+(delta<0n?'Declared directory overlaps EOCD by '+(-delta)+' bytes.':delta===0n?'Directory ends at the EOCD start.':'Gap before EOCD: '+delta+' bytes; inspect separately.')+
       '\nEOCD including comment ends at '+last+'.\n'+(tail===0n?'Matches the supplied file length.':tail>0n?'File has '+tail+' trailing bytes after the stated comment.':'File is '+(-tail)+' bytes shorter than the stated EOCD and comment.');
   },expected:'Directory ends at byte position 344.\nDirectory ends at the EOCD start.\nEOCD including comment ends at 370.\nMatches the supplied file length.'},
  {id:'zip64-central-extra-field-readback',title:'ZIP64 central-directory extra field readback',zh:'ZIP64 中央目录额外字段核对',
   desc:'Resolve one ZIP64 central directory 0x0001 payload using the sentinels from its original central record. Accepts only the exact conditional field sequence, not a local-header field or the extra block header.',
   zhDesc:'用中央记录里的饱和值决定 0x0001 载荷中各字段的有无和顺序。不适用本地文件头，也不填额外块的四字节头。',
   evidence:[spec],fields:[f('usize','Legacy uncompressed size','0xffffffff'),f('csize','Legacy compressed size','1958'),f('offset','Legacy local header offset','0xffffffff'),f('disk','Legacy disk start','0'),f('dump','ZIP64 payload only in hex','07 00 00 00 01 00 00 00 08 00 00 00 02 00 00 00')],
   run({usize,csize,offset,disk,dump}){
     const slots=[['Uncompressed size',num(usize,'Legacy uncompressed size',U32),U32,8],['Compressed size',num(csize,'Legacy compressed size',U32),U32,8],
       ['Local header offset',num(offset,'Legacy header offset',U32),U32,8],['Start disk',num(disk,'Legacy start disk',U16),U16,4]];
     const n=slots.reduce((a,[,v,marker,w])=>a+(v===marker?w:0),0),b=bytes(dump,'ZIP64 payload',28,true);
     if(b.length!==n)throw Error('The central-record sentinels require exactly '+n+' payload bytes.');
     let i=0;
     return 'ZIP64 payload bytes consumed: '+n+'.\n'+slots.map(([label,v,marker,w])=>{
       if(v!==marker)return label+': '+v+' (legacy).';
       const value=le(b,i,w);i+=w;return label+': '+value+' (ZIP64).';
     }).join('\n');
   },expected:'ZIP64 payload bytes consumed: 16.\nUncompressed size: 4294967303 (ZIP64).\nCompressed size: 1958 (legacy).\nLocal header offset: 8589934600 (ZIP64).\nStart disk: 0 (legacy).'},
  {id:'zip-extra-field-length-walk',title:'ZIP extra field length walk',zh:'ZIP 额外字段长度链核对',
   desc:'Walk the header ID and two-byte size in one copied local or central extra field area. Show block starts and incomplete records without interpreting payloads or reading archive files.',
   zhDesc:'按块 ID 和两字节长度步进所粘贴的一个额外字段区，指出各块起点和未读全的记录。不打开归档、不解释私有载荷。',
   evidence:[spec],fields:[f('dump','Exact extra area in hex','fe ca 00 00 55 54 05 00 01 00 00 00 00 75 70 06 00 01 00 00 00 00')],
   run({dump}){
     const b=bytes(dump,'Extra area',65535,true),lines=['Captured extra area: '+b.length+' bytes.'];
     let p=0,count=0;
     for(;p<b.length;){
       if(b.length-p<4){lines.push('Incomplete block header at offset '+p+'.');break;}
       const id='0x'+le(b,p,2).toString(16).padStart(4,'0'),n=Number(le(b,p+2,2));
       if(n>b.length-p-4){lines.push(id+' at offset '+p+': '+n+' payload bytes declared; only '+(b.length-p-4)+' available.');break;}
       count++;lines.push(id+' at offset '+p+': '+n+' payload bytes.');p+=4+n;
     }
     return lines.concat('Complete blocks: '+count+'.').join('\n');
   },offlineInvalid:{key:'dump',value:'zz'},expected:'Captured extra area: 22 bytes.\n0xcafe at offset 0: 0 payload bytes.\n0x5455 at offset 4: 5 payload bytes.\n0x7075 at offset 13: 6 payload bytes declared; only 5 available.\nComplete blocks: 2.'},
  {id:'zip-unicode-path-name-crc-review',title:'ZIP Unicode path name CRC review',zh:'ZIP Unicode 路径旧名称 CRC 核对',
   desc:'Check version and the recorded NameCRC32 of one Info-ZIP 0x7075 body against the original name bytes, then strictly decode the alternate UTF-8 name. Does not rename any files or certify extraction safety.',
   zhDesc:'检查一个 0x7075 载荷的版本和旧名称字节 CRC，再严格解码备用 UTF-8 名称。不改名或执行解包。',
   evidence:[spec],fields:[f('legacy','Original name bytes in hex','31 32 33 34 35 36 37 38 39'),f('dump','0x7075 body only in hex','01 26 39 f4 cb e8 b4 a6 e5 8d 95 2e 63 73 76')],
   quickDemos:zipJsNames,
   normalizeExample(_key,value){return normalizedHex(value);},
   isFictionalRun({legacy,dump}){return Object.values(zipJsNames).some(d=>normalizedHex(legacy)===d.legacy&&normalizedHex(dump)===d.dump);},
   run({legacy,dump}){
     const old=bytes(legacy,'Original name'),b=bytes(dump,'Unicode path body');
     if(b.length<6)throw Error('Include a version byte, four CRC bytes and the UTF-8 name.');
     if(b[0]!==1)return 'Unsupported Unicode Path version '+b[0]+': ignore this extra field.';
     const got=crc32(old),want=Number(le(b,1,4));
     const out='Original name CRC-32: '+crcHex(got)+'. Extra field CRC-32: '+crcHex(want)+'.';
     if(got!==want)return out+'\nCRC differs: ignore the alternate name and retain the original field.';
     const utf=b.subarray(5);
     if(utf[0]===0xef&&utf[1]===0xbb&&utf[2]===0xbf)return out+'\nUnexpected UTF-8 BOM; review the alternate name.';
     try{
       const name=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(utf);
       return out+'\nCRC matches. Alternate UTF-8 name: '+JSON.stringify(name)+'.';
     }catch(_){return out+'\nCRC matches but alternate name is not valid UTF-8.';}
   },expected:'Original name CRC-32: 0xcbf43926. Extra field CRC-32: 0xcbf43926.\nCRC matches. Alternate UTF-8 name: "账单.csv".'},
];
})();
