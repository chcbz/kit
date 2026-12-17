(() => {
'use strict';
const spec='https://www.w3.org/TR/epub-33/';
const f=(k,l,v,t='text')=>[k,l,v,t];
function rows(raw,label){
  const s=String(raw??'');
  if(s.length>60000)throw Error(label+' exceeds 60,000 characters.');
  const a=s.replace(/^\uFEFF/,'').split(/\r\n?|\n/).map((v,i)=>[v,i+1]).filter(([v])=>v.trim());
  if(!a.length||a.length>1200)throw Error(label+' needs 1–1,200 rows.');
  return a;
}
function token(raw,label){
  const s=String(raw??'').trim();
  if(!s||s.length>160||/\s/.test(s))throw Error(label+' needs one ID without whitespace (up to 160 characters).');
  return s;
}
function utc(s){
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/.exec(s);
  if(!m||m[1]==='0000'||+m[4]>23||+m[5]>59||+m[6]>60)return false;
  const d=new Date(Date.UTC(2000,0,1));d.setUTCFullYear(+m[1],+m[2]-1,+m[3]);
  return d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3];
}
function sec(raw,label){
  const m=/^(\d{1,10})(?:\.(\d{1,9}))?$/.exec(String(raw??'').trim());
  if(!m)throw Error(label+' needs nonnegative seconds with up to nine fractional digits.');
  return BigInt(m[1])*1000000000n+BigInt((m[2]||'').padEnd(9,'0'));
}
function number(nano){
  const a=nano<0n?-nano:nano;
  return (nano<0n?'-':'')+a/1000000000n+'.'+String(a%1000000000n).padStart(9,'0').replace(/0{1,6}$/,'');
}
const layouts=new Set(['reflowable','pre-paginated']);
function spineLayout({globalLayout,properties}){
  const trim=s=>s.replace(/^[\t ]+|[\t ]+$/g,'');
  const global=String(globalLayout??'');
  if(global.length>2000)throw Error('Package layout list exceeds 2,000 characters.');
  const values=global.split(/\r\n?|\n/).map(trim).filter(Boolean);
  const base=values[0]||'reflowable';
  if(values.length>1)throw Error('More than one package rendition:layout value. Resolve the duplicate before checking the spine.');
  if(!layouts.has(base))throw Error('Package rendition:layout must be reflowable or pre-paginated; leave blank only if no metadata declaration exists.');
  const count={reflowable:0,'pre-paginated':0,unresolved:0},report=[];
  for(const [line,n] of rows(properties,'Spine properties')){
    const value=trim(line);
    if(/[<>"'=\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)||value.length>1000)
      throw Error('Line '+n+': paste only the properties tokens, not XML markup, or use - for no properties.');
    const tokens=value.split(/[\t ]+/);
    if(tokens.includes('-')&&tokens.length>1)throw Error('Line '+n+': use - by itself to represent an item with no properties.');
    const overrides=tokens.filter(t=>t==='rendition:layout'||t.startsWith('rendition:layout-'));
    const local=overrides[0]?.slice('rendition:layout-'.length);
    let layout=base,source='inherits package';
    if(overrides.length>1){layout='unresolved';source='multiple layout overrides';}
    else if(overrides.length===1){
      if(!layouts.has(local)){layout='unresolved';source='unsupported layout token';}
      else{layout=local;source=local===base?'explicit; same as package':'overrides package';}
    }
    count[layout]++;
    report.push('Item '+(report.length+1)+': '+layout+' ('+source+')');
  }
  return 'Package layout: '+base+' ('+(values.length?'declared':'default')+').\n'+
    'Supplied items: '+report.length+'; reflowable: '+count.reflowable+'; pre-paginated: '+count['pre-paginated']+'; unresolved: '+count.unresolved+'.\n'+report.join('\n');
}
const opfNS='http://www.idpf.org/2007/opf';
const navSample='<package xmlns="'+opfNS+'" version="3.0">\n  <manifest>\n    <item id="toc" href="toc.xhtml" media-type="application/xhtml+xml"/>\n    <item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/>\n  </manifest>\n  <spine toc="toc"><itemref idref="chapter"/></spine>\n</package>\n';
function studioNavOpf(declared){
  return '<package xmlns="'+opfNS+'" version="3.0" unique-identifier="book-id">\n'+
    '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">urn:uuid:06901af5-0350-455f-8817-53afe101a311</dc:identifier><dc:title>Fictional reading pack</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-12-06T00:00:00Z</meta></metadata>\n'+
    '<manifest><item id="navigation" href="nav.xhtml" media-type="application/xhtml+xml"'+(declared?' properties="nav"':'')+'/><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="two.xhtml" media-type="application/xhtml+xml"/></manifest>\n'+
    '<spine><itemref idref="one"/><itemref idref="two"/></spine>\n</package>\n';
}
const elementChildren=(e,name,ns)=>Array.from(e.children).filter(x=>x.localName===name&&x.namespaceURI===ns);
function epubMetadataRoot(data,label,allowSimpleHtmlDoctype=false,allowLegacyCompat=false){
  let xml;
  try{xml=new TextDecoder('utf-8',{fatal:true}).decode(data);}catch{throw Error('Could not read a UTF-8 '+label+' file.');}
  let withoutSimpleDoctype=allowSimpleHtmlDoctype
    ?xml.replace(/^(\s*(?:<\?xml\s[^?]*\?>\s*)?)<!DOCTYPE\s+html\s*>/,'$1'):xml;
  if(allowLegacyCompat)
    withoutSimpleDoctype=withoutSimpleDoctype.replace(/^(\s*(?:<\?xml\s[^?]*\?>\s*)?)<!DOCTYPE\s+html\s+SYSTEM\s+(?:"about:legacy-compat"|'about:legacy-compat')\s*>/,'$1');
  if(/<!DOCTYPE/i.test(withoutSimpleDoctype))throw Error('External or custom DOCTYPE declarations are not supported.');
  const doc=new DOMParser().parseFromString(withoutSimpleDoctype,'application/xml'),root=doc.documentElement;
  if(!root||root.localName==='parsererror'||doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length||
     doc.getElementsByTagNameNS('http://www.w3.org/1999/xhtml','parsererror').length)
    throw Error('The '+label+' is not well-formed XML.');
  return root;
}
function epubRootfile(data,onPrefix){
  const ns='urn:oasis:names:tc:opendocument:xmlns:container',root=epubMetadataRoot(data,'container.xml');
  const lists=elementChildren(root,'rootfiles',ns);
  if(root.localName!=='container'||root.namespaceURI!==ns||lists.length!==1)throw Error('Invalid EPUB container rootfile declaration.');
  const files=elementChildren(lists[0],'rootfile',ns);
  if(files.length!==1||files[0].getAttribute('media-type')!=='application/oebps-package+xml')
    throw Error('Expected one EPUB package rootfile. For multiple renditions, choose the intended OPF directly.');
  const path=files[0].getAttribute('full-path')||'';
  if(path.length>1024||/[\\\u0000-\u001F]/.test(path)||path.split('/').some(part=>!part||part==='.'||part==='..'))
    throw Error('Invalid package path in META-INF/container.xml.');
  onPrefix?.(root.prefix?'explicit':'default');
  return path;
}
async function readOpfParts(file,canceled,includeDirectory=false,allowEpub2=false){
  const header=new Uint8Array(await file.slice(0,4).arrayBuffer());
  const isZip=/\.epub$/i.test(file.name||'')||(header[0]===80&&header[1]===75&&header[2]===3&&header[3]===4);
  if(!isZip&&(!file.size||file.size>524288))throw Error('Choose an EPUB export or a UTF-8 OPF file up to 512 KiB.');
  const archive=isZip&&includeDirectory?await globalThis.KitEpubZip(file,canceled,epubRootfile,true):null;
  const data=archive?.data??(isZip?await globalThis.KitEpubZip(file,canceled,epubRootfile):await file.arrayBuffer());
  const root=epubMetadataRoot(data,'OPF');
  const version=root.getAttribute('version');
  if(root.localName!=='package'||root.namespaceURI!==opfNS||(version!=='3.0'&&!(allowEpub2&&version==='2.0')))
    throw Error(allowEpub2?'Expected an EPUB package element in the OPF namespace with version 2.0 or 3.0.':'Expected an EPUB 3 package element in the OPF namespace with version 3.0.');
  const children=(e,name)=>elementChildren(e,name,opfNS);
  const manifests=children(root,'manifest'),spines=children(root,'spine');
  if(manifests.length!==1||spines.length!==1)throw Error('Expected one top-level OPF manifest and one spine.');
  const items=children(manifests[0],'item');
  const refs=children(spines[0],'itemref');
  if(items.length>5000)throw Error('The manifest exceeds 5,000 items.');
  return {items,spine:spines[0],refs,root,archive,data};
}
async function readOverlayTimes(file,canceled){
  const {root,items}=await readOpfParts(file,canceled);
  const metadata=elementChildren(root,'metadata',opfNS);
  if(metadata.length!==1)throw Error('Expected one OPF metadata element.');
  const overlays=new Map(),ids=new Set();
  for(const item of items){
    const id=token(item.getAttribute('id'),'Manifest item');
    if(ids.has(id))throw Error('Duplicate manifest item ID. Resolve it before matching durations.');
    ids.add(id);
    if(item.getAttribute('media-type')==='application/smil+xml')overlays.set('#'+id,null);
  }
  if(!overlays.size||overlays.size>1200)throw Error('Expected 1–1,200 SMIL manifest items.');
  let total=null;
  for(const m of elementChildren(metadata[0],'meta',opfNS)){
    if(m.getAttribute('property')!=='media:duration')continue;
    const key=m.getAttribute('refines');
    if(key!==null&&!overlays.has(key))throw Error('A media:duration target does not match a local SMIL manifest ID.');
    if((key===null?total:overlays.get(key))!==null)
      throw Error('Duplicate '+(key===null?'package':'overlay')+' media:duration. Keep one declaration per target, even if the values agree.');
    const match=/^(?:(\d{2,7}):)?([0-5]\d):([0-5]\d)(\.\d{1,9})?$/.exec(m.textContent.trim());
    if(!match||m.children.length)throw Error('Expected HH:MM:SS or MM:SS with up to nine fractional digits. Enter other times manually in seconds.');
    const seconds=String(Number(match[1]||0)*3600+Number(match[2])*60+Number(match[3]))+(match[4]||'');
    sec(seconds,'Declared duration');
    if(key===null)total=seconds;else overlays.set(key,seconds);
  }
  const parts=[...overlays.values()];
  if(total===null||parts.includes(null))throw Error('Missing media:duration. Check the package total and each SMIL manifest item.');
  return {total,parts:parts.join('\n')};
}
const coverFixture=(matching)=>'<package xmlns="'+opfNS+'" version="3.0">\n'+
  '<metadata><meta name="cover" content="'+(matching?'front':'other')+'"/></metadata>\n'+
  '<manifest><item id="front" href="front.png" media-type="image/png" properties="cover-image"/>'+
  '<item id="other" href="other.png" media-type="image/png"/></manifest>\n<spine/>\n</package>\n';
function summarizeCover(items,legacy){
  const positions=[],nonImage=[],ids=new Map();
  const isDeclaredImage=type=>/^image\/[a-z0-9!#$&^_.+-]+$/i.test(type||'');
  items.forEach(({id,props,type},i)=>{
    if(id){if(!ids.has(id))ids.set(id,[]);ids.get(id).push(i+1);}
    if(!String(props||'').split(/[\t\r\n ]+/).includes('cover-image'))return;
    positions.push(i+1);
    if(!isDeclaredImage(type))nonImage.push(i+1);
  });
  if(!legacy.length)return {positions,nonImage,status:'absent',target:0};
  if(legacy.length>1)return {positions,nonImage,status:'multiple',target:0};
  const ref=String(legacy[0]||'').replace(/^[\t\r\n ]+|[\t\r\n ]+$/g,''),match=ids.get(ref)||[];
  if(!ref)return {positions,nonImage,status:'empty',target:0};
  if(!match.length)return {positions,nonImage,status:'missing',target:0};
  if(match.length>1)return {positions,nonImage,status:'ambiguous',target:0};
  const [target]=match;
  return {positions,nonImage,status:isDeclaredImage(items[target-1].type)?'resolved':'non-image',target};
}
async function readOpfCover(file,canceled=()=>false){
  const {items,root,archive,data}=await readOpfParts(file,canceled,true);
  const legacy=elementChildren(root,'metadata',opfNS).flatMap(e=>elementChildren(e,'meta',opfNS))
    .filter(e=>e.getAttribute('name')==='cover').map(e=>e.getAttribute('content'));
  const capture=summarizeCover(items.map(e=>({
    id:e.getAttribute('id'),props:e.getAttribute('properties'),type:e.getAttribute('media-type')
  })),legacy);
  if(archive){
    const pos=[...new Set([...capture.positions,...(capture.target?[capture.target]:[])])].sort((a,b)=>a-b);
    capture.members=pos.map(n=>{
      const item=items[n-1],hasBase=[item,item.parentElement,root].some(e=>e?.hasAttributeNS('http://www.w3.org/XML/1998/namespace','base'));
      const path=hasBase?null:relativeOpfMember(archive.path,item.getAttribute('href'));
      return [n,path===null?'unchecked':archive.hasMember(path)?'present':'missing'];
    });
  }
  // Match the package bytes, not the redacted report shape; a real book with
  // the same number of cover entries must still be eligible for run analytics.
  if(data.byteLength<1024){
    const text=new TextDecoder().decode(data);
    if((!archive&&(text===coverFixture(false)||text===coverFixture(true)))||
       (text===coverFixture(true)&&capture.members?.length===1&&capture.members[0][1]==='missing'))
      capture.example=true;
  }
  return JSON.stringify(capture);
}
function relativeOpfMember(packagePath,href){
  // A bounded container-relative lookup. Never interpret a remote URL or turn a path into a request.
  if(!href||href.length>1024||/[\s\u0000-\u001f\u007f\\:?#]/.test(href))return null;
  const segments=href.split('/'),base=packagePath.split('/').slice(0,-1);
  if(segments.some(p=>!p)||['.','..'].includes(segments.at(-1)))return null;
  for(const segment of segments){
    if(segment==='.')continue;
    if(segment==='..'){if(!base.length)return null;base.pop();continue;}
    let name;
    try{name=decodeURIComponent(segment);}catch{return null;}
    if(name==='.'||name==='..'||/[\u0000-\u001f\u007f/\\]/.test(name))return null;
    base.push(name);
  }
  return base.join('/');
}
function coverReport({capture}){
  let value;
  try{value=JSON.parse(capture);}catch{throw Error('Open an EPUB 3 book or UTF-8 OPF, or run the fictional example.');}
  const {positions,nonImage,status,target,members}=value??{},pos=n=>Number.isInteger(n)&&n>0&&n<=5000;
  const increasing=a=>Array.isArray(a)&&a.length<=5000&&a.every((n,i)=>pos(n)&&(!i||n>a[i-1]));
  const statuses={absent:'not declared (optional)',multiple:'more than one cover entry',empty:'cover entry has no target ID',
    missing:'target ID not found',ambiguous:'target ID is ambiguous',resolved:'resolves to image at manifest item '+target,
    'non-image':'resolves to manifest item '+target+', not declared as an image'};
  if(!increasing(positions)||!increasing(nonImage)||!nonImage.every(n=>positions.includes(n))||!Object.hasOwn(statuses,status)||
    (['resolved','non-image'].includes(status)?!pos(target):target!==0))throw Error('Invalid OPF cover readback.');
  const known=new Set([...positions,...(target?[target]:[])]);
  if(members!==undefined&&(!Array.isArray(members)||members.length!==known.size||!members.every((row,i)=>
    Array.isArray(row)&&row.length===2&&known.has(row[0])&&(!i||row[0]>members[i-1][0])&&['present','missing','unchecked'].includes(row[1]))))
    throw Error('Invalid EPUB cover member readback.');
  const list=a=>a.slice(0,20).join(', ')+(a.length>20?' … (first 20)':'');
  const byMember=flag=>members.filter(row=>row[1]===flag).map(row=>row[0]);
  return [
    positions.length?'EPUB 3 cover-image: '+positions.length+' declaration(s) at manifest item(s) '+list(positions)+
      (positions.length>1?' (expected at most one).':'.'):'EPUB 3 cover-image: not declared (optional).',
    ...(nonImage.length?['Not declared as image media: manifest item(s) '+list(nonImage)+'.']:[]),
    'Legacy cover metadata: '+statuses[status]+'.',
    ...(status==='resolved'&&positions.length===1?[positions[0]===target?
      'Both declarations select the same manifest item.':'The two declarations select different manifest items.']:[]),
    ...(members===undefined?['ZIP member presence not checked (OPF only).']:members.length?
      Object.entries({present:'Listed in ZIP',missing:'Missing from ZIP',unchecked:'Path not checked'}).flatMap(([flag,label])=>{
        const found=byMember(flag);return found.length?[label+': manifest item(s) '+list(found)+'.']:[];
      }):['No declared cover member to check in this ZIP.']),
    'Does not open, decode or verify the image, or check a storefront thumbnail.'
  ].join('\n');
}
async function readOpfNavigation(file,canceled=()=>false){
  const {items,spine,root,archive,data}=await readOpfParts(file,canceled,true);
  const nav=[],wrong=[];
  let toc='absent',matches=[];
  if(spine.hasAttribute('toc')){
    const ref=spine.getAttribute('toc').replace(/^[\t\r\n ]+|[\t\r\n ]+$/g,'');
    const targets=ref?items.flatMap((item,i)=>item.getAttribute('id')===ref?[i+1]:[]):[];
    matches=targets;
    toc=!ref?'empty':!targets.length?'missing':targets.length>1?'ambiguous':
      items[targets[0]-1].getAttribute('media-type')==='application/x-dtbncx+xml'?'ncx':'wrong';
  }
  items.forEach((item,i)=>{
    if(!(item.getAttribute('properties')||'').split(/[\t\r\n ]+/).includes('nav'))return;
    nav.push(i+1);
    if(item.getAttribute('media-type')!=='application/xhtml+xml')wrong.push(i+1);
  });
  const capture={nav,wrong,toc,matches};
  const wrongItems=new Set(wrong);
  const target=[...nav.filter(i=>!wrongItems.has(i)).map(i=>['nav',i]),...(toc==='ncx'?[['ncx',matches[0]]]:[])];
  if(archive&&target.length){
    capture.members=target.map(([kind,i])=>{
      const item=items[i-1];
      const hasBase=[item,item.parentElement,root].some(e=>e?.hasAttributeNS('http://www.w3.org/XML/1998/namespace','base'));
      const path=hasBase?null:relativeOpfMember(archive.path,item.getAttribute('href'));
      return [kind,i,path===null?'unchecked':archive.hasMember(path)?'present':'missing'];
    });
  }else if(!archive&&target.length)capture.opfOnly=true;
  if(data.byteLength<2048){
    const text=new TextDecoder().decode(data);
    if(text===studioNavOpf(true)||text===studioNavOpf(false))capture.example=true;
  }
  return JSON.stringify(capture);
}
function opfNavigationReport({capture}){
  let data;
  try{data=JSON.parse(capture);}catch{throw Error('Open a local EPUB 3 OPF file or run the fictional example.');}
  const {nav,wrong,toc,matches}=data??{},positions=v=>Array.isArray(v)&&v.length<=5000&&
    v.every((x,i)=>Number.isInteger(x)&&x>0&&x<=5000&&(!i||x>v[i-1]));
  if(![nav,wrong,matches].every(positions)||!['absent','empty','missing','ambiguous','ncx','wrong'].includes(toc))
    throw Error('Invalid OPF navigation readback.');
  const where=v=>v.slice(0,20).join(', ')+(v.length>20?' … (first 20)':'');
  const output=[nav.length===1?'EPUB 3 nav: declared on manifest item '+nav[0]+'.':nav.length?
    'EPUB 3 nav: expected one declaration; found '+nav.length+' on manifest items '+where(nav)+'.':
    'EPUB 3 nav: no manifest item declares the nav property.'];
  if(wrong.length)output.push('Nav must be declared as application/xhtml+xml: check manifest item(s) '+where(wrong)+'.');
  output.push({
    absent:'Legacy spine toc: absent; an NCX reference is optional in EPUB 3.',
    empty:'Legacy spine toc: attribute is present but empty.',
    missing:'Legacy spine toc: no manifest item has the referenced ID.',
    ambiguous:'Legacy spine toc: multiple manifest items have the referenced ID: '+where(matches)+'.',
    ncx:'Legacy spine toc: resolves to declared NCX manifest item '+matches[0]+'.',
    wrong:'Legacy spine toc: manifest item '+matches[0]+' is not declared as application/x-dtbncx+xml.'
  }[toc]);
  if(data.members!==undefined){
    if(!Array.isArray(data.members)||data.members.length>5001||!data.members.every(row=>Array.isArray(row)&&row.length===3&&
      ['nav','ncx'].includes(row[0])&&Number.isInteger(row[1])&&row[1]>=1&&row[1]<=5000&&['present','missing','unchecked'].includes(row[2])))
      throw Error('Invalid navigation member readback.');
    for(const [kind,i,state] of data.members.slice(0,20))
      output.push((kind==='nav'?'Nav':'NCX')+' manifest item '+i+': '+{present:'listed in ZIP',missing:'missing from ZIP',unchecked:'member path not checked'}[state]+'.');
    if(data.members.length>20)output.push('Only the first 20 member results are shown.');
    return output.concat('ZIP listing only: does not open the nav or NCX resource, validate links, or certify the EPUB.').join('\n');
  }
  if(data.opfOnly===true)output.push('ZIP member presence not checked (OPF only).');
  return output.concat('OPF declarations only. Does not open the nav or NCX resource, validate links, or certify the EPUB.').join('\n');
}
const spineSample='<package xmlns="'+opfNS+'" version="3.0">\n  <manifest>\n    <item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/>\n    <item id="extras" href="appendix.xhtml" media-type="application/xhtml+xml"/>\n    <item id="extras" href="notes.xhtml" media-type="application/xhtml+xml"/>\n  </manifest>\n  <spine>\n    <itemref idref="chapter"/>\n    <itemref idref="copyright"/>\n    <itemref idref="extras"/>\n    <itemref/>\n  </spine>\n</package>\n';
const spineCodes=['missing-target','ambiguous-target','missing-idref','not-one-id'];
const spineExample='{"count":4,"findings":[[2,"missing-target",[]],[3,"ambiguous-target",[2,3]],[4,"missing-idref",[]]]}';
const spineLegacySample='<package xmlns="'+opfNS+'" version="2.0">\n  <manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest>\n  <spine toc="ncx"><itemref idref="chapter"/><itemref idref="appendix"/></spine>\n</package>\n';
const spineLegacyExample='{"count":2,"findings":[[2,"missing-target",[]]]}';
function summarizeSpine(ids,refs){
  const trim=s=>String(s??'').replace(/^[\t\r\n ]+|[\t\r\n ]+$/g,'');
  const targets=new Map();
  ids.forEach((raw,i)=>{
    const id=trim(raw);
    if(!id||/[\t\r\n ]/.test(id))return;
    if(!targets.has(id))targets.set(id,[]);
    targets.get(id).push(i+1);
  });
  const findings=[];
  refs.forEach((raw,i)=>{
    const ref=trim(raw),target=targets.get(ref)||[];
    const code=!ref?'missing-idref':/[\t\r\n ]/.test(ref)?'not-one-id':
      !target.length?'missing-target':target.length>1?'ambiguous-target':'';
    if(code)findings.push([i+1,code,code==='ambiguous-target'?target.slice(0,20):[]]);
  });
  return {count:refs.length,findings};
}
async function readSpineReferences(file,canceled=()=>false){
  const {items,refs}=await readOpfParts(file,canceled,false,true);
  if(refs.length>5000)throw Error('The spine exceeds 5,000 items.');
  // Keep only local positions and reasons; no resource names are needed for the handoff.
  return JSON.stringify(summarizeSpine(items.map(e=>e.getAttribute('id')),refs.map(e=>e.getAttribute('idref'))));
}
function parseSpineCapture(capture){
  let parsed;
  try{parsed=JSON.parse(capture);}catch{throw Error('Open a local EPUB 2 or 3 book or UTF-8 OPF, or run the fictional example.');}
  const {count,findings}=parsed??{};
  const integer=(n,max)=>Number.isInteger(n)&&n>0&&n<=max;
  if(!Number.isInteger(count)||count<0||count>5000||!Array.isArray(findings)||findings.length>count||
     !findings.every((entry,i)=>Array.isArray(entry)&&entry.length===3&&integer(entry[0],count)&&
       (!i||entry[0]>findings[i-1][0])&&spineCodes.includes(entry[1])&&Array.isArray(entry[2])&&entry[2].length<=20&&
       (entry[1]==='ambiguous-target'?entry[2].length>=2:entry[2].length===0)&&
       entry[2].every((n,j)=>integer(n,5000)&&(!j||n>entry[2][j-1]))))
    throw Error('Invalid spine reference readback.');
  return {count,findings};
}
function spineReferenceCsv({capture}){
  const {count,findings}=parseSpineCapture(capture);
  return 'spine_position,issue_code\r\n'+(!count?',empty_spine\r\n':findings.map(([pos,code])=>pos+','+code+'\r\n').join(''));
}
function spineReferenceReport({capture}){
  const {count,findings}=parseSpineCapture(capture);
  const reason={
    'missing-target':'no exact manifest ID match',
    'ambiguous-target':'multiple manifest ID matches',
    'missing-idref':'missing or empty idref',
    'not-one-id':'idref is not a single token'
  };
  return [
    'Spine items: '+count+'; uniquely matched: '+(count-findings.length)+'; flagged: '+findings.length+'.',
    ...(!count?['No itemref elements found; there is no reading order to review.']:[]),
    ...findings.slice(0,100).map(([pos,code,matches])=>'Spine item '+pos+': '+reason[code]+
      (matches.length?' (manifest items '+matches.join(', ')+(matches.length===20?'; showing up to 20':'')+')':'')+'.'),
    ...(findings.length>100?['Showing the first 100 flagged items. The findings CSV includes all flagged positions.']:[]),
    'OPF references only. Does not check resource files, the TOC, rendering, or distributor acceptance.'
  ].join('\n');
}
const xhtmlNS='http://www.w3.org/1999/xhtml',xmlNS='http://www.w3.org/XML/1998/namespace';
const fragmentSample='<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="'+xhtmlNS+'"><head><title>Fictional chapter</title></head><body>\n'+
  '<a href="#chapter-summary">Working jump</a>\n<a href="#summary">Stale jump after heading rename</a>\n'+
  '<a href="#caf%C3%A9">Encoded jump</a>\n<a href="#shared">Ambiguous jump</a>\n'+
  '<a href="other.xhtml#heading">Other chapter</a>\n<h1 id="chapter-summary">Summary</h1>\n'+
  '<h2 id="café">Break</h2><p id="shared">One</p><p id="shared">Two</p>\n</body></html>\n';
const repairedFragmentSample=fragmentSample.replace('href="#summary"','href="#chapter-summary"')
  .replace('Stale jump after heading rename','Repaired jump').replace('Ambiguous jump','Unique jump')
  .replace('<p id="shared">Two</p>','<p id="shared-second">Two</p>');
const mdzipInventory='entry\t\tpart--notes\nchild\tpart\tnotes\nwrapper\t\tpart\n';
const mdzipControl=mdzipInventory.replace('part--notes','entry-notes');
const mdzipChapter='<html xmlns="'+xhtmlNS+'"><head><title>MDZip ID exercise</title></head><body>\n'+
  '<h2 id="part--notes">Entry Notes</h2><a href="#part--notes">Child Notes</a>\n'+
  '<div id="part"><h2 id="part--notes">Notes</h2></div>\n</body></html>\n';
const mdzipChapterControl=mdzipChapter.replace('id="part--notes">Entry','id="entry-notes">Entry');
function mdzipTargets(inventory){
  const byTarget=new Map();
  const input=rows(inventory,'ID inventory');
  for(const [line,pos] of input){
    const parts=line.split('\t'),[kind,prefix,id]=parts;
    const valid=v=>typeof v==='string'&&v.length>0&&v.length<=512&&!/[\s\u0000-\u001F\u007F]/u.test(v);
    if(parts.length!==3||!valid(id)||!(kind==='child'?valid(prefix):((kind==='entry'||kind==='wrapper')&&prefix==='')))
      throw Error('Line '+pos+': use 3 tab-separated columns (entry, child or wrapper; final child prefix or blank; exact ID).');
    const target=kind==='child'?prefix+'--'+id:id;
    if(!byTarget.has(target))byTarget.set(target,[]);
    byTarget.get(target).push(pos);
  }
  return {count:input.length,groups:[...byTarget.values()].filter(g=>g.length>1)};
}
function mdzipReport({inventory}){
  const {count,groups}=mdzipTargets(inventory);
  return ['Inventory rows: '+count+'; duplicate target groups: '+groups.length+'.',
    ...groups.slice(0,100).map((g,i)=>{
      const shown=g.slice(0,20);
      return 'Group '+(i+1)+': lines '+shown.join(', ')+(g.length>shown.length?' (first 20 of '+g.length+')':'')+'.';
    }),
    ...(groups.length>100?['Showing the first 100 groups; CSV includes all groups.']:[]),
    'Only submitted IDs are compared; no Markdown, path, fragment link or EPUB rendering was checked.'
  ].join('\n');
}
const fragmentCodes={missing_id:'no exact target ID',duplicate_id:'more than one exact target ID',bad_percent_encoding:'malformed percent encoding in fragment'};
const asciiTrim=s=>s.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g,'');
const imageAltCodes={
  missing_alt:'missing alt attribute',empty_alt:'explicit empty alt',whitespace_alt:'whitespace-only alt',nonempty_alt:'nonempty alt'
};
const imageAltSample='<!DOCTYPE html>\n<html xmlns="'+xhtmlNS+'" xmlns:svg="http://www.w3.org/2000/svg"><head><title>Fictional art proof</title></head><body>\n'+
  '<img src="route.svg"/><img src="divider.svg" alt=""/><img src="map.svg" alt=" &#x9; "/><img src="key.svg" alt="Four route symbols"/>\n'+
  '<svg:svg><svg:image href="ignored.svg"/></svg:svg>\n</body></html>\n';
const imageAltControl=imageAltSample.replace('src="route.svg"','src="route.svg" alt="Route from A to B"').replace('alt=" &#x9; "','alt="Map of the route"');
const imageAltExample=JSON.stringify({states:Object.keys(imageAltCodes),fictional:true});
async function readChapterXhtml(file){
  if(!file.size||file.size>524288)throw Error('Choose one extracted UTF-8 XHTML chapter up to 512 KiB.');
  const data=await file.arrayBuffer(),root=epubMetadataRoot(data,'XHTML chapter',true,true);
  if(root.localName!=='html'||root.namespaceURI!==xhtmlNS)throw Error('Expected a well-formed XHTML html root in the XHTML namespace.');
  return {data,root};
}
async function readChapterImageAlts(file){
  const {data,root}=await readChapterXhtml(file);
  const images=root.getElementsByTagNameNS(xhtmlNS,'img');
  if(images.length>5000)throw Error('Use a chapter with at most 5,000 XHTML img elements.');
  const states=Array.from(images,el=>{
    const alt=el.getAttributeNS(null,'alt');
    return alt===null?'missing_alt':alt===''?'empty_alt':/^\s+$/u.test(alt)?'whitespace_alt':'nonempty_alt';
  });
  const original=new TextDecoder().decode(data).replace(/\r\n?/g,'\n').trim();
  return JSON.stringify({states,fictional:[imageAltSample,imageAltControl].some(s=>s.trim()===original)});
}
const chapterLangCodes={
  root_missing:'root has neither declaration',
  root_no_nonblank:'root declares no nonblank value',
  disagree:'lang and xml:lang disagree on the same element'
};
const chapterCoverageCodes={
  expected_absent:'no explicit declaration on the selected element',
  expected_blank:'the selected element has only blank declarations',
  expected_position_missing:'there is no XHTML element at this position'
};
const chapterLangSample='<!DOCTYPE html>\n<html xmlns="'+xhtmlNS+'"><head><title>Fictional bilingual proof</title></head>'+
  '<body xml:lang="en-GB"><p lang="fr" xml:lang="en-GB">Bonjour.</p><p lang="EN-gb" xml:lang="en-GB">Hello.</p></body></html>\n';
const chapterLangControl=chapterLangSample.replace('<html xmlns="'+xhtmlNS+'">','<html xmlns="'+xhtmlNS+'" xml:lang="en-GB">')
  .replace('lang="fr" xml:lang="en-GB"','lang="fr" xml:lang="fr"');
const chapterLangExample=JSON.stringify({total:6,declared:3,findings:[[1,'root_missing'],[5,'disagree']],fictional:true});
const asciiFold=s=>s.replace(/[A-Z]/g,c=>c.toLowerCase());
async function readChapterLanguage(file){
  const {data,root}=await readChapterXhtml(file);
  const descendants=root.getElementsByTagNameNS(xhtmlNS,'*');
  if(descendants.length>=40000)throw Error('Use a chapter with at most 40,000 XHTML elements.');
  const findings=[];
  const coverage=[];
  let declared=0;
  [root,...descendants].forEach((el,i)=>{
    const lang=el.getAttributeNS(null,'lang'),xml=el.getAttributeNS(xmlNS,'lang');
    if(lang!==null||xml!==null)declared++;
    coverage.push(lang===null&&xml===null?'0':asciiTrim(lang??'')||asciiTrim(xml??'')?'2':'1');
    if(!i){
      if(lang===null&&xml===null)findings.push([1,'root_missing']);
      else if(!asciiTrim(lang??'')&&!asciiTrim(xml??''))findings.push([1,'root_no_nonblank']);
    }
    if(lang!==null&&xml!==null&&asciiFold(lang)!==asciiFold(xml))findings.push([i+1,'disagree']);
  });
  const original=new TextDecoder().decode(data).replace(/\r\n?/g,'\n').trim();
  return JSON.stringify({total:descendants.length+1,declared,findings,coverage:coverage.join(''),fictional:[chapterLangSample,chapterLangControl].some(s=>s.trim()===original)});
}
function parseChapterLanguage(capture){
  let x;try{x=JSON.parse(capture);}catch{throw Error('Open a local XHTML chapter or run the fictional example.');}
  const {total,declared,findings,coverage}=x??{};
  if(!Number.isInteger(total)||total<1||total>40000||!Number.isInteger(declared)||declared<0||declared>total||
    (coverage!==undefined&&(typeof coverage!=='string'||coverage.length!==total||/[^012]/.test(coverage)))||
    !Array.isArray(findings)||findings.length>total+1||!findings.every(row=>Array.isArray(row)&&row.length===2&&
      Number.isInteger(row[0])&&row[0]>=1&&row[0]<=total&&typeof row[1]==='string'&&Object.hasOwn(chapterLangCodes,row[1])))
    throw Error('Invalid XHTML language readback.');
  return {total,declared,findings,coverage};
}
function checkChapterLanguage(capture,expectations){
  const chapter=parseChapterLanguage(capture),raw=asciiTrim(expectations??'');
  if(!raw)return {...chapter,checked:0,combined:chapter.findings};
  const values=raw.split(/[,\s]+/);
  if(values.length>200||values.some(n=>!/^[1-9]\d{0,4}$/.test(n)||+n>40000)||new Set(values).size!==values.length)
    throw Error('Enter up to 200 distinct XHTML positions from 1 to 40,000, separated by commas or spaces.');
  if(!chapter.coverage)throw Error('Open an XHTML file before checking expected positions.');
  const extra=values.map(Number).sort((a,b)=>a-b).flatMap(n=>{
    const code=n>chapter.total?'expected_position_missing':{0:'expected_absent',1:'expected_blank'}[chapter.coverage[n-1]];
    return code?[[n,code]]:[];
  });
  return {...chapter,checked:values.length,combined:[...chapter.findings,...extra].sort((a,b)=>a[0]-b[0])};
}
function chapterLanguageReport({capture,expectations}){
  const {total,declared,checked,combined:findings}=checkChapterLanguage(capture,expectations);
  return ['XHTML elements: '+total+'; elements with declarations: '+declared+'; findings: '+findings.length+'.',
    ...(checked?['Expected declaration positions checked: '+checked+'.']:[]),
    ...findings.slice(0,80).map(([n,code])=>'Element '+n+': '+(chapterLangCodes[code]??chapterCoverageCodes[code])+'.'),
    ...(findings.length>80?['First 80 shown; the CSV includes every finding.']:[]),
    'Declarations only. No tag registry, actual text language, package metadata, or reading system tested.'
  ].join('\n');
}
const epubTypeNS='http://www.idpf.org/2007/ops';
const landmarksFixture=(links)=>'<html xmlns="'+xhtmlNS+'" xmlns:e="'+epubTypeNS+'"><head><title>Fictional book</title></head><body>'+
  '<nav e:type="toc"><ol><li><a href="nav.xhtml#toc">Contents</a></li></ol></nav>'+
  '<nav e:type="landmarks"><ol>'+links+'</ol></nav></body></html>\n';
const landmarkLink=(type,href)=>'<li><a'+(type?' e:type="'+type+'"':'')+' href="'+href+'">Example</a></li>';
const landmarkStart=landmarkLink('bodymatter','one.xhtml#start');
const landmarkBroken=landmarksFixture(landmarkLink('bodymatter','')+landmarkStart+landmarkStart+landmarkLink('','nav.xhtml#toc'));
const landmarkControl=landmarksFixture(landmarkStart+landmarkLink('toc','nav.xhtml#toc'));
const landmarkCodes={
  multiple:'More than one landmarks navigation section is declared',
  list_shape:'Review the list shape: one ordered list without sublists is recommended',
  no_anchors:'No landmark links were found',
  missing_type:'The link has no namespaced EPUB type',
  blank_href:'The link has no destination',
  repeated_pair:'An earlier link uses the same EPUB type token and literal destination'
};
const landmarkExample=JSON.stringify({navs:1,links:4,starts:2,findings:[[1,1,'blank_href'],[1,3,'repeated_pair'],[1,4,'missing_type']],fictional:true});
const epubTokens=node=>[...new Set((node.getAttributeNS(epubTypeNS,'type')??'').split(/[\t\n\r ]+/).filter(Boolean))];
async function readLandmarks(file){
  const {data,root}=await readChapterXhtml(file);
  if(root.getElementsByTagName('*').length>40000)throw Error('Use a navigation document with at most 40,000 elements.');
  const sections=[...root.getElementsByTagNameNS(xhtmlNS,'nav')].filter(node=>epubTokens(node).includes('landmarks'));
  if(sections.length>512)throw Error('Use a navigation document with up to 512 landmarks sections.');
  const findings=sections.length>1?[[0,0,'multiple']]:[];
  let links=0,starts=0;
  sections.forEach((section,n)=>{
    const sectionNo=n+1;
    const pending=[...section.children].reverse(),anchors=[],seen=new Set();
    let ordered=0,unordered=0;
    while(pending.length){
      const node=pending.pop();
      if(node.namespaceURI===xhtmlNS){
        if(node.localName==='nav')continue;
        if(node.localName==='ol')ordered++;
        if(node.localName==='ul')unordered++;
        if(node.localName==='a')anchors.push(node);
      }
      for(let i=node.children.length-1;i>=0;i--)pending.push(node.children[i]);
    }
    if(ordered!==1||unordered) findings.push([sectionNo,0,'list_shape']);
    links+=anchors.length;
    if(links>5000)throw Error('Use a navigation document with up to 5,000 landmark links.');
    if(!anchors.length)findings.push([sectionNo,0,'no_anchors']);
    anchors.forEach((a,i)=>{
      const types=epubTokens(a),href=asciiTrim(a.getAttributeNS(null,'href')??''),pos=i+1;
      if(!types.length)findings.push([sectionNo,pos,'missing_type']);
      if(!href)findings.push([sectionNo,pos,'blank_href']);
      if(!href||!types.length)return;
      if(types.includes('bodymatter'))starts++;
      const keys=types.map(type=>JSON.stringify([type,href]));
      if(keys.some(key=>seen.has(key)))findings.push([sectionNo,pos,'repeated_pair']);
      keys.forEach(key=>seen.add(key));
    });
  });
  const original=new TextDecoder().decode(data).replace(/\r\n?/g,'\n').trim();
  return JSON.stringify({navs:sections.length,links,starts,findings,
    fictional:[landmarkBroken,landmarkControl].some(s=>s.trim()===original)});
}
function parseLandmarks(capture){
  let x;try{x=JSON.parse(capture);}catch{throw Error('Open a local navigation document or run the fictional example.');}
  const {navs,links,starts,findings}=x??{};
  const pos=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  if(!pos(navs,512)||!pos(links,5000)||!pos(starts,links)||!Array.isArray(findings)||
    findings.length>navs*2+links*2+1||!findings.every(row=>Array.isArray(row)&&row.length===3&&
      pos(row[0],navs)&&pos(row[1],links)&&typeof row[2]==='string'&&Object.hasOwn(landmarkCodes,row[2])))
    throw Error('Invalid EPUB landmarks readback.');
  return {navs,links,starts,findings};
}
const landmarkBoundary='Landmarks are optional. Destinations are compared as written, not resolved or opened. Reader start behavior is not predicted.';
function landmarkReport({capture}){
  const {navs,links,starts,findings}=parseLandmarks(capture);
  return ['Landmarks sections: '+navs+'; landmark links: '+links+'; bodymatter links with a destination: '+starts+'.',
    'Findings: '+findings.length+'.',
    ...findings.slice(0,80).map(([n,i,code])=>(n?'Landmarks '+n+(i?', link '+i:'')+': ':'')+landmarkCodes[code]+'.'),
    ...(findings.length>80?['First 80 shown; the CSV includes all findings.']:[]),landmarkBoundary].join('\n');
}
const pageListMixed='<html xmlns="'+xhtmlNS+'" xmlns:epub="'+epubTypeNS+'"><head><title>Fictional navigation</title></head><body>'+
  '<nav epub:type="toc"><ol><li><a href="one.xhtml">Start</a></li></ol></nav>'+
  '<nav epub:type="page-list" hidden="hidden"><ol><li><a href="one.xhtml#iv">iv</a></li><li><a href="one.xhtml#iv">1</a></li>'+
  '<li><a>2</a><ol><li><a href="two.xhtml#p3">3</a></li></ol></li></ol></nav></body></html>\n';
const pageListControl=pageListMixed.replace('<a href="one.xhtml#iv">1','<a href="one.xhtml#p1">1')
  .replace('<li><a>2</a><ol><li><a href="two.xhtml#p3">3</a></li></ol></li>',
    '<li><a href="one.xhtml#p2">2</a></li><li><a href="two.xhtml#p3">3</a></li>');
const pageListWrapped=pageListControl.replace('hidden="hidden"><ol>','hidden="hidden"><div><ol>').replace('</ol></nav></body>','</ol></div></nav></body>');
const pageListExample=JSON.stringify({navTotal:2,pageNavs:[2],listCount:2,anchorCount:4,findings:[[0,'list_shape'],[2,'repeated_href'],[3,'blank_href']],fictional:true});
const pageListReviewed=JSON.stringify({...JSON.parse(pageListExample),listCount:1,findings:[]});
const pageListWrappedExample=JSON.stringify({...JSON.parse(pageListReviewed),findings:[[0,'nav_child_model']]});
const pageListCodes={no_page_list:'no EPUB page-list declaration in this file',multiple_page_lists:'more than one declared page-list',
  list_shape:'expected one ordered list without nested sublists',nav_child_model:'expected a direct XHTML ordered list, optionally preceded by one XHTML heading',no_anchors:'no XHTML anchors to review',
  blank_href:'missing or blank href',repeated_href:'literal href repeats an earlier link destination'};
async function readEpubPageList(file,canceled=()=>false){
  const signature=new Uint8Array(await file.slice(0,4).arrayBuffer());
  const zip=/\.epub$/i.test(file.name||'')||(signature[0]===80&&signature[1]===75&&signature[2]===3&&signature[3]===4);
  const {data,root}=zip
    ?await readNavigationArchive(file,canceled).then(({navData,root})=>({data:navData,root}))
    :await readChapterXhtml(file);
  if(root.getElementsByTagName('*').length>=40000)throw Error('Use a navigation document with at most 40,000 elements.');
  const navs=[...root.getElementsByTagNameNS(xhtmlNS,'nav')],pageNavs=[];
  navs.forEach((nav,i)=>{if((nav.getAttributeNS(epubTypeNS,'type')??'').split(/[\t\n\r ]+/).includes('page-list'))pageNavs.push(i+1);});
  const findings=[];
  let listCount=0,anchorCount=0;
  if(!pageNavs.length)findings.push([0,'no_page_list']);
  else if(pageNavs.length>1)findings.push([0,'multiple_page_lists']);
  else{
    const nav=navs[pageNavs[0]-1];
    const owned=el=>{for(let p=el.parentElement;p;p=p.parentElement){
      if(p.namespaceURI===xhtmlNS&&p.localName==='nav')return p===nav;
    }return false;};
    const lists=[...nav.getElementsByTagNameNS(xhtmlNS,'ol')].filter(owned);
    const anchors=[...nav.getElementsByTagNameNS(xhtmlNS,'a')].filter(owned);
    listCount=lists.length;anchorCount=anchors.length;
    if(anchorCount>5000)throw Error('Use a page-list with up to 5,000 anchors.');
    const children=[...nav.children];
    const is=(el,pattern)=>el?.namespaceURI===xhtmlNS&&pattern.test(el.localName);
    if(!((children.length===1&&is(children[0],/^ol$/))||
         (children.length===2&&is(children[0],/^h[1-6]$/)&&is(children[1],/^ol$/))))
      findings.push([0,'nav_child_model']);
    if(listCount!==1||[...nav.getElementsByTagNameNS(xhtmlNS,'ul')].some(owned))findings.push([0,'list_shape']);
    if(!anchorCount)findings.push([0,'no_anchors']);
    const seen=new Set();
    anchors.forEach((el,i)=>{
      const raw=el.getAttributeNS(null,'href'),href=asciiTrim(raw??'');
      if(!href)findings.push([i+1,'blank_href']);
      else if(seen.has(href))findings.push([i+1,'repeated_href']);
      else seen.add(href);
    });
  }
  const original=new TextDecoder().decode(data).replace(/\r\n?/g,'\n').trim();
  return JSON.stringify({navTotal:navs.length,pageNavs,listCount,anchorCount,findings,fictional:[pageListMixed,pageListControl,pageListWrapped].some(s=>s.trim()===original)});
}
function parseEpubPageList(capture){
  let x;try{x=JSON.parse(capture);}catch{throw Error('Open a local navigation document or run the fictional example.');}
  const {navTotal,pageNavs,listCount,anchorCount,findings}=x??{};
  const pos=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  if(!pos(navTotal,40000)||!pos(listCount,40000)||!pos(anchorCount,5000)||
    !Array.isArray(pageNavs)||pageNavs.length>navTotal||!pageNavs.every((n,i)=>pos(n,navTotal)&&n>(pageNavs[i-1]??0))||
    !Array.isArray(findings)||findings.length>anchorCount+3||!findings.every(row=>Array.isArray(row)&&row.length===2&&
      pos(row[0],anchorCount)&&typeof row[1]==='string'&&Object.hasOwn(pageListCodes,row[1])))
    throw Error('Invalid EPUB page-list readback.');
  return {navTotal,pageNavs,listCount,anchorCount,findings};
}
function epubPageListReport({capture}){
  const {navTotal,pageNavs,listCount,anchorCount,findings}=parseEpubPageList(capture);
  return ['XHTML nav elements: '+navTotal+'; declared page-lists: '+pageNavs.length+'.',
    ...(pageNavs.length===1?['Nav '+pageNavs[0]+': ordered lists '+listCount+'; XHTML anchors '+anchorCount+'.']:[]),
    ...findings.slice(0,80).map(([n,code])=>(n?'Page-list link '+n+': ':'Review: ')+pageListCodes[code]+'.'),
    ...(findings.length>80?['First 80 findings shown; CSV includes them all.']:[]),
    'A page-list is optional. Checks only the opened navigation document. Targets, pagination, labels and reading systems were not checked.'
  ].join('\n');
}
const pageOrderFixtureOpf='<package xmlns="'+opfNS+'" version="3.0"><manifest>'+
  '<item id="nav" href="nav/nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>'+
  ['title','one','two','copyright'].map(n=>'<item id="'+n+'" href="text/'+n+'.xhtml" media-type="application/xhtml+xml"/>').join('')+
  '</manifest><spine>'+['title','one','two','copyright'].map(n=>'<itemref idref="'+n+'"/>').join('')+'</spine></package>';
const pageOrderFixtureNav=order=>'<html xmlns="'+xhtmlNS+'" xmlns:epub="'+epubTypeNS+'"><head><title>Fictional page order</title></head><body>'+
  '<nav epub:type="page-list"><ol>'+order.map(n=>'<li><a href="../text/'+n+'.xhtml#marker">'+({title:'i',one:'1',two:'2',copyright:'ii'}[n])+'</a></li>').join('')+'</ol></nav></body></html>';
const pageOrderMixed=pageOrderFixtureNav(['title','copyright','one','two']);
const pageOrderControl=pageOrderFixtureNav(['title','one','two','copyright']);
const pageOrderDemo=JSON.stringify({spineCount:4,pageLists:1,ranks:[1,4,2,3],fictional:true});
async function readNavigationArchive(file,canceled=()=>false){
  const {items,refs,archive,data,root:packageRoot}=await readOpfParts(file,canceled,true);
  if(!archive)throw Error('Open the EPUB 3 export itself, not an extracted OPF.');
  if(refs.length>5000)throw Error('The spine exceeds 5,000 items.');
  if([packageRoot,...packageRoot.getElementsByTagName('*')].some(e=>e.hasAttributeNS(xmlNS,'base')))
    throw Error('Custom base paths in the package are not supported.');
  const nav=items.filter(e=>(e.getAttribute('properties')||'').split(/[\t\r\n ]+/).includes('nav'));
  if(nav.length!==1||nav[0].getAttribute('media-type')!=='application/xhtml+xml')
    throw Error('Expected exactly one EPUB navigation XHTML declared in the manifest.');
  const navPath=relativeOpfMember(archive.path,nav[0].getAttribute('href'));
  if(!navPath)throw Error('The navigation member path could not be resolved locally.');
  const navData=await archive.readMember(navPath);
  const root=epubMetadataRoot(navData,'navigation XHTML',true,true);
  if(root.localName!=='html'||root.namespaceURI!==xhtmlNS)throw Error('Expected an XHTML navigation document.');
  if(root.getElementsByTagName('*').length>=40000)throw Error('Use a navigation document with fewer than 40,000 elements.');
  if(root.querySelector('base')||[root,...root.getElementsByTagName('*')].some(e=>e.hasAttributeNS(xmlNS,'base')))
    throw Error('Custom base paths in navigation XHTML are not supported.');
  return {items,refs,archive,data,navData,navPath,root};
}
function typedNav(root,type){
  return [...root.getElementsByTagNameNS(xhtmlNS,'nav')].filter(e=>(e.getAttributeNS(epubTypeNS,'type')||'').split(/[\t\r\n ]+/).includes(type));
}
function* directNavLinks(list){
  for(const a of list.getElementsByTagNameNS(xhtmlNS,'a')){
    let owner=a.parentElement;
    while(owner&&!(owner.namespaceURI===xhtmlNS&&owner.localName==='nav'))owner=owner.parentElement;
    if(owner===list)yield a;
  }
}
function navLinkMember(navPath,a){
  const href=asciiTrim(a.getAttributeNS(null,'href')||''),part=href.split('#')[0];
  return part?relativeOpfMember(navPath,part):href.startsWith('#')&&href.length>1?navPath:null;
}
async function readPageOrder(file,canceled=()=>false){
  const {items,refs,archive,data,navData,navPath,root}=await readNavigationArchive(file,canceled);
  const lists=typedNav(root,'page-list');
  const byId=new Map(),byMember=new Map(),manifestCounts=new Map();
  for(const item of items){
    const id=item.getAttribute('id'),path=relativeOpfMember(archive.path,item.getAttribute('href'));
    if(id)byId.set(id,byId.has(id)?null:path);
    if(path)manifestCounts.set(path,(manifestCounts.get(path)||0)+1);
  }
  refs.forEach((ref,i)=>{
    const path=byId.get(ref.getAttribute('idref'));
    if(path&&manifestCounts.get(path)===1&&archive.hasMember(path))byMember.set(path,byMember.has(path)?0:i+1);
  });
  const ranks=[];
  if(lists.length===1){
    const list=lists[0];
    for(const a of directNavLinks(list)){
      if(ranks.length===5000)throw Error('Use a page-list with up to 5,000 anchors.');
      ranks.push(byMember.get(navLinkMember(navPath,a))||0);
    }
  }
  const decoder=new TextDecoder();
  const fictional=archive.path==='EPUB/package.opf'&&navPath==='EPUB/nav/nav.xhtml'&&
    ranks.length===4&&ranks.every(Boolean)&&decoder.decode(data)===pageOrderFixtureOpf&&
    [pageOrderMixed,pageOrderControl].includes(decoder.decode(navData));
  return JSON.stringify({spineCount:refs.length,pageLists:lists.length,ranks,fictional});
}
const tocFixture=(complete)=>'<html xmlns="'+xhtmlNS+'" xmlns:epub="'+epubTypeNS+'" xml:lang="en"><head><title>Contents</title></head><body>'+
  '<nav epub:type="toc"><h1>Contents</h1><ol><li><a href="one.xhtml">Chapter one</a></li>'+
  (complete?'<li><a href="two.xhtml">Chapter two</a></li>':'')+'</ol></nav></body></html>';
const tocPromised=(matches)=>tocFixture(true).replace('href="two.xhtml"','href="two.xhtml#section-'+(matches?'b':'a')+'"');
const tocTicket='EPUB/one.xhtml\nEPUB/two.xhtml#section-b\n';
const tocCoverageDemo=JSON.stringify({states:['linked','not_linked'],links:1,others:0,fictional:true,destinations:[['EPUB/one.xhtml','',true]]});
const tocBoundary='Document-level editorial check, not an EPUB validity verdict. Intentionally unlisted chapters may be fine. Fragment IDs and chapter contents were not checked.';
function tocDestination(href,base,allowSameDocument){
  if(!href||href.length>2048)return null;
  const hash=href.indexOf('#'),part=hash<0?href:href.slice(0,hash);
  const path=part?relativeOpfMember(base,part):allowSameDocument&&hash===0&&href.length>1?base:null;
  if(!path)return null;
  let fragment;
  try{fragment=hash<0?'':decodeURIComponent(href.slice(hash+1));}catch{return null;}
  if(/[\u0000-\u001f\u007f]/.test(fragment))return null;
  return [path,fragment];
}
const anchorOpf=studioNavOpf(true);
const anchorNav=tocFixture(true).replace('href="two.xhtml"','href="two.xhtml#section-b"');
const anchorChapter=present=>'<html xmlns="'+xhtmlNS+'" xml:lang="en"><head><title>Fictional chapter</title></head><body><h1 id="'+(present?'section-b':'section-c')+'">Chapter two</h1></body></html>';
const topNav=anchorNav.replace('#section-b','#top');
const anchorVariants={
  'top-fallback':anchorChapter(false),
  'top-exact':anchorChapter(false).replace('id="section-c"','id="top"'),
  stale:anchorChapter(false),restored:anchorChapter(true),
  case:anchorChapter(true).replace('id="section-b"','id="Section-B"'),
  duplicate:anchorChapter(true).replace('</body>','<p id="section-b">Another destination</p></body>')
};
const anchorIssues={
  unsupported_url:'unsupported or malformed destination; not checked',
  missing_member:'target file is absent from the ZIP',
  unchecked_xhtml:'target is not an unambiguous readable XHTML manifest item',
  missing_id:'target file exists but contains no exact matching ID',
  duplicate_id:'target ID is not unique in the file'
};
const anchorDemo=JSON.stringify({total:2,checked:1,whole:1,findings:[[2,'missing_id']],fictional:true});
async function readTocAnchors(file,canceled=()=>false){
  const {items,archive,data,navData,navPath,root}=await readNavigationArchive(file,canceled);
  const tocs=typedNav(root,'toc');
  if(tocs.length!==1)throw Error('Expected one unambiguous epub:type="toc" section.');
  const declarations=new Map(),cache=new Map();
  for(const item of items){
    const path=relativeOpfMember(archive.path,item.getAttribute('href'));
    if(path)declarations.set(path,!declarations.has(path)&&item.getAttribute('media-type')==='application/xhtml+xml');
  }
  let total=0,checked=0,whole=0,readCount=0,fixtureChapter=false;
  const findings=[],caseHints=[],decoder=new TextDecoder();
  let topFallbacks=0;
  for(const a of directNavLinks(tocs[0])){
    if(canceled())throw Error('Read superseded.');
    if(++total>5000)throw Error('Use a table of contents with up to 5,000 links.');
    const href=asciiTrim(a.getAttributeNS(null,'href')||'');
    const target=tocDestination(href,navPath,true);
    if(!target||target[1].includes(':~:')){findings.push([total,'unsupported_url']);continue;}
    const [path,id]=target;
    if(!archive.hasMember(path)){findings.push([total,'missing_member']);continue;}
    if(!id){whole++;continue;}
    if(!declarations.get(path)){findings.push([total,'unchecked_xhtml']);continue;}
    if(!cache.has(path)){
      if(++readCount>32)throw Error('More than 32 XHTML targets. Use a full EPUB checker for this book.');
      let ids=null;
      try{
        const bytes=path===navPath?navData:await archive.readMember(path);
        const doc=path===navPath?root:epubMetadataRoot(bytes,'target XHTML',true,true);
        if(doc.localName==='html'&&doc.namespaceURI===xhtmlNS&&doc.getElementsByTagName('*').length<40000){
          ids=new Map();
          for(const el of [doc,...doc.getElementsByTagName('*')]){
            for(const value of new Set([el.getAttributeNS(null,'id'),el.getAttributeNS(xmlNS,'id')])){
              if(value)ids.set(value,(ids.get(value)||0)+1);
            }
          }
          if(path==='EPUB/two.xhtml')fixtureChapter=Object.values(anchorVariants).includes(decoder.decode(bytes));
        }
      }catch{if(canceled())throw Error('Read superseded.');}
      const folded=new Set();
      if(ids)for(const value of ids.keys())if(/^[\x21-\x7e]+$/.test(value))folded.add(value.toLowerCase());
      cache.set(path,{ids,folded});
    }
    const {ids,folded}=cache.get(path);
    if(!ids){findings.push([total,'unchecked_xhtml']);continue;}
    const n=ids.get(id)||0;
    if(!n&&/^top$/i.test(id))topFallbacks++;
    checked++;
    if(!n&&/^[\x21-\x7e]+$/.test(id)&&folded.has(id.toLowerCase()))caseHints.push(total);
    if(n!==1)findings.push([total,n?'duplicate_id':'missing_id']);
  }
  return JSON.stringify({total,checked,whole,findings,caseHints,topFallbacks,fictional:fixtureChapter&&total===2&&
    archive.path==='EPUB/package.opf'&&navPath==='EPUB/nav.xhtml'&&decoder.decode(data)===anchorOpf&&
    [anchorNav,topNav].includes(decoder.decode(navData))});
}
function anchorCapture(capture){
  let r;try{r=JSON.parse(capture);}catch{throw Error('Open an EPUB 3 export, or run the fictional example.');}
  const {total,checked,whole,findings}=r??{},count=n=>Number.isInteger(n)&&n>=0&&n<=5000;
  if(![total,checked,whole].every(count)||checked+whole>total||
     !Array.isArray(findings)||findings.length>total-whole||!findings.every((x,i)=>Array.isArray(x)&&x.length===2&&
     count(x[0])&&x[0]>0&&x[0]<=total&&(!i||findings[i-1][0]<x[0])&&Object.hasOwn(anchorIssues,x[1])))
    throw Error('Invalid EPUB TOC target readback.');
  if(r.topFallbacks!==undefined&&(!count(r.topFallbacks)||r.topFallbacks>findings.filter(([,code])=>code==='missing_id').length))
    throw Error('Invalid EPUB TOC fallback count.');
  const attempted=findings.filter(([,c])=>c==='missing_id'||c==='duplicate_id').length;
  if(attempted>checked||findings.length-attempted!==total-checked-whole)throw Error('Invalid EPUB TOC target totals.');
  return r;
}
const anchorBoundary='Checks the EPUB 3 TOC only. Does not check NCX, agreed editorial destinations, text fragments, or reader behavior.';
function anchorReport({capture}){
  const {total,checked,whole,findings,caseHints,topFallbacks}=anchorCapture(capture);
  const hints=new Set(Array.isArray(caseHints)?caseHints:[]);
  const notVerified=findings.filter(([,code])=>code==='unchecked_xhtml'||code==='unsupported_url').length;
  const problems=findings.length-notVerified;
  return ['TOC links: '+total+'; exact fragment checks: '+checked+'; document-level only: '+whole+'; findings: '+findings.length+'.',
    'Confirmed target problems: '+problems+'; not verified: '+notVerified+'.',
    ...(!checked?['No exact fragment IDs checked.']:[]),
    ...(topFallbacks?['Missing #top IDs (possible document-top fallback): '+topFallbacks+'. A reader may still jump to the top. Check the source ID and run EPUBCheck.']:[]),
    ...findings.slice(0,80).map(([pos,code])=>'TOC link '+pos+': '+anchorIssues[code]+'.'+(code==='missing_id'&&hints.has(pos)?' A case-only ASCII match exists in this file. Check capitalization.':'')),
    ...(findings.length>80?['First 80 shown. Download all finding positions.']:[]),anchorBoundary].join('\n');
}
async function readTocCoverage(file,canceled=()=>false){
  const {items,refs,archive,data,navData,navPath,root}=await readNavigationArchive(file,canceled);
  const tocs=typedNav(root,'toc');
  if(tocs.length!==1)throw Error('Expected one unambiguous epub:type="toc" section.');
  const byId=new Map(),occurrences=new Map();
  for(const item of items){
    const id=item.getAttribute('id'),path=relativeOpfMember(archive.path,item.getAttribute('href'));
    if(id)byId.set(id,byId.has(id)?null:item);
    if(path)occurrences.set(path,(occurrences.get(path)||0)+1);
  }
  const paths=refs.map(ref=>{
    if(ref.getAttribute('linear')==='no')return null;
    if(ref.hasAttribute('linear')&&ref.getAttribute('linear')!=='yes')return null;
    const item=byId.get(ref.getAttribute('idref'));
    if(item?.getAttribute('media-type')!=='application/xhtml+xml')return null;
    const path=relativeOpfMember(archive.path,item.getAttribute('href'));
    if(!path||occurrences.get(path)!==1||!archive.hasMember(path))return null;
    return path;
  });
  const absoluteCounts=new Map();
  for(const path of paths)if(path)absoluteCounts.set(path,(absoluteCounts.get(path)||0)+1);
  const covered=new Set(),destinations=new Map();
  let links=0,others=0,destinationSize=0,destinationLimit=false;
  for(const a of directNavLinks(tocs[0])){
    if(++links>5000)throw Error('Use a table of contents with up to 5,000 anchors.');
    const path=navLinkMember(navPath,a);
    if(absoluteCounts.get(path)===1)covered.add(path);else others++;
    const target=tocDestination(asciiTrim(a.getAttributeNS(null,'href')||''),navPath,true);
    if(target&&!destinationLimit){
      const key=JSON.stringify(target);
      if(!destinations.has(key)){
        const entry=[...target,archive.hasMember(target[0])];
        destinationSize+=JSON.stringify(entry).length+1;
        if(destinationSize>84000){destinations.clear();destinationLimit=true;}
        else destinations.set(key,entry);
      }
    }
  }
  const states=paths.map((path,i)=>refs[i].getAttribute('linear')==='no'?'nonlinear':
    !path||absoluteCounts.get(path)!==1?'unchecked':covered.has(path)?'linked':'not_linked');
  const decoder=new TextDecoder(),fixture=archive.path==='EPUB/package.opf'&&navPath==='EPUB/nav.xhtml'&&
    decoder.decode(data)===studioNavOpf(true)&&[tocFixture(true),tocFixture(false),tocPromised(true),tocPromised(false)].includes(decoder.decode(navData))&&
    states.length===2&&states.every(s=>s==='linked'||s==='not_linked');
  return JSON.stringify({states,links,others,fictional:fixture,destinations:destinationLimit?null:[...destinations.values()]});
}
const tocTicketIssues={not_declared:'no TOC link declares this destination',other_fragment:'the TOC links to this member but not the specified destination',member_absent:'the TOC declares this destination but the member is absent from the ZIP'};
function parseTocTicket(expected){
  const raw=String(expected??'');
  if(!raw.trim())return [];
  if(raw.length>65536)throw Error('Keep the expected destinations within 65,536 characters.');
  const seen=new Set(),rows=[];
  raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/).forEach((line,i)=>{
    const href=asciiTrim(line);
    if(!href)return;
    if(rows.length>=512)throw Error('Provide at most 512 expected destinations.');
    const pathPart=href.split('#')[0],target=tocDestination(href,'package.opf',false);
    if(!target||pathPart.split('/').some(p=>p==='.'||p==='..')||href.endsWith('#')||(href.match(/#/g)||[]).length>1)
      throw Error('Expected destination line '+(i+1)+': enter a ZIP-root member path with optional #fragment (encode spaces as %20).');
    const key=JSON.stringify(target);
    if(seen.has(key))throw Error('Expected destination line '+(i+1)+': repeats an earlier expected destination.');
    seen.add(key);
    rows.push([i+1,key,target[0]]);
  });
  return rows;
}
function checkTocTicket(expected,d){
  const rows=parseTocTicket(expected);
  if(!rows.length)return null;
  if(d.destinations===null)throw Error('The TOC destination list is too large for this optional comparison. Clear the expected list to run the document coverage check.');
  const dest=d.destinations;
  if(!Array.isArray(dest)||dest.length>5000||!dest.every(r=>Array.isArray(r)&&r.length===3&&typeof r[0]==='string'&&r[0].length<=2048&&typeof r[1]==='string'&&r[1].length<=2048&&typeof r[2]==='boolean'))
    throw Error('Open the EPUB again to compare its TOC destinations.');
  const byKey=new Map(dest.map(([p,h,present])=>[JSON.stringify([p,h]),present]));
  const byPath=new Set(dest.map(r=>r[0])),findings=[];
  // The path may have an ASCII case typo. Never fold fragments or accept a
  // near match. Competing declared spellings suppress the hint.
  const caseKey=(p,h)=>JSON.stringify([p.replace(/[A-Z]/g,c=>c.toLowerCase()),h]);
  const candidates=new Map();
  for(const [path,fragment,present] of dest){
    const folded=caseKey(path,fragment);
    candidates.set(folded,present&&!candidates.has(folded));
  }
  let matched=0;
  for(const [line,key,member] of rows){
    if(byKey.get(key)===true)matched++;
    else{
      const code=byKey.has(key)?'member_absent':byPath.has(member)?'other_fragment':'not_declared';
      const hint=code==='not_declared'&&candidates.get(caseKey(...JSON.parse(key)))===true;
      findings.push([line,code,hint]);
    }
  }
  return {checked:rows.length,matched,findings};
}
function tocCoverage({capture,expected}){
  let d;try{d=JSON.parse(capture);}catch{throw Error('Open one EPUB 3 export or load the fictional example.');}
  const {states,links,others}=d??{},valid=new Set(['linked','not_linked','unchecked','nonlinear']);
  if(!Array.isArray(states)||states.length>5000||!states.every(s=>valid.has(s))||
     !Number.isInteger(links)||links<0||links>5000||!Number.isInteger(others)||others<0||others>links)
    throw Error('Invalid table-of-contents coverage readback.');
  const count={linked:0,not_linked:0,unchecked:0,nonlinear:0},findings=[];
  states.forEach((s,i)=>{count[s]++;if(s==='not_linked'||s==='unchecked')findings.push([i+1,s]);});
  return {count,findings,links,others,ticket:checkTocTicket(expected,d)};
}
function tocCoverageReport(input){
  const {count,findings,links,others,ticket}=tocCoverage(input);
  return ['Primary XHTML spine positions linked: '+count.linked+'; not linked: '+count.not_linked+'; unresolved primary: '+count.unchecked+'; non-linear skipped: '+count.nonlinear+'.',
    'TOC links: '+links+'; not matched to a unique primary XHTML position: '+others+'.',
    ...findings.slice(0,80).map(([pos,code])=>'Spine entry '+pos+': '+(code==='not_linked'?'no TOC link targets this document':'could not identify a unique delivered primary XHTML document')+'.'),
    ...(findings.length>80?['The CSV includes all finding positions.']:[]),tocBoundary,
    ...(ticket?['Expected destination lines matched: '+ticket.matched+' of '+ticket.checked+'.',
      ...ticket.findings.slice(0,80).map(([line,code,hint])=>'Expected line '+line+': '+tocTicketIssues[code]+'.'+
        (hint?' One declared path differs only in ASCII letter case. Check the folder and file spelling.':'')),
      ...(ticket.findings.length>80?['The CSV includes all expected-destination findings.']:[]),
      'Compares declared destination text after path and URL decoding. Does not verify that a fragment ID exists in the chapter.']:[])].join('\n');
}
function pageOrderFinding(capture){
  let d;try{d=JSON.parse(capture);}catch{throw Error('Open a local EPUB 3 export or load the fictional example.');}
  const {spineCount,pageLists,ranks}=d??{};
  const pos=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  if(!pos(spineCount,5000)||!pos(pageLists,40000)||!Array.isArray(ranks)||ranks.length>5000||
    !ranks.every(n=>pos(n,spineCount))||(pageLists!==1&&ranks.length))throw Error('Invalid page-list order readback.');
  const misses=[],backwards=[];
  let prior=0;
  ranks.forEach((n,i)=>{
    if(!n){misses.push(i+1);prior=0;return;}
    if(prior&&ranks[prior-1]>n)backwards.push([prior,i+1,ranks[prior-1],n]);
    prior=i+1;
  });
  return {spineCount,pageLists,ranks,misses,backwards};
}
const pageOrderBoundary='Document order only, not an EPUB validity verdict. Does not check anchors within a document or how any reader displays page numbers.';
function pageOrderReport({capture}){
  const {spineCount,pageLists,ranks,misses,backwards}=pageOrderFinding(capture);
  return ['Spine entries: '+spineCount+'; page-lists: '+pageLists+'.',
    ...(pageLists===1?['Page-list links: '+ranks.length+'; mapped: '+(ranks.length-misses.length)+'; unmapped: '+misses.length+'.',
      'Backward moves between adjacent mapped links: '+backwards.length+'.',
      ...backwards.slice(0,80).map(([a,b,x,y])=>'Links '+a+' → '+b+': spine entries '+x+' → '+y+'.'),
      ...(misses.length?['Unmapped link positions: '+misses.slice(0,80).join(', ')+(misses.length>80?' …':'.')]:[]),
      ...(backwards.length>80||misses.length>80?['The CSV includes all finding positions.']:[])]:
      [pageLists?'Choose an export with one unambiguous page-list.':'No page-list declared. There are no positions to compare.']),
    pageOrderBoundary].join('\n');
}
function parseImageAltCapture(capture){
  let x;try{x=JSON.parse(capture);}catch{throw Error('Open a local XHTML chapter or run the fictional example.');}
  if(!Array.isArray(x?.states)||x.states.length>5000||
    !x.states.every(code=>typeof code==='string'&&Object.hasOwn(imageAltCodes,code)))
    throw Error('Invalid XHTML image alt readback.');
  return x.states;
}
function imageAltReport({capture}){
  const states=parseImageAltCapture(capture),counts=Object.fromEntries(Object.keys(imageAltCodes).map(code=>[code,0]));
  states.forEach(code=>counts[code]++);
  return ['XHTML images: '+states.length+'; missing alt: '+counts.missing_alt+'; explicit empty: '+counts.empty_alt+
    '; whitespace-only: '+counts.whitespace_alt+'; nonempty: '+counts.nonempty_alt+'.',
    ...states.slice(0,80).map((code,i)=>'Image '+(i+1)+': '+imageAltCodes[code]+'.'),
    ...(states.length>80?['First 80 shown; the CSV includes every image position.']:[]),
    'Attribute inventory only. Review image intent and wording manually; this does not check rendering or accessibility conformance.'
  ].join('\n');
}
async function readChapterFragments(file){
  if(!file.size||file.size>524288)throw Error('Choose one extracted UTF-8 XHTML chapter up to 512 KiB.');
  const data=await file.arrayBuffer(),root=epubMetadataRoot(data,'XHTML chapter',true);
  if(root.localName!=='html'||root.namespaceURI!==xhtmlNS)throw Error('Expected a well-formed XHTML html root in the XHTML namespace.');
  const elements=[root,...root.getElementsByTagName('*')],targets=new Map();
  if(elements.length>40000)throw Error('Use a chapter with at most 40,000 elements.');
  for(const el of elements){
    if(el.hasAttributeNS(xmlNS,'base')||(el.namespaceURI===xhtmlNS&&el.localName==='base'&&el.hasAttribute('href')))
      throw Error('This chapter changes its base URL. Verify those links with the full EPUB checker instead.');
    // Look at exact ID attributes only. One element can declare the same value twice.
    for(const id of new Set([el.getAttribute('id'),el.getAttributeNS(xmlNS,'id')]))
      if(id)targets.set(id,(targets.get(id)||0)+1);
  }
  let total=0,checked=0;
  const findings=[];
  for(const el of root.getElementsByTagNameNS(xhtmlNS,'a')){
    if(!el.hasAttribute('href'))continue;
    if(++total>5000)throw Error('Use a chapter with at most 5,000 XHTML links.');
    const href=asciiTrim(el.getAttribute('href'));
    if(!href.startsWith('#')||href.length===1||href.includes(':~:'))continue;
    let id;
    try{id=decodeURIComponent(href.slice(1));}catch{checked++;findings.push([total,'bad_percent_encoding']);continue;}
    const count=targets.get(id)||0;
    // Unmatched #top can be a built-in document-top destination.
    if(!count&&/^top$/i.test(id))continue;
    checked++;
    if(count!==1)findings.push([total,count?'duplicate_id':'missing_id']);
  }
  const original=new TextDecoder().decode(data).replace(/\r\n?/g,'\n').trim();
  return JSON.stringify({total,checked,findings,fictional:[fragmentSample,repairedFragmentSample,mdzipChapter,mdzipChapterControl].some(sample=>original===sample.trim())});
}
function parseFragmentCapture(capture){
  let x;try{x=JSON.parse(capture);}catch{throw Error('Open a local XHTML chapter or run the fictional example.');}
  const {total,checked,findings}=x??{};
  if(!Number.isInteger(total)||total<0||total>5000||!Number.isInteger(checked)||checked<0||checked>total||
    !Array.isArray(findings)||findings.length>checked||!findings.every((a,i)=>Array.isArray(a)&&a.length===2&&
      Number.isInteger(a[0])&&a[0]>0&&a[0]<=total&&(!i||a[0]>findings[i-1][0])&&Object.hasOwn(fragmentCodes,a[1])))
    throw Error('Invalid XHTML anchor readback.');
  return {total,checked,findings};
}
function fragmentReport({capture}){
  const {total,checked,findings}=parseFragmentCapture(capture);
  return ['XHTML links: '+total+'; same-file ID jumps checked: '+checked+'; flagged: '+findings.length+'.',
    ...(!checked?['No supported same-file ID jumps found.']:[]),
    ...findings.slice(0,80).map(([n,code])=>'Link '+n+': '+fragmentCodes[code]+'.'),
    ...(findings.length>80?['First 80 shown; download all finding positions.']:[]),
    'Checks only bare #ID links in this chapter. Other files, paths, and rendering are not verified.'].join('\n');
}
const xmlCharLimit=512*1024;
const brokenXmlSample='<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml"><body>\n<p>Map \u000bproof \u000cnotes</p>\n</body></html>\n';
const repairedXmlSample=brokenXmlSample.replace(/[\u000b\u000c]/g,'');
function scanXmlCharacters(source){
  let line=1,column=1,afterCR=false,total=0;
  const findings=[];
  for(const char of source){
    const cp=char.codePointAt(0);
    if(cp===13){line++;column=1;afterCR=true;continue;}
    if(cp===10){if(!afterCR)line++;column=1;afterCR=false;continue;}
    afterCR=false;
    if(cp<32&&cp!==9||cp>=0xd800&&cp<=0xdfff||cp===0xfffe||cp===0xffff){
      total++;
      if(findings.length<80)findings.push([line,column,cp]);
    }
    column++;
  }
  return {total,findings,fictional:source===brokenXmlSample||source===repairedXmlSample};
}
const xmlCharExample=JSON.stringify(scanXmlCharacters(brokenXmlSample));
async function readXmlCharacters(file){
  if(!file.size||file.size>xmlCharLimit)throw Error('Choose one nonempty extracted UTF-8 XML member (up to 512 KiB).');
  const data=await file.arrayBuffer();
  let source;
  try{source=new TextDecoder('utf-8',{fatal:true}).decode(data);}catch{throw Error('Not valid UTF-8; no character positions produced.');}
  const encoding=/^<\?xml\s+[^?]*\bencoding\s*=\s*(['"])([^'"]+)\1/i.exec(source)?.[2];
  if(encoding&&!/^utf-8$/i.test(encoding)||/^PK\x03\x04/.test(source)||/^(?:<\x00|\x00<)/.test(source))
    throw Error('Open an extracted UTF-8 XML member, not an archive or another encoding.');
  return JSON.stringify(scanXmlCharacters(source));
}
function xmlCharacterReport({capture}){
  let x;try{x=JSON.parse(capture);}catch{throw Error('Open a local XML member or run the fictional example.');}
  if(!x||!Number.isInteger(x.total)||x.total<0||x.total>xmlCharLimit||!Array.isArray(x.findings)||x.findings.length!==Math.min(x.total,80)||!x.findings.every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isInteger)&&a[0]>0&&a[1]>0&&(a[2]>=0&&a[2]<32&&![9,10,13].includes(a[2])||a[2]===0xfffe||a[2]===0xffff)))
    throw Error('Invalid local character readback.');
  return ['Forbidden literal XML 1.0 characters: '+x.total+'.',...x.findings.map(([l,c,cp])=>'Line '+l+', column '+c+': U+'+cp.toString(16).toUpperCase().padStart(4,'0')+'.'),...(x.total>80?['First 80 positions shown.']:[]),
    'Columns count Unicode code points (tabs count as one). This does not parse XML, check character references or validate the book.'].join('\n');
}
const ocfNs='urn:oasis:names:tc:opendocument:xmlns:container';
const encNs='http://www.w3.org/2001/04/xmlenc#';
const idpfFont='http://www.idpf.org/2008/embedding',adobeFont='http://ns.adobe.com/pdf/enc#RC';
const xmlRow=(algorithm,uri)=>'  <e:EncryptedData><e:EncryptionMethod Algorithm="'+algorithm+'"/><e:CipherData><e:CipherReference URI="'+uri+'"/></e:CipherData></e:EncryptedData>';
const xmlFixture=rows=>'<encryption xmlns="'+ocfNs+'" xmlns:e="'+encNs+'">\n'+rows.join('\n')+'\n</encryption>\n';
const obfuscationOnly=xmlFixture([xmlRow(idpfFont,'Fictional/typeface.otf'),xmlRow(adobeFont,'Fictional/legacy.ttf')]);
const obfuscationMixed=xmlFixture([xmlRow(idpfFont,'Fictional/typeface.otf'),xmlRow('https://example.invalid/unknown','Fictional/chapter.xhtml')]);
const classificationCodes={
  idpf_font_declaration:'IDPF font-shaped declaration',
  adobe_font_declaration:'Adobe font-shaped declaration',
  other_algorithm:'other or unknown algorithm (review separately)',
  malformed_declaration:'missing or ambiguous algorithm or reference',
  unsupported_resource_path:'unsupported literal package path',
  duplicate_reference:'duplicate reference to the same path',
  missing_zip_member:'declared path absent from this EPUB ZIP directory',
  non_font_shaped_path:'font algorithm points to a path without a recognized font suffix'
};
const obfuscationDemo=JSON.stringify({rows:['idpf_font_declaration','other_algorithm'],source:'zip',fictional:true});
function pathIsLiteral(path){
 return Boolean(path&&path.length<=2048&&!/[\\:%?#\s\u0000-\u001f\u007f]/.test(path)&&path.split('/').every(p=>p&&p!=='.'&&p!=='..'));
}
function projectEncryption(xml,hasMember){
 const raw=String(xml).replace(/^\uFEFF/,'');
 if(raw.length>524288||/<!DOCTYPE|<!ENTITY|\u0000/i.test(raw))throw Error('Use bounded UTF-8 XML without DTDs or custom entities.');
 const encoding=raw.match(/^<\?xml\s[^?]*\bencoding\s*=\s*(['"])([^'"]+)\1/i)?.[2];
 if(encoding&&encoding.toLowerCase()!=='utf-8')throw Error('Use UTF-8 encryption.xml.');
 const doc=new DOMParser().parseFromString(raw,'application/xml'),root=doc.documentElement;
 if(root?.localName!=='encryption'||root.namespaceURI!==ocfNs||doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length)
  throw Error('Expected a well-formed OCF encryption.xml with its original namespace.');
 const direct=(x,name)=>Array.from(x.children).filter(n=>n.localName===name&&n.namespaceURI===encNs);
 const records=direct(root,'EncryptedData');
 if(!records.length||records.length>1000||records.length!==root.children.length)
  throw Error('Expected 1–1,000 direct XML Encryption EncryptedData entries and no other top-level element types.');
 const allPaths=records.map(entry=>{
  const data=direct(entry,'CipherData');
  const refs=data.length===1?direct(data[0],'CipherReference'):[];
  return refs.length===1&&data[0].children.length===1?refs[0].getAttribute('URI'):null;
 });
 const counts=new Map();
 for(const path of allPaths)counts.set(path,(counts.get(path)||0)+1);
 const rows=records.map((entry,i)=>{
  const methods=direct(entry,'EncryptionMethod'), algorithm=methods.length===1?methods[0].getAttribute('Algorithm'):null;
  const path=allPaths[i];
  if(!algorithm||!path)return 'malformed_declaration';
  if(!pathIsLiteral(path))return 'unsupported_resource_path';
  if(counts.get(path)>1)return 'duplicate_reference';
  if(algorithm!==idpfFont&&algorithm!==adobeFont)return 'other_algorithm';
  if(!/\.(?:otf|ttf|woff2?)$/i.test(path))return 'non_font_shaped_path';
  if(hasMember&&!hasMember(path))return 'missing_zip_member';
  return algorithm===idpfFont?'idpf_font_declaration':'adobe_font_declaration';
 });
 const normalized=s=>s.replace(/\r\n?/g,'\n').trim().replace(/>\s+</g,'><');
 return {rows,source:hasMember?'zip':'xml',fictional:[obfuscationOnly,obfuscationMixed].some(x=>normalized(raw)===normalized(x))};
}
function encryptionRows(capture){
 let readback;
 try{readback=JSON.parse(capture);}catch{}
 if(!readback||!['zip','xml'].includes(readback.source)||!Array.isArray(readback.rows)||!readback.rows.length||readback.rows.length>1000||
   !readback.rows.every(row=>Object.hasOwn(classificationCodes,row)))
  throw Error('Open a local EPUB or its extracted encryption.xml, or run the fictional example.');
 return readback;
}
const asciiLowerPath=s=>s.replace(/[A-Z]/g,c=>c.toLowerCase());
const manifestMemberIssues={
  case_mismatch:'no exact ZIP name; check directory and filename case (ASCII case variant found)',
  absent_href:'missing or empty href',
  missing_member:'relative path not listed in the ZIP directory',
  unchecked_href:'URL or path outside this lookup',
  unchecked_base:'xml:base present; base override not evaluated'
};
const manifestMemberFixture='<package xmlns="'+opfNS+'" version="3.0"><manifest>\n'+
  '<item id="page" href="Text/page.xhtml" media-type="application/xhtml+xml"/>\n'+
  '<item id="art" href="../Images/figure%20one.png" media-type="image/png"/>\n'+
  '<item id="font" href="Fonts/missing.woff2" media-type="font/woff2"/>\n'+
  '<item id="audio" href="https://example.com/audio.mp3" media-type="audio/mpeg"/>\n'+
  '</manifest><spine><itemref idref="page"/></spine></package>\n';
function manifestMemberCode(path,href,base,hasMember,foldedNames){
  if(href===null||href==='')return 'absent_href';
  if(base)return 'unchecked_base';
  const resolved=relativeOpfMember(path,href);
  if(resolved===null)return 'unchecked_href';
  if(hasMember(resolved))return '';
  return foldedNames?.has(asciiLowerPath(resolved))?'case_mismatch':'missing_member';
}
const orchardOpf="<package xmlns=\"http://www.idpf.org/2007/opf\" version=\"3.0\" unique-identifier=\"book-id\">\n<metadata xmlns:dc=\"http://purl.org/dc/elements/1.1/\">\n<dc:identifier id=\"book-id\">urn:uuid:879b3840-03a3-4ead-bc6e-a32028bc1434</dc:identifier>\n<dc:title>The Orchard</dc:title><dc:language>en</dc:language>\n<meta property=\"dcterms:modified\">2026-12-14T10:00:00Z</meta>\n</metadata>\n<manifest>\n<item id=\"toc\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/>\n<item id=\"chapter\" href=\"chapter.xhtml\" media-type=\"application/xhtml+xml\"/>\n</manifest>\n<spine><itemref idref=\"chapter\"/></spine></package>";
const manifestMemberSample=JSON.stringify({codes:['','','missing_member','unchecked_href'],example:true});
function manifestMemberCapture(capture){
  let val;
  try{val=JSON.parse(capture);}catch{}
  if(!Array.isArray(val?.codes)||!val.codes.length||val.codes.length>5000||
     !val.codes.every(code=>code===''||Object.hasOwn(manifestMemberIssues,code)))
    throw Error('Open one local EPUB 3 export or run the fictional example.');
  return val;
}
const smilNs='http://www.w3.org/ns/SMIL',xmlNs='http://www.w3.org/XML/1998/namespace';
const smilExampleRows=[['../Audio/demo.mp3','0s','2s'],['../Audio/demo.mp3','2.2s','4s'],
 ['../Audio/demo.mp3','3.75s','6s'],['../Audio/other.mp3','0s','1s'],['../Audio/other.mp3','1s','2s']];
const smilControlRows=smilExampleRows.map((r,i)=>i===1?[r[0],'2s',r[2]]:i===2?[r[0],'4s',r[2]]:r);
const smilUnverifiedRows=smilControlRows.map((r,i)=>i===0?[r[0],r[1],null]:r);
const smilFixture=rows=>'<smil xmlns="'+smilNs+'" version="3.0"><body><seq>\n'+
 rows.map(([src,start,end],i)=>'  <par><text src="../Text/demo.xhtml#p'+(i+1)+'"/><audio src="'+src+'" clipBegin="'+start+'"'+(end===null?'':' clipEnd="'+end+'"')+'/></par>').join('\n')+
 '\n</seq></body></smil>\n';
const smilExamples=[smilFixture(smilExampleRows),smilFixture(smilControlRows),smilFixture(smilUnverifiedRows)];
const toneRows=[[[0,1],[1,2],[2,4]],[[0,1],[1.5,2.5],[2,4]]].map(rows=>
 rows.map(([a,b])=>['../Audio/tones.mp3',a+'s',b+'s']));
const toneOverlays=toneRows.map((rows,i)=>smilFixture(rows)
 .replaceAll('demo.xhtml','part'+(i+1)+'.xhtml')
 .replace('<seq>','<seq xmlns:epub="http://www.idpf.org/2007/ops" epub:textref="../Text/part'+(i+1)+'.xhtml">'));
const switchRows=[['../Audio/a.mp3','0s','2.5s'],['../Audio/a.mp3','2.5s','5s'],['../Audio/b.mp3','0s','4s']];
const switchOverlay=smilFixture(switchRows).replace('<seq>','<seq xmlns:epub="http://www.idpf.org/2007/ops" epub:textref="../Text/demo.xhtml">');
const seekRows=[[true,true],[false,false],[false,true]].map(flags=>
 flags.map((explicit,i)=>['../Audio/'+(i?'b':'a')+'.mp3','0s',explicit?'10s':null]));
const medRows=['1.5s','1s'].map(end=>toneRows[1].map((row,i)=>i===1?[row[0],row[1],end]:row));
smilExamples.push(...medRows.map(rows=>toneOverlays[1].replace('clipEnd="2.5s"','clipEnd="'+rows[1][2]+'"')),
 toneOverlays[1].replace('clipBegin="1.5s" clipEnd="2.5s"','clipBegin="1s" clipEnd="2s"'));
smilExamples.push(...toneOverlays,switchOverlay,...seekRows.map(rows=>smilFixture(rows)
 .replace('<seq>','<seq xmlns:epub="http://www.idpf.org/2007/ops" epub:textref="../Text/demo.xhtml">')));
const smilTimingBoundary='Continuity cues only, not EPUB conformance or playback findings. No audio, URL resolution, or different sibling sequences were checked.';
function smilNanos(raw){
 if(typeof raw!=='string'||raw.length>40)return null;
 const scale=1000000000n,frac=(s='')=>BigInt(s.padEnd(9,'0'));
 const clock=/^(?:(\d{1,7}):)?([0-5]\d):([0-5]\d)(?:\.(\d{1,9}))?$/.exec(raw);
 if(clock)return (BigInt(clock[1]||0)*3600n+BigInt(clock[2])*60n+BigInt(clock[3]))*scale+frac(clock[4]);
 const offset=/^(\d{1,10})(?:\.(\d{1,9}))?(ms|min|h|s)?$/.exec(raw);
 if(!offset)return null;
 const unit={h:3600n*scale,min:60n*scale,s:scale,ms:1000000n}[offset[3]||'s'];
 const part=frac(offset[2])*unit;
 return part%scale?null:BigInt(offset[1])*unit+part/scale;
}
function smilProjection(rows,fictional=false){
 let prior=null,checked=0,clips=0;
 const findings=[],pending=[],omittedEnds=[];
 for(const [i,row] of rows.entries()){
   const pos=i+1;
   if(!row){prior=null;continue;}
   const [src,start,stop,sameScope]=row,begin=smilNanos(start),end=smilNanos(stop);
   const invalid=begin!==null&&end!==null&&end<=begin;
   const clip={src,begin,end,invalid};clips++;
   // Attribute absence is distinct from an empty or unsupported clock.
   if(stop===null)omittedEnds.push(pos);
   if(invalid)findings.push([0,pos,'nonpositive_interval',String(end-begin)]);
   if(sameScope&&src&&src===prior?.src){
     if(invalid||prior.invalid||begin===null||prior.end===null)pending.push(pos);
     else {
       checked++;
       const delta=begin-prior.end;
       if(delta!==0n)findings.push([pos-1,pos,delta>0n?'gap':'overlap',delta.toString()]);
     }
   }
   prior=clip;
 }
 return {positions:rows.length,clips,checked,omittedEnds,unresolved:pending.length,findings,fictional,...(pending.length?{pending}:{})};
}
function smilDemo(rows){return JSON.stringify(smilProjection(rows.map((row,i)=>[...row,i>0]),true));}
async function readSmilContinuity(file){
 if(!file.size||file.size>131072)throw Error('Choose one extracted UTF-8 SMIL file up to 128 KiB.');
 const raw=await file.arrayBuffer(),root=epubMetadataRoot(raw,'SMIL');
 if(root.localName!=='smil'||root.namespaceURI!==smilNs||root.getAttribute('version')!=='3.0')
  throw Error('Open a Media Overlay SMIL 3.0 document in the SMIL namespace, not the EPUB archive.');
 if([root,...root.getElementsByTagName('*')].some(node=>node.hasAttributeNS(xmlNs,'base')))
  throw Error('XML Base overrides are outside this literal-source comparison.');
 const body=elementChildren(root,'body',smilNs);
 if(body.length!==1)throw Error('Expected one top-level SMIL body.');
 const pars=Array.from(body[0].getElementsByTagNameNS(smilNs,'par'));
 if(pars.length>1600)throw Error('Use a document with at most 1,600 SMIL par positions.');
 const projected=pars.map((par,i)=>{
   const audio=elementChildren(par,'audio',smilNs);
   if(audio.length>1)throw Error('Par '+(i+1)+': more than one direct SMIL audio child is outside this check.');
   if(!audio.length)return null;
   const src=audio[0].getAttribute('src')||'';
   const literal=src.length<=2048&&/^[^/]/.test(src)&&!/[\\:#?\u0000-\u0020\u007f]/.test(src)?src:'';
   const previous=i>0&&par.previousElementSibling===pars[i-1]&&par.parentElement===pars[i-1].parentElement;
   return [literal,audio[0].getAttribute('clipBegin'),audio[0].getAttribute('clipEnd'),previous];
 });
 const source=new TextDecoder('utf-8',{fatal:true}).decode(raw).replace(/\r\n/g,'\n');
 return JSON.stringify(smilProjection(projected,smilExamples.includes(source)));
}
function smilMemberChoices(items,root,archive){
 const seen=new Set(),choices=[];let skipped=0;
 for(const [i,item] of items.entries()){
   if(item.getAttribute('media-type')!=='application/smil+xml')continue;
   const base=[root,item.parentElement,item].some(el=>el?.hasAttributeNS(xmlNs,'base'));
   const path=base?null:relativeOpfMember(archive.path,item.getAttribute('href'));
   if(path===null||!archive.hasMember(path)||seen.has(path)){skipped++;continue;}
   if(choices.length>=500)throw Error('More than 500 distinct SMIL members. Open an extracted member instead.');
   seen.add(path);choices.push({position:i+1,path});
 }
 return {choices,skipped};
}
function smilAudioEntries(items,root,archive){
 const entries=[],seen=new Set();
 for(const [i,item] of items.entries()){
   if(!/^audio\/[a-z0-9.+-]+$/i.test(item.getAttribute('media-type')||''))continue;
   if([root,item.parentElement,item].some(el=>el?.hasAttributeNS(xmlNs,'base')))continue;
   const path=relativeOpfMember(archive.path,item.getAttribute('href'));
   if(!path||seen.has(path))continue;
   const info=archive.memberInfo?.(path);
   if(!info)continue;
   seen.add(path);
   entries.push({position:i+1,path,...info});
 }
 return entries;
}
async function selectSmilMembers(file,canceled){
 const {items,root,archive}=await readOpfParts(file,canceled,true);
 if(!archive)throw Error('Choose an EPUB 3 archive or an extracted SMIL file.');
 const {choices,skipped}=smilMemberChoices(items,root,archive);
 if(!choices.length)throw Error('No supported SMIL member is declared and present in this EPUB. Open the extracted SMIL if available.');
 return {choices,skipped,audio:smilAudioEntries(items,root,archive),async read(index){
   const choice=choices[index];
   if(!Number.isSafeInteger(index)||!choice)throw Error('Choose a declared SMIL member.');
   return readSmilContinuity(new Blob([await archive.readMember(choice.path,131072)]));
 }};
}
const smilDemoGap=smilDemo(smilExampleRows),smilDemoControl=smilDemo(smilControlRows),smilDemoUnverified=smilDemo(smilUnverifiedRows);
function smilCapture(raw){
 let c;try{c=JSON.parse(raw);}catch{}
 if(!c||![c.positions,c.clips,c.checked,c.unresolved].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1600)||c.clips>c.positions||
    !Array.isArray(c.omittedEnds)||c.omittedEnds.length>c.clips||
    !c.omittedEnds.every((n,i,a)=>Number.isSafeInteger(n)&&n>=1&&n<=c.positions&&(!i||n>a[i-1]))||
    c.checked+c.unresolved>Math.max(0,c.clips-1)||!Array.isArray(c.findings)||c.findings.length>c.positions*2||
    (c.unresolved||Object.hasOwn(c,'pending'))&&(!Array.isArray(c.pending)||c.pending.length!==c.unresolved||
      !c.pending.every((n,i,a)=>Number.isSafeInteger(n)&&n>=2&&n<=c.positions&&(i===0||n>a[i-1])))||
    !c.findings.every(row=>Array.isArray(row)&&row.length===4&&Number.isSafeInteger(row[1])&&row[1]>0&&row[1]<=c.positions&&
     (/^-?\d{1,24}$/.test(row[3])&&(row[2]==='nonpositive_interval'?row[0]===0&&typeof row[3]==='string'&&/^(?:0|-[1-9]\d{0,23})$/.test(row[3]):
       ['gap','overlap'].includes(row[2])&&row[1]>1&&row[0]===row[1]-1&&(row[2]==='gap'?BigInt(row[3])>0n:BigInt(row[3])<0n)))))
   throw Error('Open a local Media Overlay SMIL document or load a fictional example.');
 return c;
}
function smilTimingReport({capture}){
 const x=smilCapture(capture);
 if(!x.clips)return [
   'SMIL par positions: '+x.positions+'; audio clips: 0.',
   x.positions?'No direct SMIL audio child was found in any par. Check whether narration was intended.':'No SMIL par elements in the body. Check whether this section was meant to have an overlay.',
   'No audio boundaries to compare. This is not a playback pass or a validation verdict.'
 ].join('\n');
 const seconds=delta=>{const a=delta<0n?-delta:delta;return String(a/1000000000n)+(a%1000000000n?'.'+String(a%1000000000n).padStart(9,'0').replace(/0+$/,''):'');};
 return ['SMIL par positions: '+x.positions+'; audio clips: '+x.clips+'.',
  'Adjacent same-source pairs compared: '+x.checked+'; omitted or unsupported boundaries: '+x.unresolved+'; findings: '+x.findings.length+'.',
  'Omitted clipEnd attributes: '+x.omittedEnds.length+'.'+(x.omittedEnds.length?
   ' Par positions: '+x.omittedEnds.slice(0,60).join(', ')+(x.omittedEnds.length>60?' (first 60; download all positions)':'')+
   '. An omitted end can use the recording duration. Check seeking separately; this is not a confirmed gap.':''),
  ...x.findings.slice(0,60).map(([left,right,kind,ns])=>kind==='nonpositive_interval'?'Par '+right+
   (ns==='0'?': clipEnd equals clipBegin (zero duration; compare EPUBCheck MED-009).':
    ': clipEnd is '+seconds(BigInt(ns))+' s before clipBegin (compare EPUBCheck MED-008).'):
   'Par '+left+' → '+right+': '+seconds(BigInt(ns))+' s '+kind+'.'),
  ...(x.findings.length>60?['Preview shows 60 findings; download all positions.']:[]),
  ...(x.pending??[]).slice(0,60).map(right=>'Par '+(right-1)+' → '+right+': boundary not verified; check missing, unsupported or invalid timing.'),
  ...(x.unresolved>60?['Preview shows 60 unverified boundaries; download all positions.']:[]),smilTimingBoundary].join('\n');
}
globalThis.KitPack=[
  {id:'epub-smil-audio-clip-continuity-review',title:'EPUB SMIL audio clip continuity review',zh:'EPUB SMIL 音频剪辑衔接核对',
   desc:'Choose one declared Media Overlay SMIL from a local EPUB 3 archive, or open an extracted SMIL. Check gaps and overlaps between adjacent sibling par elements without opening the audio.',
   zhDesc:'从本地 EPUB 3 中选择一份已声明的 SMIL，或直接打开提取的 SMIL。核对相邻剪辑的间隙或重叠，不打开音频。',
   evidence:['https://github.com/w3c/epubcheck/issues/494',spec+'#sec-smil-audio-elem',spec+'#clock-examples'],
   fields:[f('capture','Local Media Overlay SMIL readback',smilDemoGap,'area')],quickDemos:{smilContinuousControl:{capture:smilDemoControl},smilUnverified:{capture:smilDemoUnverified}},
   switchOverlay,toneOverlays,fixture:smilExamples[0],repairedFixture:smilExamples[1],unverifiedFixture:smilExamples[2],readLocal:readSmilContinuity,selectSmilMembers,smilMemberChoices,smilProjection,smilNanos,
   offlineInvalidFile:'epub-smil-continuity-file',
   isFictionalRun({capture}){return [smilDemoGap,smilDemoControl,smilDemoUnverified,...toneRows.map(smilDemo),...medRows.map(smilDemo),smilDemo(switchRows),...seekRows.map(smilDemo)].includes(capture);},
   run:smilTimingReport,
   reviewCsv({capture}){
     const x=smilCapture(capture),rows=x.findings.map(([a,b,k])=>[a,b,k]);
     if(!x.clips)rows.push(['','',x.positions?'no_direct_audio':'no_par']);
     for(const pos of x.omittedEnds)rows.push(['',pos,'clip_end_omitted']);
     for(const right of x.pending??[])rows.push([right-1,right,'unverified_boundary']);
     rows.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
     return ['prior_par,current_par,issue',...rows.map(([a,b,k])=>[a||'',b,k].join(','))].join('\r\n')+'\r\n';
   },
   expected:smilTimingReport({capture:smilDemoGap})},
  {id:'epub-opf-manifest-zip-member-review',title:'EPUB manifest href to ZIP member check',zh:'EPUB 清单 href 与 ZIP 成员核对',
   desc:'Open an EPUB 3 export locally to identify manifest items whose relative href does not match a ZIP directory entry. Distinguishes an absent member from remote or unsupported URLs. Never opens resource contents.',
   zhDesc:'本地打开 EPUB 3 导出件，按清单位置核对相对 href 是否与 ZIP 成员名称精确匹配；区分实际缺失和未检查的远程引用。不读取资源内容。',
   evidence:[spec+'#sec-manifest-elem','https://github.com/macmillanpublishers/bookmaker/issues/187','https://github.com/milmazz/bupe/issues/105','https://github.com/veripublica/epub-test-books/issues/499'],
   fields:[f('capture','Local EPUB manifest member readback',manifestMemberSample,'area')],
   manifestMemberFixture,manifestMemberCode,
   async readLocal(file,canceled){
     const {items,archive,data,root}=await readOpfParts(file,canceled,true);
     if(!archive||!items.length)throw Error('Choose an EPUB 3 ZIP with manifest items; a standalone OPF cannot prove member presence.');
     if(canceled())throw Error('Local read canceled.');
     const xmlNS='http://www.w3.org/XML/1998/namespace';
     const foldedNames=new Set(Array.from(archive.memberNames?.()??[],asciiLowerPath));
     const codes=items.map(item=>manifestMemberCode(archive.path,item.getAttribute('href'),
       [item,item.parentElement,root].some(e=>e.hasAttributeNS(xmlNS,'base')),archive.hasMember,foldedNames));
     const bundled=data.byteLength===manifestMemberFixture.length&&new TextDecoder().decode(data)===manifestMemberFixture;
     const orchard=data.byteLength===orchardOpf.length&&new TextDecoder().decode(data)===orchardOpf&&
       [',case_mismatch',','].includes(codes.join(','));
     return JSON.stringify({codes,example:orchard||bundled&&(codes.join(',')===',,missing_member,unchecked_href'||codes.join(',')===',,,unchecked_href'||codes.join(',')===',case_mismatch,,unchecked_href')});
   },
   isFictionalRun({capture}){try{return manifestMemberCapture(capture).example===true;}catch{return false;}},
   run({capture}){
     const {codes}=manifestMemberCapture(capture),findings=codes.flatMap((code,i)=>code?[[i+1,code]]:[]);
     const count=code=>codes.filter(c=>c===code).length;
     return ['Manifest items: '+codes.length+'; ZIP name matches: '+count('')+'; missing ZIP members: '+(count('missing_member')+count('case_mismatch'))+
       (count('case_mismatch')?' (including '+count('case_mismatch')+' with ASCII case variants)':'')+
       '; missing hrefs: '+count('absent_href')+'; unchecked: '+(count('unchecked_base')+count('unchecked_href'))+'.',
       ...findings.slice(0,60).map(([i,code])=>'Item '+i+': '+manifestMemberIssues[code]+'.'),
       ...(findings.length>60?['Showing the first 60 findings; download the CSV for the full list.']:[]),
       'Exact directory names only. Does not open resources, check chapter links, or replace EPUBCheck.'].join('\n');
   },
   reviewCsv({capture}){
     return ['manifest_item_position,issue_code',...manifestMemberCapture(capture).codes.flatMap((code,i)=>code?[(i+1)+','+code]:[])].join('\r\n')+'\r\n';
   },
   expected:'Manifest items: 4; ZIP name matches: 2; missing ZIP members: 1; missing hrefs: 0; unchecked: 1.\nItem 3: relative path not listed in the ZIP directory.\nItem 4: URL or path outside this lookup.\nExact directory names only. Does not open resources, check chapter links, or replace EPUBCheck.'},
  {id:'epub-font-obfuscation-declaration-review',title:'EPUB font obfuscation declaration check',zh:'EPUB 字体混淆声明核对',
   desc:'Read META-INF/encryption.xml locally. Separate known font-obfuscation declarations on font-shaped paths from other entries that need review. No content decoding or DRM check.',
   zhDesc:'本地读取 META-INF/encryption.xml，区分已知字体混淆声明和待复核记录；不读取载荷或判断 DRM。',
   evidence:[spec+'#encryption-obfuscation','https://github.com/Spoken-Margins/spoken-margins-native/issues/1032','https://github.com/LibraVault/reader/issues/484'],
   fields:[f('capture','Local declaration readback',obfuscationDemo,'area')],
   encryptionFixtures:{fonts:obfuscationOnly,mixed:obfuscationMixed},
   projectEncryption,
   isFictionalRun({capture}){try{return encryptionRows(capture).fictional===true;}catch{return false;}},
   async readLocal(file,canceled){
    const archive=/\.epub$/i.test(file.name);
    if(!archive&&(!file.size||file.size>524288))throw Error('Choose a nonempty UTF-8 encryption.xml of at most 512 KiB.');
    const {data,hasMember}=archive?await globalThis.KitEpubEncryptionZip(file,canceled):{data:await file.arrayBuffer()};
    if(canceled())throw Error('Local read canceled.');
    let xml;
    try{xml=new TextDecoder('utf-8',{fatal:true}).decode(data);}catch{throw Error('Use UTF-8 encryption.xml.');}
    return JSON.stringify(projectEncryption(xml,hasMember));
   },
   run({capture}){
    const {rows,source}=encryptionRows(capture);
    const known=rows.filter(row=>row==='idpf_font_declaration'||row==='adobe_font_declaration').length;
    return ['Entries: '+rows.length+'; recognized font-shaped declarations: '+known+'; needs review: '+(rows.length-known)+'.',
     source==='zip'?'Known font-shaped paths were checked against exact ZIP directory names.':'XML only: ZIP member presence is unverified.',
     ...rows.slice(0,60).map((row,i)=>(i+1)+': '+classificationCodes[row]+'.'),
     ...(rows.length>60?['Showing 60 entries. Download the CSV for all positions.']:[]),
     'No member contents or OPF media types were checked. This is not proof that a book is DRM-free, readable or valid.'].join('\n');
   },
   reviewCsv({capture}){return ['entry_position,classification',...encryptionRows(capture).rows.map((code,i)=>(i+1)+','+code)].join('\r\n')+'\r\n';},
   expected:'Entries: 2; recognized font-shaped declarations: 1; needs review: 1.\nKnown font-shaped paths were checked against exact ZIP directory names.\n1: IDPF font-shaped declaration.\n2: other or unknown algorithm (review separately).\nNo member contents or OPF media types were checked. This is not proof that a book is DRM-free, readable or valid.'},
  {id:'epub-xml-forbidden-character-locator',title:'EPUBCheck RSC-016: locate forbidden XML characters',zh:'EPUB RSC-016：XML 非法字符定位',
   desc:'Open one extracted UTF-8 OPF, NCX or XHTML to locate literal XML 1.0 forbidden characters before repairing or re-exporting the book. Only positions and Unicode codes are shown.',
   zhDesc:'本地打开一份提取出的 UTF-8 OPF、NCX 或 XHTML，定位 XML 1.0 禁止的字面字符；仅输出行列和 Unicode 编号，不上传书稿。',
   evidence:['https://www.w3.org/TR/xml/#NT-Char','https://github.com/voidberg/quarto/issues/5','https://github.com/omnibus-library/omnibus/issues/1340'],
   fields:[f('capture','Local XML character readback',xmlCharExample,'area')],fixture:brokenXmlSample,repairedFixture:repairedXmlSample,
   offlineInvalidFile:'xml-char-file',readLocal:readXmlCharacters,run:xmlCharacterReport,
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   expected:xmlCharacterReport({capture:xmlCharExample})},
  {id:'mdzip-combine-heading-id-review',title:'MDZip +combine heading ID collision check',zh:'MDZip 合并标题 ID 冲突核对',
   desc:'Compare exact entry IDs, child IDs with their already assigned prefixes, and optional wrapper IDs before handing off combined Pandoc output. The browser reports duplicate target positions without exposing IDs.',
   zhDesc:'对比 MDZip 合并前已解析的入口 ID、已知前缀的子文档 ID 和可选容器 ID；只报冲突位置，不解析 Markdown 或上传书稿。',
   evidence:['https://github.com/mdzip-project/mdzip-pandoc/blob/v0.9.0/mdz.lua#L386-L429','https://github.com/jgm/pandoc/discussions/12084#discussioncomment-20171100'],
   fields:[f('inventory','Local TSV ID inventory (no header)',mdzipInventory,'area')],fixture:mdzipInventory,repairedFixture:mdzipControl,
   isFictionalRun({inventory}){return typeof inventory==='string'&&[mdzipInventory.trim(),mdzipControl.trim()].includes(inventory.replace(/\r\n?/g,'\n').trim());},
   run:mdzipReport,
   reviewCsv({inventory}){return 'group,input_line,issue_code\r\n'+mdzipTargets(inventory).groups.flatMap((g,i)=>g.map(pos=>[i+1,pos,'duplicate_target'].join(',')+'\r\n')).join('');},
   expected:'Inventory rows: 3; duplicate target groups: 1.\nGroup 1: lines 1, 2.\nOnly submitted IDs are compared; no Markdown, path, fragment link or EPUB rendering was checked.'},
  {id:'epub-toc-fragment-target-review',title:'EPUB TOC broken fragment target check',zh:'EPUB 目录失效章节锚点核对',
   desc:'Open an EPUB 3 export locally to check whether its table of contents links reach actual XHTML IDs. Distinguish missing files, stale anchors, duplicates and unsupported destinations.',
   zhDesc:'本地打开 EPUB 3，核对目录链接能否找到目标 XHTML 的 ID，区分文件缺失、锚点失效、重复 ID 和未检查的目标。',
   evidence:[spec+'#sec-nav-def-model','https://github.com/veripublica/epub-test-books/issues/99','https://github.com/praetorianer777/GoTome/issues/262'],
   fields:[f('capture','Local EPUB TOC target readback',anchorDemo,'area')],fixture:anchorOpf,fixtureNav:anchorNav,topNav,anchorChapter,anchorVariants,
   readLocal:readTocAnchors,offlineInvalidFile:'epub-toc-fragment-file',
   isFictionalRun({capture}){return anchorCapture(capture).fictional===true;},
   run:anchorReport,reviewCsv({capture}){return 'toc_link,issue_code\r\n'+anchorCapture(capture).findings.map(row=>row.join(',')+'\r\n').join('');},
   expected:'TOC links: 2; exact fragment checks: 1; document-level only: 1; findings: 1.\nConfirmed target problems: 1; not verified: 0.\nTOC link 2: target file exists but contains no exact matching ID.\n'+anchorBoundary},
  {id:'epub-toc-spine-coverage-review',title:'EPUB table of contents chapter coverage check',zh:'EPUB 目录与正文章节覆盖核对',
   desc:'Check whether the EPUB 3 TOC links to each identifiable primary XHTML spine document. Spot chapters still in the book but not linked in the TOC; intentional omissions are not validity errors.',
   zhDesc:'本地核对 EPUB 3 目录有无指向各个可唯一识别的正文 XHTML 文件。标记仍在书内却没被目录链接的章节；有意省略不等于格式错误。',
   evidence:[spec+'#sec-nav-toc','https://github.com/agkomyint/pentoolgg/issues/266','https://github.com/veripublica/epub-test-books/issues/121'],
   fields:[f('capture','Local EPUB table-of-contents coverage readback',tocCoverageDemo,'area'),f('expected','Optional expected TOC destinations','','area')],
   fixture:studioNavOpf(true),fixtureNav:tocFixture(false),repairedFixtureNav:tocFixture(true),tocPromised,tocTicket,
   readLocal:readTocCoverage,offlineInvalidFile:'epub-toc-coverage-file',
   validateTextFile:parseTocTicket,holdFailedFileInputs:true,failedFileLabels:{expected:'expected destination list'},
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   run:tocCoverageReport,reviewCsv(input){
     const {findings,ticket}=tocCoverage(input);
     return ticket?['spine_entry,expected_line,issue_code',...findings.map(([n,c])=>[n,'',c].join(',')),...ticket.findings.map(([n,c])=>['',n,c].join(','))].join('\r\n')+'\r\n':
       'spine_entry,issue_code\r\n'+findings.map(row=>row.join(',')+'\r\n').join('');
   },
   expected:'Primary XHTML spine positions linked: 1; not linked: 1; unresolved primary: 0; non-linear skipped: 0.\nTOC links: 1; not matched to a unique primary XHTML position: 0.\nSpine entry 2: no TOC link targets this document.\n'+tocBoundary},
  {id:'epub-page-list-spine-order-review',title:'EPUB page-list vs spine order check',zh:'EPUB 页码表与书脊顺序核对',
   desc:'Open one EPUB 3 locally. Find where successive page-list links move backward across spine documents, and where no unique spine position can be found. No need to extract the book.',
   zhDesc:'本地打开 EPUB 3，找出静态页码表链接在书脊章节间回跳或无法定位的位置。无需解包，不判为 EPUB 格式错误。',
   evidence:[spec+'#sec-nav-pagelist','https://github.com/koreader/crengine/issues/688','https://github.com/blisspixel/nemalo/issues/22'],
   fields:[f('capture','Local EPUB page-list spine order readback',pageOrderDemo,'area')],
   fixture:pageOrderFixtureOpf,fixtureNav:pageOrderMixed,repairedFixtureNav:pageOrderControl,
   readLocal:readPageOrder,
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   run:pageOrderReport,
   reviewCsv({capture}){
    const {backwards,misses}=pageOrderFinding(capture);
    return 'prior_link,link,prior_spine_entry,spine_entry,issue_code\r\n'+
      backwards.map(row=>[...row,'backward'].join(',')+'\r\n').join('')+
      misses.map(n=>','+n+',,,unmapped\r\n').join('');
   },
   expected:'Spine entries: 4; page-lists: 1.\nPage-list links: 4; mapped: 4; unmapped: 0.\nBackward moves between adjacent mapped links: 1.\nLinks 2 → 3: spine entries 4 → 2.\n'+pageOrderBoundary},
  {id:'epub-nav-landmarks-readback',title:'EPUB landmarks and Start Reading link check',zh:'EPUB 地标导航与正文章节入口核对',
   desc:'Open the extracted EPUB navigation XHTML. Check bodymatter start links and find missing EPUB types, blank destinations, or repeated type-and-link pairs without opening the targets.',
   zhDesc:'本地打开 EPUB 导航 XHTML，盘点正文入口，并定位缺少 EPUB 类型、空目的地或重复类型与链接组合的条目；不打开目标。',
   evidence:[spec+'#sec-nav-landmarks','https://github.com/gutenbergtools/ebookmaker/issues/311','https://github.com/readium/go-toolkit/issues/246'],
   fields:[f('capture','Local EPUB landmarks readback',landmarkExample,'area')],fixture:landmarkBroken,repairedFixture:landmarkControl,
   readLocal:readLandmarks,offlineInvalidFile:'epub-landmarks-file',maxInputChars:450000,
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   run:landmarkReport,
   reviewCsv({capture}){return 'landmarks_section,link,issue_code\r\n'+parseLandmarks(capture).findings.map(([n,i,code])=>[n||'',i||'',code].join(',')+'\r\n').join('');},
   expected:landmarkReport({capture:landmarkExample})},
  {id:'epub-nav-page-list-declaration-review',title:'EPUB navigation page-list declaration check',zh:'EPUB 导航页码表声明核对',
   desc:'Open a local EPUB 3 export or extracted navigation XHTML. Check whether it declares one page-list, its basic list shape, and empty or repeated literal link destinations.',
   zhDesc:'本地打开 EPUB 3 或提取后的导航 XHTML，区分页码表、普通目录和地标列表，并核对空白或原样重复的目标；不验证外部章节。',
   evidence:[spec+'#sec-nav-pagelist',spec+'#sec-nav-def-model','https://github.com/gutenbergtools/ebookmaker/issues/299','https://github.com/BCLibCoop/nnels-a11y-publishing/issues/18'],
   fields:[f('capture','Local EPUB page-list readback',pageListExample,'area')],fixture:pageListMixed,repairedFixture:pageListControl,wrappedFixture:pageListWrapped,
   quickDemos:{readestMixed:{capture:pageListExample},readestReviewed:{capture:pageListReviewed},readestWrapped:{capture:pageListWrappedExample}},
   readLocal:readEpubPageList,offlineInvalidFile:'epub-page-list-file',maxInputChars:450000,
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   run:epubPageListReport,
   reviewCsv({capture}){return 'page_list_link_position,issue_code\r\n'+parseEpubPageList(capture).findings.map(([n,code])=>[n||'',code].join(',')+'\r\n').join('');},
   expected:'XHTML nav elements: 2; declared page-lists: 1.\nNav 2: ordered lists 2; XHTML anchors 4.\nReview: expected one ordered list without nested sublists.\nPage-list link 2: literal href repeats an earlier link destination.\nPage-list link 3: missing or blank href.\nA page-list is optional. Checks only the opened navigation document. Targets, pagination, labels and reading systems were not checked.'},
  {id:'epub-chapter-language-declaration-review',title:'EPUB chapter lang and xml:lang readback',zh:'EPUB 章节语言声明核对',
   desc:'Find a missing or blank XHTML root language declaration and disagreeing lang / xml:lang pairs on the same element. Open one extracted EPUB chapter locally without uploading it.',
   zhDesc:'本地打开一个 EPUB XHTML 章节，找出根元素未声明语言或声明为空，以及同一元素上 lang 和 xml:lang 不一致的位置。',
   evidence:['https://html.spec.whatwg.org/multipage/dom.html#the-lang-and-xml:lang-attributes','https://github.com/BCLibCoop/nnels-a11y-publishing/issues/17','https://github.com/jgm/pandoc/issues/6938'],
   fields:[f('capture','Local XHTML language readback',chapterLangExample,'area'),f('expectations','Expected declaration positions (optional)','')],
   fixture:chapterLangSample,repairedFixture:chapterLangControl,readLocal:readChapterLanguage,offlineInvalidFile:'chapter-lang-file',maxInputChars:900000,
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   run:chapterLanguageReport,
   reviewCsv({capture,expectations}){return 'xhtml_element_position,issue_code\r\n'+checkChapterLanguage(capture,expectations).combined.map(row=>row.join(',')+'\r\n').join('');},
   expected:'XHTML elements: 6; elements with declarations: 3; findings: 2.\nElement 1: root has neither declaration.\nElement 5: lang and xml:lang disagree on the same element.\nDeclarations only. No tag registry, actual text language, package metadata, or reading system tested.'},
  {id:'epub-chapter-image-alt-inventory-review',title:'EPUB chapter image alt inventory',zh:'EPUB 章节图片替代文本盘点',
   desc:'Open one extracted EPUB XHTML chapter and count missing, explicitly empty, whitespace-only and nonempty img alt attributes. Get image positions without uploading the chapter.',
   zhDesc:'本地打开一个提取的 EPUB XHTML 章节，按图片位置区分 alt 缺失、显式为空、纯空白和非空；不上传章节，不判断图片是否为装饰。',
   evidence:[spec+'#sec-xhtml','https://www.w3.org/WAI/tutorials/images/decision-tree/','https://github.com/dita-ot/dita-ot/discussions/4819'],
   fields:[f('capture','Local XHTML image alt readback',imageAltExample,'area')],
   fixture:imageAltSample,repairedFixture:imageAltControl,readLocal:readChapterImageAlts,offlineInvalidFile:'chapter-alt-file',
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   run:imageAltReport,
   reviewCsv({capture}){return 'xhtml_img_position,alt_state\r\n'+parseImageAltCapture(capture).map((code,i)=>(i+1)+','+code+'\r\n').join('');},
   expected:'XHTML images: 4; missing alt: 1; explicit empty: 1; whitespace-only: 1; nonempty: 1.\nImage 1: missing alt attribute.\nImage 2: explicit empty alt.\nImage 3: whitespace-only alt.\nImage 4: nonempty alt.\nAttribute inventory only. Review image intent and wording manually; this does not check rendering or accessibility conformance.'},
  {id:'epub-chapter-local-fragment-review',title:'EPUB chapter broken #anchor check',zh:'EPUB 章节内失效锚点核对',
   desc:'Check bare #ID links in one extracted XHTML chapter after a heading rename. Distinguish missing targets, duplicate IDs and malformed URL encoding without uploading chapter text.',
   zhDesc:'本地核对提取出的单个 EPUB XHTML 章节内 #ID 跳转，区分目标不存在、ID 重复与百分号编码错误，不上传章节。',
   evidence:[spec+'#sec-xhtml','https://github.com/pablobernardo/skelepress/issues/241','https://github.com/darktable-org/dtdocs/issues/577'],
   fields:[f('capture','Local XHTML anchor readback','{"total":5,"checked":4,"findings":[[2,"missing_id"],[4,"duplicate_id"]],"fictional":true}','area')],
   fixture:fragmentSample,repairedFixture:repairedFragmentSample,mdzipChapter,mdzipChapterControl,readLocal:readChapterFragments,offlineInvalidFile:'chapter-fragment-file',
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   run:fragmentReport,
   reviewCsv({capture}){return 'xhtml_link_position,issue_code\r\n'+parseFragmentCapture(capture).findings.map(row=>row.join(',')+'\r\n').join('');},
   expected:'XHTML links: 5; same-file ID jumps checked: 4; flagged: 2.\nLink 2: no exact target ID.\nLink 4: more than one exact target ID.\nChecks only bare #ID links in this chapter. Other files, paths, and rendering are not verified.'},
  {id:'epub-spine-manifest-reference-review',title:'EPUB OPF-049 checker: spine item missing from manifest',zh:'EPUB OPF-049 核对：阅读顺序条目未匹配清单',
   desc:'Open an EPUB 2 or 3 or extracted UTF-8 OPF locally. Locate spine itemrefs with missing or ambiguous manifest IDs before fixing or re-exporting the book. The report does not repeat IDs or filenames, and does not test distributor acceptance.',
   zhDesc:'本地打开 EPUB 2 或 3，或提取的 UTF-8 OPF，找出阅读顺序中缺失或无法唯一匹配清单的引用。结果只显示位置与原因，不回显书稿 ID 或文件名，不保证发行通过。',
   evidence:[spec+'#attrdef-itemref-idref','https://github.com/Health-Sprints/A-Machine/issues/22','https://github.com/veripublica/epubsana/issues/3'],
   fields:[f('capture','Local spine reference readback',spineExample,'area')],fixture:spineSample,legacyFixture:spineLegacySample,readLocal:readSpineReferences,
   isFictionalRun:({capture})=>capture===spineLegacyExample,
   offlineInvalidFile:'opf-spine-file',run:spineReferenceReport,reviewCsv:spineReferenceCsv,
   expected:'Spine items: 4; uniquely matched: 1; flagged: 3.\nSpine item 2: no exact manifest ID match.\nSpine item 3: multiple manifest ID matches (manifest items 2, 3).\nSpine item 4: missing or empty idref.\nOPF references only. Does not check resource files, the TOC, rendering, or distributor acceptance.'},
  {id:'epub-opf-navigation-declaration-review',title:'EPUB Missing Table of Contents Checker: OPF nav & NCX',zh:'EPUB 目录缺失检查：OPF nav 与 NCX',
   desc:'EPUB table of contents missing? Check EPUB 3 nav, the legacy NCX reference, and whether the declared navigation file is listed in the EPUB ZIP. Open an EPUB or OPF locally.',
   zhDesc:'本地核对 EPUB 3 的 XHTML nav 声明、旧版 NCX 引用，并检查已声明的导航文件是否列在 EPUB ZIP 中。不会上传书稿。',
   evidence:[spec+'#example-item-properties-nav',spec+'#sec-opf2-ncx','https://github.com/michal-h21/tex4ebook/issues/145','https://github.com/w3c/epubcheck/issues/1735'],
   fields:[f('capture','Local OPF navigation readback','{"nav":[],"wrong":[],"toc":"wrong","matches":[1]}','area')],
   offlineInvalidFile:'opf-nav-file',fixture:navSample,studioNavOpf,readLocal:readOpfNavigation,run:opfNavigationReport,
   isFictionalRun({capture}){try{return JSON.parse(capture)?.example===true;}catch{return false;}},
   expected:'EPUB 3 nav: no manifest item declares the nav property.\nLegacy spine toc: manifest item 1 is not declared as application/x-dtbncx+xml.\nOPF declarations only. Does not open the nav or NCX resource, validate links, or certify the EPUB.'},
  {id:'epub-opf-cover-declaration-review',title:'EPUB cover declaration consistency check',zh:'EPUB 封面声明一致性核对',
   desc:'Open an EPUB 3 or OPF locally. Compare cover declarations and see whether a selected cover member is listed in the EPUB ZIP. No cover bytes are opened.',
   zhDesc:'本地打开 EPUB 3 或 OPF，核对封面声明是否指向相同资源，打开 EPUB 时再查封面文件是否列在 ZIP 中；不读取图像。',
   evidence:[spec+'#sec-cover-image','https://github.com/deadfin-org/deadfin/issues/32','https://github.com/Tencent/WeKnora/issues/5474'],
   fields:[f('capture','Local OPF cover readback',JSON.stringify({positions:[1],nonImage:[],status:'resolved',target:2}),'area')],
   fixture:coverFixture(false),repairedFixture:coverFixture(true),offlineInvalidFile:'opf-cover-file',
   readLocal:readOpfCover,run:coverReport,
   isFictionalRun({capture}){try{return JSON.parse(capture)?.example===true;}catch{return false;}},
   expected:'EPUB 3 cover-image: 1 declaration(s) at manifest item(s) 1.\nLegacy cover metadata: resolves to image at manifest item 2.\nThe two declarations select different manifest items.\nZIP member presence not checked (OPF only).\nDoes not open, decode or verify the image, or check a storefront thumbnail.'},
  {id:'epub-spine-layout-override-review',title:'EPUB spine fixed-layout override review',zh:'EPUB Spine 固定／流式版式覆盖核对',
   desc:'Find which supplied spine items are declared pre-paginated or reflowable after EPUB 3 layout overrides. Copy package-level rendition:layout values only (one per line; blank if absent) and the properties attribute tokens of each itemref in order, using - where no properties exist. Conflicting positions stay unresolved. Does not parse OPF or predict how a reading app renders the book.',
   zhDesc:'核对 EPUB 3 Spine 各条目最终声明的预分页或流式版式。填写包级 rendition:layout 值（逐行，未声明则留空），并按顺序逐行填写 itemref 的 properties 内容，无属性填 -。冲突条目单独列出，不解析 OPF 或预测阅读器渲染。',
   evidence:[spec+'#layout',spec+'#layout-overrides'],
   fields:[f('globalLayout','Package rendition:layout values (one per line; blank if absent)','pre-paginated','area'),f('properties','Spine itemref properties in order (one item per line; - for none)','rendition:layout-reflowable\n-\nrendition:layout-pre-paginated rendition:layout-reflowable','area')],
   offlineInvalid:{key:'globalLayout',value:'fixed'},
   normalizeExample(key,value){
     if(key==='properties')return String(value).split(/\r\n?|\n/).map(line=>line.trim().split(/[\t ]+/).sort().join(' ')).filter(Boolean).join('\n');
     return String(value).trim();
   },
   run:spineLayout,
   expected:'Package layout: pre-paginated (declared).\nSupplied items: 3; reflowable: 1; pre-paginated: 1; unresolved: 1.\nItem 1: reflowable (overrides package)\nItem 2: pre-paginated (inherits package)\nItem 3: unresolved (multiple layout overrides)'},
  {id:'epub-package-identifier-reference-readback',title:'EPUB primary identifier reference readback',zh:'EPUB 主标识引用核对',
   readIdentifierPackage(file,canceled,onPrefix){
     return globalThis.KitEpubZip(file,canceled,data=>epubRootfile(data,onPrefix));
   },
   desc:'Open an EPUB or extracted OPF locally or paste identifier IDs to find an absent or repeated primary identifier target. Checks the package reference, not ISBN registration or the rest of the book.',
   zhDesc:'本地打开 EPUB 或提取的 OPF，或粘贴 ID，核对主标识引用目标是否缺失或重复。不查书号注册，也不验证全书。',
   evidence:[spec+'#attrdef-package-unique-identifier',spec+'#sec-opf-dcidentifier'],
   fields:[f('ref','Package unique-identifier value','pub-id'),f('ids','Exactly the dc:identifier element IDs','vendor-id\npublication-id','area')],
   run({ref,ids}){
     const k=token(ref,'Unique-identifier reference'),a=rows(ids,'Identifier IDs'),hits=[];
     for(const [id,n] of a)if(token(id,'Line '+n)===k)hits.push(n);
     if(!hits.length)return 'No supplied dc:identifier ID matches the package reference.';
     if(hits.length>1)return 'The package reference is ambiguous in this list; matching IDs on lines '+hits.join(', ')+'.';
     return 'The package reference matches one supplied dc:identifier ID on line '+hits[0]+'.';
   },
   expected:'No supplied dc:identifier ID matches the package reference.'},
  {id:'epub-package-modified-time-review',title:'EPUB package modification timestamp review',zh:'EPUB 包文档修改时间核对',
   desc:'Check the supplied dcterms:modified metadata values for a single UTC timestamp in EPUB’s required extended form. Paste all values, one per line. No auto-conversion, ordering, or XML parsing.',
   zhDesc:'逐行填入 EPUB 包文档中所有 dcterms:modified 值，核对是否只出现一次且为规定的 UTC 格式。不自动转换，也不解析 XML。',
   evidence:[spec+'#last-modified-date'],
   fields:[f('values','All dcterms:modified values (one per line)','2026-12-03T09:15:00+08:00\n2026-12-03T01:15:00Z','area')],
   run({values}){
     const a=rows(values,'Modification metadata'),out=[];
     if(a.length!==1)out.push('Expected one dcterms:modified value; supplied '+a.length+'.');
     for(const [s,n] of a){
       const v=s.trim();
       if(!utc(v))out.push('Line '+n+': expected a real UTC date and time using YYYY-MM-DDThh:mm:ssZ.');
       else if(v.slice(17,19)==='60')out.push('Line '+n+': seconds = 60; verify the leap-second date separately.');
     }
     return out.join('\n')||'One timestamp has the required UTC format.';
   },
   expected:'Expected one dcterms:modified value; supplied 2.\nLine 1: expected a real UTC date and time using YYYY-MM-DDThh:mm:ssZ.'},
  {id:'epub-foreign-spine-fallback-chain',title:'EPUB foreign spine fallback chain review',zh:'EPUB 外来 Spine 项回退链核对',
   desc:'Trace one foreign spine item through supplied manifest fallback IDs. Report a missing target, repeated reference, or chain with no EPUB XHTML or SVG content document. Does not read resources or validate their markup.',
   zhDesc:'从一个外来 spine 项追踪 manifest 回退 ID，报告缺目标、循环或整条链无 EPUB XHTML／SVG 文档。不读取资源或验证标记。',
   evidence:[spec+'#sec-manifest-fallbacks',spec+'#attrdef-item-fallback'],
   fields:[f('start','Foreign spine item ID','pdf-page'),f('manifest','TSV: item ID, media type, fallback ID (blank when absent)','pdf-page\tapplication/pdf\tbackup\nbackup\tapplication/x-draft\tpdf-page','area')],
   run({start,manifest}){
     const key=token(start,'Selected spine ID'),map=new Map();
     for(const [line,n] of rows(manifest,'Manifest')){
       const a=line.split('\t').map(v=>v.trim());
       if(a.length!==3||!/^[-+a-z0-9.]+\/[-+a-z0-9.]+$/i.test(a[1]))throw Error('Line '+n+' needs three TSV columns with a bare media type.');
       const id=token(a[0],'Line '+n+' ID');
       if(map.has(id))throw Error('Repeated item ID on line '+n+'.');
       map.set(id,[a[1].toLowerCase(),a[2]?token(a[2],'Line '+n+' fallback'):'',n]);
     }
     const valid=t=>t==='application/xhtml+xml'||t==='image/svg+xml';
     if(!map.has(key))throw Error('The selected spine ID is absent from the supplied manifest.');
     if(valid(map.get(key)[0]))throw Error('Select a foreign spine item, not an XHTML or SVG item.');
     let current=key,prior=0,steps=0,found=0;
     const seen=new Map();
     while(current){
       if(!map.has(current))return 'Chain has a missing fallback target referenced from line '+prior+'.';
       if(seen.has(current))return 'Circular fallback on manifest lines '+prior+' → '+seen.get(current)+'.';
       const [type,next,i]=map.get(current);
       if(valid(type)&&!found)found=i;
       seen.set(current,i);current=next;prior=i;steps++;
     }
     return 'Reached '+steps+' supplied manifest item(s).\n'+(found?'First XHTML or SVG target: line '+found+'.':'No XHTML or SVG target in the chain.');
   },
   expected:'Circular fallback on manifest lines 2 → 1.'},
  {id:'epub-fixed-viewport-dimension-review',title:'EPUB fixed XHTML viewport dimension review',zh:'EPUB 固定版式 XHTML 画布核对',
   desc:'Check the width and height in the viewport meta content of one pre-paginated XHTML page. Paste the content value, not the XML tag. Accepts positive decimal dimensions or the corresponding device keywords; not a visual layout test.',
   zhDesc:'检查单个预分页 XHTML 页的 viewport meta 内容宽高。填 content 值而不是 XML 标签；支持正数或对应设备关键字，不实测版式。',
   evidence:[spec+'#sec-fxl-content-dimensions'],
   fields:[f('meta','Viewport content value','width=1200, height=0, initial-scale=1')],
   run({meta}){
     const s=String(meta??'').trim(),m=new Map(),out=[];
     if(!s||s.length>2000)throw Error('Supply a nonempty viewport content value within 2,000 characters.');
     for(const part of s.split(/[,;]/)){
       const d=/^\s*([a-z-]+)\s*=\s*(\S+)\s*$/i.exec(part);
       if(!d)throw Error('Use comma-separated key=value viewport settings.');
       const key=d[1].toLowerCase();
       if(!['width','height'].includes(key))continue;
       if(m.has(key))throw Error('Repeated '+key+' setting; inspect the original viewport content.');
       m.set(key,d[2]);
     }
     for(const key of ['width','height']){
       const v=m.get(key);
       if(v===undefined)out.push('Missing '+key+'.');
       else if(v!=='device-'+key&&(!/^[+]?\d{0,12}(?:\.\d{1,8})?$/.test(v)||!(+v>0)))out.push(key+' must be positive or device-'+key+'.');
     }
     return out.join('\n')||'Both viewport dimensions have supported values.';
   },
   expected:'height must be positive or device-height.'},
  {id:'epub-overlay-duration-total-tieout',title:'EPUB media overlay duration tie-out',zh:'EPUB 媒体叠加时长合计核对',
   desc:'Compare the package-wide media:duration with the sum of document-level media overlay durations. Supply values in seconds. Reports the discrepancy and the EPUB one-second recommendation; does not parse SMIL or measure audio.',
   zhDesc:'比较 EPUB 全书 media:duration 与逐个媒体叠加文档的秒数合计，报告差值及规范建议的一秒范围。不解析 SMIL 或实测音频。',
   evidence:[spec+'#total-duration'],
   fields:[f('total','Package-wide duration in seconds','36.5'),f('parts','Document durations in seconds','14.25\n21.00','area'),
     f('anchors','Optional audiobook anchors: expected seconds, then observed seconds (two tab-separated columns)','','area')],
   readOverlayTimes,
   isFictionalRun({total,parts,anchors}){
     return Number(total)===8&&/^4(?:\.0+)?\n4(?:\.0+)?$/.test(parts)&&!anchors;
   },
   audiobookAnchorExample:{total:'53',parts:'8\n8\n18\n19',anchors:'3\t3\n9\t36'},
   run({total,parts,anchors}){
     const t=sec(total,'Package duration'),sum=rows(parts,'Overlay durations').reduce((n,[s,i])=>n+sec(s,'Line '+i),0n),d=t-sum;
     const report=['Sum of document durations: '+number(sum)+' s.','Package minus sum: '+(d>0n?'+':'')+number(d)+' s.',
       d<-1000000000n||d>1000000000n?'Outside the one-second recommendation.':'Within the one-second recommendation.'];
     if(String(anchors??'').trim()){
       const entries=rows(anchors,'Audiobook anchors');
       if(entries.length>25)throw Error('Use at most 25 audiobook anchor rows.');
       const mismatches=[];
       for(const [line,i] of entries){
         const cells=line.split('\t');
         if(cells.length!==2)throw Error('Anchor line '+i+' needs exactly two tab-separated columns.');
         const delta=sec(cells[1],'Observed seconds on anchor line '+i)-sec(cells[0],'Expected seconds on anchor line '+i);
         if(delta!==0n)mismatches.push('Anchor line '+i+': '+(delta>0n?'+':'')+number(delta)+' s.');
       }
       report.push('Audiobook anchors compared: '+entries.length+'; exact mismatches: '+mismatches.length+'.',...mismatches);
     }
     return report.join('\n');
   },
   expected:'Sum of document durations: 35.250 s.\nPackage minus sum: +1.250 s.\nOutside the one-second recommendation.'}
];
})();
