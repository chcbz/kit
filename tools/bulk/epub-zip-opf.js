'use strict';
// Read bounded metadata members, never extract to a filesystem.
async function kitZipMetadata(file,canceled,rootfile,{format,index,selected,includeDirectory=false}){
  const need=(ok,msg)=>{if(!ok)throw Error(msg);};
  const bounds='A '+format+' ZIP record is outside the supported bounds.';
  const gerber=format==='Gerber';
  const retry=gerber?' Use the separate job and ZIP-name inputs instead.':['H5P','3MF'].includes(format)?' Re-export the package.':' Try the extracted XML instead.';
  const stop=()=>need(!canceled(),'Local read canceled.');
  const size=file.size;
  const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
  async function bytes(offset,n){
    stop();need(offset>=0&&n>=0&&offset+n<=size,bounds);
    const b=new Uint8Array(await file.slice(offset,offset+n).arrayBuffer());
    stop();need(b.length===n,bounds);return b;
  }
  const decode=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  const tailAt=Math.max(0,size-65557),tail=await bytes(tailAt,size-tailAt),end=view(tail);
  let at=-1;
  for(let i=tail.length-22;i>=0;i--)
    if(end.getUint32(i,true)===0x06054b50&&i+22+end.getUint16(i+20,true)===tail.length){at=i;break;}
  need(at>=0,'Cannot find the '+format+' ZIP end record.'+retry);
  const entries=end.getUint16(at+10,true),length=end.getUint32(at+12,true),start=end.getUint32(at+16,true);
  need(!end.getUint16(at+4,true)&&!end.getUint16(at+6,true)&&end.getUint16(at+8,true)===entries&&
    entries>0&&entries<=(gerber?2000:5000)&&length<=(gerber?1048576:2097152)&&start+length===tailAt+at,
    'Unsupported or oversized '+format+' ZIP directory.'+retry);
  const directory=await bytes(start,length),d=view(directory),members=new Map();
  let i=0;
  for(let n=0;n<entries;n++){
    need(i+46<=length&&d.getUint32(i,true)===0x02014b50,bounds);
    const nameSize=d.getUint16(i+28,true),nameAt=i+46,next=nameAt+nameSize+d.getUint16(i+30,true)+d.getUint16(i+32,true);
    need(nameSize&&next<=length,bounds);
    const nameBytes=directory.subarray(nameAt,nameAt+nameSize);
    if(gerber)need(!d.getUint16(i+34,true)&&((d.getUint16(i+8,true)&2048)||!nameBytes.some(b=>b>127)),
      'Gerber ZIP names must be ASCII or explicitly marked UTF-8, on one disk.'+retry);
    let name;
    try{name=decode.decode(nameBytes);}catch{throw Error(format+' ZIP member names must be UTF-8.');}
    if(gerber)need(!/[\x00-\x1f\x7f]/.test(name),'A Gerber ZIP name contains control characters.');
    need(!members.has(name),'The '+format+' contains duplicate ZIP member names.');
    members.set(name,{nameBytes,flags:d.getUint16(i+8,true),method:d.getUint16(i+10,true),
      crc:d.getUint32(i+16,true),compressed:d.getUint32(i+20,true),expanded:d.getUint32(i+24,true),
      disk:d.getUint16(i+34,true),offset:d.getUint32(i+42,true)});
    i=next;
  }
  need(i===length,bounds);
  async function member(name,missing,cap=Infinity){
    const m=members.get(name);
    need(m,missing);
    const max=Math.min(cap,gerber?100000:format==='3MF'&&name!==index?4194304:524288);
    need(!m.disk&&!(m.flags&~0x080e)&&[0,8].includes(m.method)&&m.expanded>0&&m.expanded<=max&&
      m.compressed<=max+65536&&m.offset+30<start,
      'Unsupported, encrypted or oversized '+format+' metadata member.'+retry);
    const h=view(await bytes(m.offset,30));
    need(h.getUint32(0,true)===0x04034b50&&h.getUint16(6,true)===m.flags&&h.getUint16(8,true)===m.method&&
      ((m.flags&8)||(h.getUint32(14,true)===m.crc&&h.getUint32(18,true)===m.compressed&&h.getUint32(22,true)===m.expanded)),
      'The '+format+' metadata ZIP headers disagree.');
    const n=h.getUint16(26,true),payload=m.offset+30+n+h.getUint16(28,true);
    need(n===m.nameBytes.length&&payload+m.compressed<=start,bounds);
    need((await bytes(m.offset+30,n)).every((x,j)=>x===m.nameBytes[j]),'The '+format+' metadata ZIP headers disagree.');
    let data;
    if(m.method===0){
      need(m.compressed===m.expanded,bounds);data=await bytes(payload,m.compressed);
    }else{
      const compressed=await bytes(payload,m.compressed);
      let reader;
      try{reader=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();}
      catch{throw Error('This browser cannot decompress '+format+' metadata.'+(['H5P','3MF'].includes(format)?' Try a current browser.':retry));}
      data=new Uint8Array(m.expanded);
      let written=0,done=false;
      try{
        for(;;){
          stop();
          const part=await reader.read();
          if(part.done){done=true;break;}
          need(written+part.value.length<=data.length,'Expanded '+format+' metadata exceeds its ZIP declaration.');
          data.set(part.value,written);written+=part.value.length;
        }
      }finally{if(!done)await reader.cancel().catch(()=>{});reader.releaseLock();}
      need(written===data.length,'Expanded '+format+' metadata does not match its ZIP declaration.');
    }
    let crc=-1;
    for(const v of data){crc^=v;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    need(((crc^-1)>>>0)===m.crc,format+' metadata CRC does not match its ZIP declaration.');
    return data;
  }
  if(gerber){
    const names=[...members.keys()];
    const jobs=names.filter(name=>/\.gbrjob$/i.test(name));
    need(jobs.length===1,'Expected exactly one .gbrjob member in the Gerber ZIP.'+retry);
    const path=jobs[0];
    return {data:await member(path,'Gerber ZIP has no job.'),path,names};
  }
  const indexData=await member(index,format+' ZIP has no '+index+'.');
  if(format==='XLSX worksheet list')
    return {workbook:indexData,packageRels:await member('_rels/.rels','The XLSX has no package relationships. Try the manual part path.'),
      relationships:await member('xl/_rels/workbook.xml.rels','The XLSX has no conventional workbook relationships. Try the manual part path.'),
      containsWorksheet:name=>/^xl\/worksheets\/sheet[1-9][0-9]{0,5}\.xml$/.test(name)&&members.has(name)};
  if(format==='Canvas cartridge'){
    let budget=4194304-indexData.length;
    const attempts=new Set();
    return {data:indexData,names:[...members.keys()],readBank:async name=>{
      const m=members.get(name);
      need(/^non_cc_assessments\/[A-Za-z0-9_-]+\.xml\.qti$/.test(name)&&m&&attempts.size<80&&!attempts.has(name),
        'Not a supported Canvas question-bank member.');
      attempts.add(name);
      need(m.expanded<=budget,'Canvas metadata exceeds the combined 4 MiB limit.');
      budget-=m.expanded;
      return member(name,'The Canvas question-bank member is absent.');
    }};
  }
  if(format==='H5P'){
    const paths=[...members.keys()].filter(name=>/^[A-Za-z0-9_.-]+\/library\.json$/.test(name)&&!name.startsWith('./')&&!name.startsWith('../')&&!name.startsWith('content/'));
    need(paths.length<=200,'H5P package has more than 200 library metadata files.');
    let total=indexData.length;
    const parts=[];
    for(const name of paths){
      total+=members.get(name).expanded;
      need(total<=2097152,'H5P metadata exceeds the combined 2 MiB limit.');
      parts.push(await member(name,'A listed H5P library.json is missing.'));
    }
    return {indexData,parts};
  }
  if(!rootfile)return includeDirectory?{data:indexData,hasMember:name=>members.has(name)}:indexData;
  const path=rootfile(indexData);
  if(Array.isArray(path)&&format==='IDML'){
    need(path.length>0&&path.length<=100&&new Set(path).size===path.length,'Expected 1–100 unique document spread paths.');
    let expanded=0;
    const parts=[],missing='A declared document spread is missing from the IDML ZIP.';
    for(const name of path){
      const m=members.get(name);
      need(m,missing);
      expanded+=m.expanded;
      need(expanded<=4194304,'Document spread XML exceeds the combined 4 MiB limit.');
      parts.push(await member(name,missing));
    }
    return parts;
  }
  // An exact central-directory lookup, not a URL resolution or directory write.
  const data=await member(path,'The selected '+selected+' is absent from the '+format+' ZIP.');
  return includeDirectory?{data,path,hasMember:name=>members.has(name),
    ...(format==='EPUB'?{memberNames:()=>members.keys(),memberInfo:name=>{
      const m=members.get(name);
      if(!m||m.disk||(m.flags&~0x080e)||![0,8].includes(m.method)||m.expanded===0xffffffff||
         m.compressed===0xffffffff||m.offset+30+m.compressed>start||(m.method===0&&m.expanded!==m.compressed))return null;
      return {size:m.expanded,crc:m.crc};
    },readMember:(name,cap)=>member(name,'The selected metadata member is absent from the EPUB ZIP.',cap)}: {})}:data;
}
globalThis.KitEpubZip=(file,canceled,rootfile,includeDirectory=false)=>
  kitZipMetadata(file,canceled,rootfile,{format:'EPUB',index:'META-INF/container.xml',selected:'OPF package',includeDirectory});
globalThis.KitEpubEncryptionZip=(file,canceled)=>
  kitZipMetadata(file,canceled,null,{format:'EPUB',index:'META-INF/encryption.xml',includeDirectory:true});
globalThis.KitWorkbookZip=(file,canceled,rootfile)=>
  kitZipMetadata(file,canceled,rootfile,{format:'XLSX',index:'_rels/.rels',selected:'workbook part'});
globalThis.KitWorksheetZip=(file,canceled,path)=>
  kitZipMetadata(file,canceled,null,{format:'XLSX',index:path});
globalThis.KitWorksheetListZip=(file,canceled)=>
  kitZipMetadata(file,canceled,null,{format:'XLSX worksheet list',index:'xl/workbook.xml'});
globalThis.KitPresentationZip=(file,canceled,rootfile)=>
  kitZipMetadata(file,canceled,rootfile,{format:'PPTX',index:'_rels/.rels',selected:'presentation part'});
globalThis.KitWordDocumentZip=(file,canceled,rootfile)=>
  kitZipMetadata(file,canceled,rootfile,{format:'DOCX',index:'_rels/.rels',selected:'Word document part'});
globalThis.KitWordMainPart=bytes=>{
  const namespace='http://schemas.openxmlformats.org/package/2006/relationships';
  const types=new Set(['http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
    'http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument']);
  let xml;
  try{xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('Expected UTF-8 DOCX package relationships.');}
  if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(xml))throw Error('DTD and entity declarations are not supported.');
  const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
  if(root?.namespaceURI!==namespace||root.localName!=='Relationships'||doc.getElementsByTagNameNS('*','parsererror').length)
    throw Error('Expected well-formed DOCX package relationships.');
  const matches=[...root.children].filter(el=>el.namespaceURI===namespace&&el.localName==='Relationship'&&types.has(el.getAttribute('Type')));
  if(matches.length!==1)throw Error('Expected one relationship to the main Word document.');
  const mode=matches[0].getAttribute('TargetMode'),target=(matches[0].getAttribute('Target')||'').replace(/^\//,'');
  if((mode!==null&&mode!=='Internal')||target.length>1024||!target.endsWith('.xml')||
    target.split('/').some(s=>!/^[\w.~-]+$/.test(s)||s.endsWith('.')))
    throw Error('Only an unescaped, internal Word XML part path is supported.');
  return target;
};
globalThis.KitScormManifestZip=(file,canceled)=>
  kitZipMetadata(file,canceled,null,{format:'SCORM',index:'imsmanifest.xml'});
globalThis.KitH5pMetadataZip=(file,canceled)=>
  kitZipMetadata(file,canceled,null,{format:'H5P',index:'h5p.json'});
globalThis.KitThreeMfModelZip=(file,canceled,readRoot)=>
  kitZipMetadata(file,canceled,readRoot,{format:'3MF',index:'_rels/.rels',selected:'primary model part'});
globalThis.KitIdmlSpreads=(file,canceled,readDesignMap)=>
  kitZipMetadata(file,canceled,readDesignMap,{format:'IDML',index:'designmap.xml',selected:'document spread'});
globalThis.KitGerberJobZip=(file,canceled)=>
  kitZipMetadata(file,canceled,null,{format:'Gerber'});
globalThis.KitCanvasBankZip=(file,canceled)=>
  kitZipMetadata(file,canceled,null,{format:'Canvas cartridge',index:'imsmanifest.xml'});
