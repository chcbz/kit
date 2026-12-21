(() => {
'use strict';
const field=(key,label,value,type='text')=>[key,label,value,type];
const need=(valid,msg)=>{if(!valid)throw new Error(msg)};
const rss='https://www.rssboard.org/rss-specification', apple='https://podcasters.apple.com/support/823-podcast-requirements';
const appleEpisodeArt='https://podcasters.apple.com/support/5516-episode-art-template';
const artworkSample={format:'PNG',width:825,height:510,alpha:'none'};
async function readEpisodeArt(file,canceled=()=>false){
  need(Number.isSafeInteger(file.size)&&file.size>=24,'Choose a PNG or JPEG artwork file.');
  async function read(at,n){
    if(canceled())throw Error('Local read canceled.');
    need(at>=0&&at+n<=file.size,'An image header or segment extends past the file.');
    const bytes=new Uint8Array(await file.slice(at,at+n).arrayBuffer());
    need(bytes.length===n,'Could not read the complete image header.');
    return bytes;
  }
  const h=await read(0,24);
  if([137,80,78,71,13,10,26,10].every((v,i)=>h[i]===v)){
    const ihdr=await read(8,21),d=new DataView(ihdr.buffer);
    need(d.getUint32(0)===13&&d.getUint32(4)===0x49484452,'PNG must start with a 13-byte IHDR.');
    const width=d.getUint32(8),height=d.getUint32(12),type=ihdr[17];
    need(width&&height&&width<=2147483647&&height<=2147483647&&[0,2,3,4,6].includes(type),'Invalid dimensions or color type in PNG IHDR.');
    let alpha=type===4||type===6?'channel':'none',at=33,control=false;
    for(let i=0;i<128;i++){
      const chunk=new DataView((await read(at,8)).buffer),length=chunk.getUint32(0),tag=chunk.getUint32(4);
      need(length<=2147483647&&at+12+length<=file.size,'PNG chunk length crosses the file boundary.');
      // The two downloadable controls carry a private empty kiTt chunk before IDAT.
      if(tag===0x6b695474&&at===33&&length===0&&width===1400&&height===1400)control=true;
      if(tag===0x49444154)return JSON.stringify({format:'PNG',width,height,alpha,...(control?{control:true}:{})});
      need(tag!==0x49454e44,'PNG ended before image data.');
      if(tag===0x74524e53&&alpha==='none')alpha='transparency-tag';
      at+=12+length;
    }
    throw Error('PNG has more than 128 chunks before image data; no conclusive report.');
  }
  if(h[0]===255&&h[1]===216){
    let at=2,dimensions;
    for(let n=0;n<256;n++){
      const [ff,marker]=await read(at,2);
      need(ff===255&&marker!==0,'Broken JPEG marker structure before the scan.');
      if(marker===255){at++;continue;}
      need(marker!==217&&marker!==216&&!(marker>=208&&marker<=215),'JPEG ended or had an unexpected marker before the scan.');
      if(marker===1){at+=2;continue;}
      const [hi,lo]=await read(at+2,2),length=hi*256+lo;
      need(length>=2&&at+2+length<=file.size,'JPEG segment length crosses the file boundary.');
      if(marker===218){
        need(dimensions&&length>=6,'No supported JPEG frame dimensions before the scan.');
        return JSON.stringify({format:'JPEG',...dimensions,alpha:'none'});
      }
      if([192,193,194].includes(marker)){
        need(!dimensions&&length>=8,'Invalid or repeated JPEG frame header.');
        const [precision,y1,y2,x1,x2,components]=await read(at+4,6);
        const width=x1*256+x2,height=y1*256+y2;
        need(precision===8&&width&&height&&[1,3,4].includes(components)&&length===8+3*components,'Unsupported JPEG frame header.');
        dimensions={width,height};
      }
      at+=2+length;
    }
    throw Error('JPEG has too many markers before image data; no conclusive report.');
  }
  throw Error('This file does not have a PNG or JPEG signature.');
}
function episodeArtReport({capture}){
  let data;
  try{data=JSON.parse(capture);}catch{throw Error('Open a local image or load the fictional episode artwork.');}
  const {format,width,height,alpha}=data??{};
  need(['PNG','JPEG'].includes(format)&&[width,height].every(v=>Number.isSafeInteger(v)&&v>0&&v<=2147483647)&&
    ['none','channel','transparency-tag'].includes(alpha)&&(format!=='JPEG'||alpha==='none'),'Missing or invalid artwork header readback.');
  const notes=[];
  if(width!==height)notes.push('Artwork is not square.');
  if(Math.min(width,height)<1400)notes.push('At least one edge is below 1400 px.');
  if(Math.max(width,height)>3000)notes.push('At least one edge exceeds 3000 px.');
  if(alpha==='channel')notes.push('PNG has an alpha channel. Export a version without alpha.');
  if(alpha==='transparency-tag')notes.push('PNG declares transparency via tRNS. Export with a solid background.');
  return ['Artwork header: '+format+'; '+width+' × '+height+' px.',
    ...(notes.length?notes:['No size or declared-transparency findings for the Apple Podcasts RSS episode-art rules checked here.']),
    'Header check only. Does not decode pixels, inspect color profiles, fetch the RSS URL, or certify acceptance.'].join('\n');
}
function bytes(value,label){
  const s=String(value??'').trim();
  need(/^\d{1,15}$/.test(s)&&BigInt(s)>0n,label+' must be a positive integer byte count up to 15 digits.');
  return BigInt(s);
}
function mediaType(value,label,header){
  const raw=String(value??'').trim(),type=(header?raw.split(';',1)[0].trim():raw).toLowerCase();
  need(/^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/.test(type),label+' must be a type/subtype media value.');
  return type;
}
function capture(value,label,names=['content-range','content-length','content-encoding','content-type']){
  const lines=String(value??'').trimEnd().split(/\r?\n/);
  need(lines.length<=80&&String(value??'').length<=16000,label+': use at most 80 lines and 16,000 characters.');
  const status=/^HTTP\/(?:1\.[01]|[23](?:\.0)?) ([1-5]\d\d)(?: [^\r\n]*)?$/.exec(lines.shift());
  need(status,label+': start with the HTTP status line of the single captured response.');
  const headers=new Map();
  for(const line of lines){
    const match=/^([!#$%&'*+.^_`|~0-9A-Za-z-]+):[ \t]*([^\r\n]*)$/.exec(line);
    need(match,label+': paste headers from one response only, without a redirect chain or body.');
    const name=match[1].toLowerCase();
    if(!names.includes(name))continue;
    need(!headers.has(name),label+': duplicate '+name+'; supply an unambiguous capture.');
    headers.set(name,match[2].trim());
  }
  return {status:Number(status[1]),headers};
}
const feedMoveSource='https://podcasters.apple.com/support/837-change-the-rss-feed-url';
const feedMoveTarget='https://new.example/show.xml';
const feedMoveOld='https://old.example/podcast.xml';
const feedMoveDemoHead='HTTP/2 301\nLocation: https://new.example/show-preview.xml';
const feedMoveLab={old:'https://old.example/release.xml',expected:'https://new.example/release.xml',tag:'https://new.example/release.xml',head:'HTTP/2 301\nLocation: https://new.example/preview.xml'};
const feedMoveDemo={old:feedMoveOld,expected:feedMoveTarget,tag:feedMoveTarget,head:feedMoveDemoHead};
function moveURL(value,base){
  const raw=String(value??'').trim();
  if(!raw||raw.length>4096||/[\s\u0000-\u001f\u007f\\#]/u.test(raw)||
    /%(?![a-f\d]{2})/i.test(raw)||(!base&&!/^https?:\/\//i.test(raw))||
    /^(?:https?:)?\/{3}/i.test(raw)||
    (/^[a-z][a-z\d+.-]*:/i.test(raw)&&!/^https?:\/\//i.test(raw)))return null;
  try{
    const u=new URL(raw,base);
    return /^https?:$/.test(u.protocol)&&u.hostname&&!u.username&&!u.password?u.href:null;
  }catch{return null;}
}
const feedDestination=feedMoveTarget+'?show=weekly';
const feedMoveCases={
  oldHost:{...feedMoveDemo,head:'HTTP/2 301\nLocation: /show.xml'},
  newHost:{...feedMoveDemo,head:'HTTP/2 301\nLocation: '+feedMoveTarget},
  queryLost:{...feedMoveDemo,expected:feedDestination,head:'HTTP/2 301\nLocation: '+feedMoveTarget,tag:feedDestination},
  samePreview:{...feedMoveDemo,tag:'https://new.example/show-preview.xml'},
  queryKept:{...feedMoveDemo,expected:feedDestination,head:'HTTP/2 301\nLocation: '+feedDestination,tag:feedDestination}
};
function moveDifference(value,target){
  const actual=new URL(value),wanted=new URL(target);
  const changed=[];
  if(actual.protocol!==wanted.protocol)changed.push('scheme');
  if(actual.host!==wanted.host)changed.push('host or port');
  if(actual.pathname!==wanted.pathname)changed.push('path');
  // URL.search alone cannot distinguish no query from a bare question mark.
  if(actual.href.split('?').slice(1).join('?')!==wanted.href.split('?').slice(1).join('?')||
     actual.href.includes('?')!==wanted.href.includes('?')){
    changed.push(!actual.href.includes('?')?'missing query':!wanted.href.includes('?')?'extra query':'changed query');
  }
  return changed.join(', ');
}
function feedMoveReport({old,expected,head,tag}){
  const start=moveURL(old),target=moveURL(expected);
  need(start&&target,'Enter two absolute HTTP(S) feed URLs, without credentials or fragments.');
  need(start!==target,'Use different old and new feed URLs.');
  const h=capture(head,'Old feed GET',['location']);
  const header=h.headers.get('location');
  const location=moveURL(header,start);
  const marker=String(tag??'').trim();
  const tagged=moveURL(marker);
  const summary=[
    h.status===301?'Old GET status: HTTP 301.':'Old GET status: HTTP '+h.status+'; expected HTTP 301.',
    !header?'Location: missing.':!location?'Location: invalid or unsupported.':location===start?'Location: points back to the old feed.':
      location===target?'Location: matches the intended new feed.':'Location: does not match the intended new feed.',
    !marker?'New feed tag: missing or not supplied.':marker==='!multiple'?'New feed tag: repeated or not plain text.':
      !tagged?'New feed tag: not an absolute HTTP(S) URL.':tagged===target?'New feed tag: matches the intended new feed.':'New feed tag: does not match the intended new feed.'
  ];
  if(location&&!/^(?:https?:)?\/\//i.test(header.trim())&&new URL(start).host!==new URL(target).host)
    summary.push('Relative Location keeps the old host. Check the redirect rule for an absolute URL on the intended host.');
  if(location&&location===tagged&&location!==target)
    summary.push('Both sources agree with each other, but not with the intended feed. Check the migration settings and intended URL.');
  for(const [label,value] of [['Location',location],['New feed tag',tagged]]){
    if(value&&value!==target)summary.push(label+' difference: '+moveDifference(value,target)+'.');
  }
  return summary.join('\n')+'\nSaved evidence only. Does not verify the served new feed, listener uptake, or the four-week retention period.';
}
function rangeCapture(value){
  const text=String(value??'').trimEnd();
  const trailer=/\r?\n\r?\nKIT_BODY_BYTES=(\d{1,15}) KIT_CURL_EXIT=(\d{1,3})$/.exec(text);
  if(!trailer)return {range:capture(text,'Range GET')};
  return {range:capture(text.slice(0,trailer.index),'Range GET'),body:trailer[1],exit:Number(trailer[2])};
}
function enclosureInventory(value,csv=false){
  const text=String(value??'').replace(/^\uFEFF/,'').replace(/(?:\r?\n)+$/,'');
  need(text.length<=120000,'Use at most 120,000 characters.');
  const lines=text.split(/\r?\n/);
  need(lines.length<=1500&&text,'Use 1–1,500 rows, one row per RSS item.');
  const matches=new Map(),linesOut=[],findings=[];
  lines.forEach((url,i)=>{
    const n=i+1;
    if(url==='-'||url==='!'){
      findings.push([n,url==='-'?'missing_url':'multiple_enclosures','']);
      linesOut.push('Item '+n+': '+(url==='-'?'missing enclosure URL.':'multiple enclosures; not compared.'));
      return;
    }
    let parsed;
    try{parsed=new URL(url);}catch{}
    if(!/^https?:\/\//i.test(url)||/[\s\u0000-\u001f\u007f\\]/u.test(url)||!parsed?.hostname||parsed.username||parsed.password){
      findings.push([n,'invalid_url','']);
      linesOut.push('Item '+n+': expected a public HTTP(S) enclosure URL; not compared.');
      return;
    }
    if(!matches.has(url))matches.set(url,[]);
    matches.get(url).push(n);
  });
  const duplicates=[...matches.values()].filter(group=>group.length>1);
  if(csv){
    for(const group of duplicates)for(const item of group)findings.push([item,'repeated_url',group[0]]);
    return 'item,finding,first_item_in_group\r\n'+findings.sort((a,b)=>a[0]-b[0]).map(row=>row.join(',')+'\r\n').join('');
  }
  // Keep raw text: URL.href would also normalize hosts, ports and paths.
  const bases=new Map(),notices=[];
  for(const [url,items] of matches){
    if(url.includes('#'))continue;
    const base=url.split('?',1)[0];
    if(!bases.has(base))bases.set(base,[]);
    bases.get(base).push(items);
  }
  for(const groups of bases.values()){
    if(groups.length<2)continue;
    const positions=groups.flat().sort((a,b)=>a-b);
    notices.push('Query variants: items '+positions.join(', ')+'.');
  }
  if(notices.length)notices.push('Review only: different queries can select or authorize different audio. Keep signed links intact. These notices are not CSV findings.');
  return ['Items read: '+lines.length+'. Exact repeated URL groups: '+duplicates.length+'.',
    ...duplicates.map(group=>'Same URL: items '+group.join(', ')+'.'),...linesOut,...notices,
    'Matches use exact URL text; redirects and audio contents were not checked.'].join('\n');
}
const enclosureHealthId='podcast-rss-enclosure-attribute-check';
const enclosureHealthDemo='enclosure_count,url,length,type\n1,ok,ok,ok\n0,-,-,-\n1,ok,invalid,missing\nmany,-,-,-';
const enclosureLab='enclosure_count,url,length,type\n1,ok,ok,ok\n0,-,-,-\n#kit-fictional-migration';
function enclosureDeclaration(url,length,type){
  const state=(value,check)=>value===null?'missing':check(value)?'ok':'invalid';
  const urlState=state(url,value=>Boolean(moveURL(value))&&value.trim()===value);
  const lengthState=state(length,value=>/^[0-9]{1,30}$/.test(value)&&/[1-9]/.test(value));
  const typeState=state(type,value=>/^[!#$%&'*+.^_`|~0-9A-Za-z-]+\/[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(value)&&!value.includes('*'));
  return ['1',urlState,lengthState,typeState].join(',');
}
const enclosureCases={
  reuse:'enclosure_count,url,length,type\n1,ok,missing,missing\nmany,same,-,-\n1,ok,ok,ok\n1,repeat:3,ok,ok',
  repaired:'enclosure_count,url,length,type\n1,ok,ok,ok\n1,ok,ok,ok\n1,ok,ok,ok\n1,ok,ok,ok'
};
const caseSuffix='\n#kit-fictional-enclosure';
function isEnclosureCase(value){
  return Object.values(enclosureCases).some(rows=>value===rows+caseSuffix);
}
function projectItems(groups){
  const seen=new Map();
  return groups.map((entries,index)=>{
    if(!entries.length)return '0,-,-,-';
    const url=entries[0][0];
    if(entries.length>1){
      const same=entries.every(row=>row[0]===url)&&enclosureDeclaration(...entries[0]).startsWith('1,ok,');
      return same?'many,same,-,-':'many,-,-,-';
    }
    const row=enclosureDeclaration(...entries[0]);
    if(!row.startsWith('1,ok,'))return row;
    if(seen.has(url))return row.replace('1,ok,','1,repeat:'+seen.get(url)+',');
    seen.set(url,index+1);
    return row;
  });
}
function enclosureHealth(value){
  const normalized=String(value??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').trimEnd();
  const text=normalized===enclosureLab||isEnclosureCase(normalized)?normalized.slice(0,normalized.lastIndexOf('\n')):normalized;
  const lines=text.split('\n');
  need(text.length<=50000&&lines.shift()==='enclosure_count,url,length,type'&&lines.length>=1&&lines.length<=1500,
    'Open a saved RSS feed, or use the example projection with 1–1,500 item rows.');
  const names=['url','length','type'],issues=[];
  for(const [index,line] of lines.entries()){
    const item=index+1,[count,...states]=line.split(',');
    if(line==='many,same,-,-'){
      issues.push([item,'enclosure_multiple_same_url']);
    }else if(count==='0'||count==='many'){
      need(states.join(',')==='-,-,-','Invalid enclosure projection on item '+item+'.');
      issues.push([item,count==='0'?'enclosure_missing':'enclosure_multiple']);
    }else{
      const repeat=/^repeat:([1-9]\d{0,3})$/.exec(states[0]);
      if(repeat){
        const first=Number(repeat[1]);
        need(first<item&&lines[first-1].startsWith('1,ok,'),'Invalid first item on item '+item+'.');
        issues.push([item,'url_reused_from_item_'+first]);
        states[0]='ok';
      }
      need(count==='1'&&states.length===3&&states.every(state=>['ok','missing','invalid'].includes(state)),'Invalid enclosure projection on item '+item+'.');
      for(const [col,state] of states.entries())if(state!=='ok')issues.push([item,names[col]+'_'+state]);
    }
  }
  return {count:lines.length,issues};
}
function rows(value,label){
  const text=String(value??'').replace(/^\uFEFF/,'');
  need(text.length<=100000,label+' must be at most 100,000 characters.');
  const lines=text.split(/\r\n?|\n/);
  need(lines.shift()==='episode_key\tguid',label+' must start with episode_key TAB guid.');
  const found=new Map(),guids=new Map(),out=[];
  lines.forEach((line,i)=>{
    if(!line.trim())return;
    const n=i+2,c=line.split('\t');
    need(c.length===2&&c.every(v=>v&&v.trim()===v&&!/[\u0000-\u001f\u007f]/u.test(v)),label+' line '+n+': expected an exact key and GUID separated by a TAB.');
    const [key,guid]=c;
    need(!found.has(key),label+' line '+n+': episode key repeats line '+found.get(key)?.row+'.');
    found.set(key,{guid,row:n});
    if(guids.has(guid))out.push(label+' line '+n+': GUID repeats line '+guids.get(guid)+'.');
    else guids.set(guid,n);
  });
  need(found.size>0&&found.size<=1500,label+' needs 1–1,500 episode rows.');
  return {found,out};
}
const guidHeader='kit-serial-guid-v1\n';
const guidTSV={before:'episode_key\tguid\ne01\ttag:old-01\ne02\ttag:old-02\ne03\ttag:old-03',after:'episode_key\tguid\ne02\ttag:new-02\ne01\ttag:old-01\ne04\ttag:new-04'};
const guidDemo={before:'["1:1","tag:old-01"]\n["1:2","tag:old-02"]\n["1:3","tag:old-03"]',after:'["1:2","tag:new-02"]\n["1:1","tag:old-01"]\n["1:4","tag:new-04"]'};
const guidLab={before:'["1:1","lab:one"]\n["1:2","lab:two"]',after:'["1:2","lab:moved-two"]\n["1:1","lab:one"]'};
const isGuidSnapshot=value=>String(value??'').startsWith(guidHeader);
const guidExample=(side,value)=>value===guidHeader+guidDemo[side]?'demo':value===guidHeader+guidLab[side]?'lab':null;
function serialGuidRows(value,label){
  const text=String(value??''),lines=text.slice(guidHeader.length).split('\n');
  need(isGuidSnapshot(text)&&text.length<=160000&&lines.length>=1&&lines.length<=1500,'Use two serial RSS exports, or switch both inputs to manual TSV.');
  const groups=new Map(),guids=new Map(),issues=[];
  let excluded=0;
  const validGuid=g=>typeof g==='string'&&g.length>0&&g.length<=1024&&g.trim()===g&&!/[\u0000-\u001f\u007f]/u.test(g);
  lines.forEach((line,i)=>{
    let row;
    try{row=JSON.parse(line);}catch{throw Error(label+' RSS projection is invalid. Reopen the file.');}
    need(Array.isArray(row)&&row.length===2,label+' RSS projection is invalid. Reopen the file.');
    const [key,guid]=row,item=i+1;
    need((key===null||key==='skip'||key==='type'||typeof key==='string'&&/^[1-9]\d{0,11}:[1-9]\d{0,11}$/.test(key))&&(guid===null||validGuid(guid)),label+' RSS projection is invalid. Reopen the file.');
    if(guid!==null){if(!guids.has(guid))guids.set(guid,[]);guids.get(guid).push(item);}
    if(key==='skip'){excluded++;return;}
    if(key==='type'){issues.push([item,'item type is unclear; not matched.']);return;}
    if(key===null){issues.push([item,'needs one explicit positive season number and episode number; not matched.']);return;}
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push({item,guid});
    if(guid===null)issues.push([item,'has no single usable GUID; not matched.']);
  });
  for(const group of guids.values())if(group.length>1)for(const item of group)issues.push([item,'GUID is reused in this snapshot.']);
  const usable=new Map();
  for(const [key,group] of groups){
    if(group.length>1){for(const {item} of group)issues.push([item,'season and episode number repeat; not matched.']);continue;}
    const [entry]=group;
    if(entry.guid!==null&&guids.get(entry.guid).length===1)usable.set(key,entry);
  }
  return {count:lines.length,excluded,groups,usable,issues:issues.sort((a,b)=>a[0]-b[0]).map(([item,msg])=>label+' item '+item+': '+msg)};
}
// Only trace a GUID when each snapshot assigns it to one usable key.
function guidMoves(before,after,position){
  const owners=entries=>{
    const map=new Map();
    for(const [key,entry] of entries)
      map.set(entry.guid,map.has(entry.guid)?null:{key,at:entry[position]});
    return map;
  };
  const a=owners(before),b=owners(after),notes=[],unit=position==='row'?'line':'item';
  for(const [guid,old] of a){
    const next=b.get(guid);
    if(old&&next&&old.key!==next.key)
      notes.push('Before '+unit+' '+old.at+' / after '+unit+' '+next.at+': same GUID, different episode key. Check numbering or reassignment.');
  }
  return notes;
}
function compareSerialGuids(before,after){
  const a=serialGuidRows(before,'Before'),b=serialGuidRows(after,'After');
  need(guidExample('before',before)===guidExample('after',after),'Use both fictional RSS files together, or replace the fictional side with a real export.');
  const hits=[],unpaired=[];
  let same=0;
  for(const [key,entry] of a.usable){
    const next=b.usable.get(key);
    if(!next)unpaired.push('Before item '+entry.item+(b.groups.has(key)?': counterpart cannot be matched safely.':': no usable numbered counterpart found in the after snapshot.'));
    else if(next.guid===entry.guid)same++;
    else hits.push('Before item '+entry.item+' / after item '+next.item+': GUID changed.');
  }
  for(const [key,entry] of b.usable)if(!a.usable.has(key))unpaired.push('After item '+entry.item+(a.groups.has(key)?': counterpart cannot be matched safely.':': no usable numbered counterpart found in the before snapshot.'));
  return ['RSS items: '+a.count+' before / '+b.count+' after; bonus/trailer skipped: '+a.excluded+' before / '+b.excluded+' after.',
    'Unchanged matched GUIDs: '+same+'. Changed matched GUIDs: '+hits.length+'.',...hits,...a.issues,...b.issues,...unpaired,...guidMoves(a.usable,b.usable,'item'),
    'Provisional matches assume both exports use unchanged numbering for the same show. Unpaired items do not prove an episode was removed or added.'].join('\n');
}
function windowBox(value,label){
  const pieces=String(value??'').trim().split(/\s*,\s*/);
  need(pieces.length===4&&pieces.every(s=>/^-?\d{1,10}$/.test(s)),label+' needs four integers: xmin,ymin,xmax,ymax.');
  const w=pieces.map(BigInt);
  need(w.every(n=>n>=-2147483648n&&n<=2147483647n)&&w[2]>=w[0]&&w[3]>=w[1],label+' bounds must be ordered, 32-bit signed values.');
  return w;
}
const max=(a,b)=>a>b?a:b, min=(a,b)=>a<b?a:b;
const spans=([x0,y0,x1,y1])=>[max(0n,x1-x0+1n),max(0n,y1-y0+1n)];
const million=1000000n;
function durationMicros(s,msg){
  need(typeof s==='string'&&/^\d{1,12}(?:\.\d{1,6})?$/.test(s),msg);
  const [whole,frac='']=s.split('.');
  return BigInt(whole)*million+BigInt(frac.padEnd(6,'0'));
}
function declaredDuration(value){
  const feed=String(value??'').trim();
  need(/^\d{1,9}(?::[0-5]\d){0,2}$/.test(feed),'RSS duration: enter whole seconds, M:SS or H:MM:SS. Copy the value only, not the XML tag.');
  const duration=feed.split(':').reduce((n,p)=>n*60n+BigInt(p),0n)*million;
  need(duration>0n,'RSS duration must be positive.');
  return duration;
}
function observedDuration(value){
  const raw=String(value??'').trim();
  need(raw.length<=64000,'Use the short FFprobe JSON with just format.duration and optional format.size.');
  let doc;
  try{doc=JSON.parse(raw);}catch{throw new Error('Paste valid FFprobe JSON.');}
  const duration=durationMicros(doc?.format?.duration,'FFprobe must report a quoted format.duration in seconds, with up to six fractional digits. Missing or N/A is inconclusive.');
  need(duration>0n,'FFprobe duration must be positive.');
  return duration;
}
const opmlAddressLabels={ready:'',http:'HTTP address. An HTTPS-only importer may skip this feed.',blank:'xmlUrl is blank.',missing:'xmlUrl is missing.',invalid:'xmlUrl is not an absolute HTTP(S) feed address without credentials or a fragment.'};
const opmlSample='1.1\tready\n1.2\tblank\n1.3\tmissing\n2\tinvalid';
const opmlCorrected='1.1\tready\n1.2\tready\n1.3\tready\n2\tready';
const opmlHttp='1.1\tready\n1.2\thttp\n2\tblank';
function opmlAddressFindings(rows){
  const raw=String(rows??'').trim();
  need(raw&&raw.length<=160000,'Open an OPML file or load the example.');
  const lines=raw==='-'?[]:raw.split(/\r?\n/);
  need(lines.length<=5000,'Check at most 5,000 feed outlines.');
  const seen=new Set(),findings=[],addresses=new Set();
  for(const line of lines){
    const [path,state,extra]=line.split('\t');
    need(extra===undefined&&/^[1-9]\d{0,4}(?:\.[1-9]\d{0,4}){0,31}$/.test(path)&&Object.hasOwn(opmlAddressLabels,state)&&!seen.has(path),
      'Open an OPML file or enter unique position and status rows separated by a tab.');
    seen.add(path);
    if(state!=='blank'&&state!=='missing')addresses.add(path);
    if(state!=='ready')findings.push([path,state]);
  }
  // Miniflux descends into folders only when the current xmlUrl is empty.
  // Check whole path segments, including ancestors separated by folders.
  const nested=[];
  for(const path of addresses){
    for(let i=path.lastIndexOf('.');i>0;i=path.lastIndexOf('.',i-1)){
      if(addresses.has(path.slice(0,i))){
        nested.push([path,'nested_under_feed']);
        break;
      }
    }
  }
  return {count:lines.length,findings,nested};
}
const enclosureDemo=type=>({
  feedSize:'9000',feedType:'audio/mpeg',fileSize:'9000',
  serverType:'HTTP/2 200\nContent-Length: 9000\nContent-Type: '+type
});
const byteDemo=type=>({
  feed:'9000',head:'HTTP/2 200\nContent-Type: audio/mpeg\nContent-Length: 9000',
  range:'HTTP/2 206\nContent-Type: '+type+'\nContent-Range: bytes 0-1/9000\nContent-Length: 2',received:'2'
});
function enclosureExample(input){
  return Object.values(this.quickDemos).some(demo=>Object.entries(demo).every(([key,value])=>
    String(input[key]??'').replace(/\r\n?/g,'\n').trim()===value));
}
globalThis.KitPack=[
  {id:'podcast-rss-episode-art-preflight',title:'Apple Podcasts RSS episode artwork preflight',zh:'Apple Podcasts RSS 单集封面预检',
    desc:'Open the PNG or JPEG actually served as episode artwork. Check square dimensions, the 1400–3000 pixel Apple Podcasts RSS range and declared PNG transparency. No RSS fetching, upload or pixel decode.',
    zhDesc:'打开单集 RSS 实际指向的 PNG 或 JPEG，检查方形、1400–3000 像素及 PNG 透明通道标记。不请求 RSS、不上传、不解码像素。',
    evidence:[appleEpisodeArt,'https://github.com/WP-for-Church/Sermon-Manager/issues/275','https://github.com/mattytap/Mattytap-Sermons/issues/72'],
    fields:[field('capture','Local artwork header readback',JSON.stringify(artworkSample),'area')],
    offlineInvalidFile:'episode-art-file',readLocal:readEpisodeArt,run:episodeArtReport,
    isFictionalRun({capture}){try{return JSON.parse(capture)?.control===true;}catch{return false;}},
    expected:'Artwork header: PNG; 825 × 510 px.\nArtwork is not square.\nAt least one edge is below 1400 px.\nHeader check only. Does not decode pixels, inspect color profiles, fetch the RSS URL, or certify acceptance.'},
  {id:'podcast-opml-feed-url-preflight',title:'Podcast OPML feed URL preflight',zh:'播客 OPML 订阅网址导入预检',
    desc:'Open an OPML export locally and locate feed outlines with missing, blank or unusable xmlUrl values by nested outline position. Folders are not feeds. No feed is contacted.',
    zhDesc:'本地打开 OPML，按嵌套大纲位置标出订阅 URL 缺失、空白或不可用的条目。普通目录不算订阅；不会访问任何订阅源。',
    evidence:['https://opml.org/spec2.opml','https://github.com/AntennaPod/AntennaPod/issues/6896','https://github.com/jubishop/podhaven/pull/835'],
    fields:[field('rows','Extracted outline positions and URL status (no feed addresses)',opmlSample,'area')],
    quickDemos:{opmlBroken:{rows:opmlSample},opmlCorrected:{rows:opmlCorrected},opmlHttp:{rows:opmlHttp}},
    isFictionalRun({rows}){return ['-',opmlSample,opmlCorrected,opmlHttp].includes(String(rows??'').trim().replace(/\r\n/g,'\n'));},
    run({rows}){
      const {count,findings,nested}=opmlAddressFindings(rows);
      const http=findings.filter(([,state])=>state==='http').length;
      return ['Feed outlines checked: '+count+'. Address findings: '+(findings.length-http)+'.',
        ...(!count?['No feed outlines detected. Zero findings does not confirm a subscription was checked. Compare this export with the original subscription list.']:[]),
        ...(http?['Separate HTTP compatibility warnings: '+http+'. Confirm the published HTTPS feed with the provider; do not just change the scheme.']:[]),
        ...(nested.length?['Separate nesting warnings: '+nested.length+'. A reader that stops at a feed may skip these descendants.',
          'Nested outline positions: '+nested.slice(0,20).map(([path])=>path).join(', ')+(nested.length>20?' (first 20; see CSV for all).':'.')]:[]),
        ...findings.slice(0,100).map(([path,state])=>'Outline '+path+': '+opmlAddressLabels[state]),
        ...(findings.length>100?[http?'Showing the first 100 findings and warnings combined. Download the CSV for all positions.':'Showing the first 100 findings. Download the CSV for all positions.']:[]),
        'Positions count outline siblings from 1, including folders. No URLs were fetched.'].join('\n');
    },
    reviewCsv({rows}){
      const {count,findings,nested}=opmlAddressFindings(rows);
      if(!count)return 'outline_position,issue\r\n,no_feed_outlines\r\n';
      // A text prefix keeps the spreadsheet from collapsing outline 1.10 into 1.1.
      return 'outline_position,issue\r\n'+findings.concat(nested).map(([path,state])=>'outline '+path+','+state+'\r\n').join('');
    },
    expected:'Feed outlines checked: 4. Address findings: 3.\nOutline 1.2: xmlUrl is blank.\nOutline 1.3: xmlUrl is missing.\nOutline 2: xmlUrl is not an absolute HTTP(S) feed address without credentials or a fragment.\nPositions count outline siblings from 1, including folders. No URLs were fetched.'},
  {id:'podcast-episode-duration-readback',title:'Podcast episode duration readback',zh:'播客节目 RSS 与音频时长核对',
    desc:'Compare one RSS itunes:duration with FFprobe format.duration from the audio actually delivered. Distinguish a small rounding difference from a stale duration. No uploads or audio requests.',
    zhDesc:'将一集播客的 RSS itunes:duration 与实际交付音频的 FFprobe format.duration 比较，区分舍入差值和疑似过期的时长。不上传文件、不请求音频。',
    evidence:[apple,'https://www.npr.org/rss/podcast.php?id=510289','https://github.com/rubys/feedvalidator/blob/master/src/feedvalidator/validators.py','https://ffmpeg.org/ffprobe.html','https://github.com/Glad-Labs/poindexter/issues/1090'],
    fields:[field('declared','RSS itunes:duration value (seconds, M:SS or H:MM:SS)','12:34'),
      field('observed','Delivered audio JSON: ffprobe -v error -show_entries format=duration,size -of json "DELIVERED_AUDIO"','{"format":{"duration":"748.625000","size":"11978000"}}','area'),
      field('tolerance','Allowed difference in seconds (1 handles whole-second rounding)','1'),
      field('rssBytes','Optional: RSS enclosure length in bytes (requires format.size)','')],
    validateJsonFile:(_key,value)=>observedDuration(value),
    exampleIgnoreFields:['tolerance','rssBytes'],
    normalizeExample:(key,value)=>key==='declared'?declaredDuration(value):key==='observed'?observedDuration(value):value,
    run(v){
      const declared=declaredDuration(v.declared),observed=observedDuration(v.observed);
      const tolerance=durationMicros(String(v.tolerance??'').trim(),'Allowed difference: enter nonnegative seconds with up to six fractional digits.');
      const delta=observed-declared, abs=delta<0n?-delta:delta;
      const show=n=>(n/million)+('.'+String(n%million).padStart(6,'0')).replace(/\.?0+$/,'')+' s';
      const sizeResult=[];
      if(String(v.rssBytes??'').trim()){
        const rssSize=bytes(v.rssBytes,'RSS enclosure length');
        const size=JSON.parse(v.observed).format.size;
        need(typeof size==='string'&&/^\d+$/.test(size),'For byte comparison, include quoted format.size from FFprobe (format=duration,size) or clear the optional RSS length.');
        const actual=bytes(size,'FFprobe format.size'),diff=actual-rssSize;
        sizeResult.push('Enclosure: '+rssSize+' bytes. Delivered file: '+actual+' bytes.',
          diff===0n?'Byte counts match.':'Delivered file is '+(diff<0n?-diff:diff)+(diff===1n||diff===-1n?' byte ':' bytes ')+(diff<0n?'smaller':'larger')+' than RSS length.');
      }
      return ['RSS: '+show(declared),'Delivered audio: '+show(observed),
        delta===0n?'Exact match.':(delta<0n?'Delivered audio is shorter by ':'Delivered audio is longer by ')+show(abs)+'.',
        (abs<=tolerance?'Within':'Outside')+' the selected tolerance ('+show(tolerance)+').',
        ...sizeResult,
        'Compare the same episode and served variant; this does not check seeking, file identity or player duration.'].join('\n');
    },
    expected:'RSS: 754 s\nDelivered audio: 748.625 s\nDelivered audio is shorter by 5.375 s.\nOutside the selected tolerance (1 s).\nCompare the same episode and served variant; this does not check seeking, file identity or player duration.'},
  {id:'podcast-enclosure-file-readback',title:'Podcast enclosure file readback',zh:'播客音频 enclosure 文件复核',
    desc:'Compare RSS enclosure length and media type to the full published file byte count and Content-Type. Use a complete response, not a 206 range or a redirect response. Does not fetch, validate audio, or check the feed URL.',
    zhDesc:'将 RSS enclosure 的字节数和 MIME 类型与实际完整音频文件及 Content-Type 对比。不接受部分响应的字节数，不联网、不验证音频。',
    evidence:[rss+'#ltenclosuregtSubelementOfLtitemgt',apple],
    fields:[field('feedSize','RSS enclosure length (bytes)','4182200'),field('feedType','RSS enclosure type (for example audio/mpeg)','audio/mpeg'),
      field('fileSize','Full published file length (bytes)','4182900'),field('serverType','Published Content-Type or final full GET response headers','audio/mp4; charset=binary','area')],
    quickDemos:{typeDiff:enclosureDemo('audio/mp4'),typeSame:enclosureDemo('audio/mpeg')},
    isFictionalRun:enclosureExample,
    run(v){
      const expected=bytes(v.feedSize,'RSS length'),actual=bytes(v.fileSize,'Full file length');
      const out=[];
      let served=String(v.serverType??'').trim();
      if(/^HTTP\//.test(served)){
        const {status,headers}=capture(served,'Full GET');
        need(status===200&&!headers.has('content-range'),'Use the final full GET 200 headers, not a redirect or partial response.');
        need(!headers.has('content-encoding')||headers.get('content-encoding').toLowerCase()==='identity',
          'Use a response without content encoding. Request identity before comparing bytes.');
        served=headers.get('content-type');
        need(served,'Full GET is missing Content-Type.');
        if(headers.has('content-length')&&bytes(headers.get('content-length'),'GET Content-Length')!==actual)
          out.push('GET Content-Length differs from the measured full file size. Verify the download before changing the feed.');
      }else need(!/[\r\n]/.test(served),'Use a single media type or a complete final GET header block.');
      const a=mediaType(v.feedType,'RSS type',false),b=mediaType(served,'File Content-Type',true);
      if(expected!==actual)out.push('Full file is '+(actual>expected?(actual-expected)+' bytes larger':(expected-actual)+' bytes smaller')+' than RSS length.');
      if(a!==b)out.push('Media type mismatch: RSS '+a+' vs file '+b+'.');
      return out.join('\n')||'Enclosure length and base media type agree with the supplied file readings.';
    },
    expected:'Full file is 700 bytes larger than RSS length.\nMedia type mismatch: RSS audio/mpeg vs file audio/mp4.'},
  {id:'podcast-enclosure-range-handoff',title:'Podcast enclosure HEAD and range check',zh:'播客音频 HEAD 与首段字节复核',
    desc:'For one published episode, compare RSS enclosure length with captured HEAD and bytes=0-1 responses. Spot an ignored range, an inconsistent full length or an incomplete body. Runs locally; paste only the final response headers.',
    zhDesc:'核对一集已发布音频的 RSS 总字节数、HEAD 响应与 bytes=0-1 实测响应。识别范围请求被忽略、总长度不符或响应体不足。仅在本地解析最终响应头，不联网。',
    evidence:[apple,'https://www.rfc-editor.org/rfc/rfc9110.html#section-14','https://github.com/lorenzolewis/tafalado/issues/27','https://github.com/Elicasta/apostolic-guide-web/issues/166'],
    fields:[field('feed','RSS enclosure length (bytes)','4182200'),
      field('head','Final HEAD response headers','HTTP/2 200\ncontent-type: audio/mpeg\ncontent-length: 4182200\naccept-ranges: bytes','area'),
      field('range','Final GET headers or the complete Kit curl output','HTTP/2 206\ncontent-type: audio/mpeg\ncontent-range: bytes 0-1/4182210\ncontent-length: 2','area'),
      field('received','Measured GET body bytes (leave blank with Kit curl output)','2')],
    quickDemos:{rangeDiff:byteDemo('audio/mp4'),rangeSame:byteDemo('audio/mpeg'),
      rangeIgnored:{feed:'300000000',head:'HTTP/2 200\nContent-Length: 300000000\nAccept-Ranges: bytes',
        range:'HTTP/2 200\nContent-Length: 300000000\n\nKIT_BODY_BYTES=0 KIT_CURL_EXIT=63',received:''},
      rangeEmpty:{feed:'9000',head:'HTTP/2 200\nContent-Length: 9000',
        range:'HTTP/2 416\nContent-Range: bytes */0\nContent-Length: 175',received:''}},
    isFictionalRun:enclosureExample,
    run(v){
      const full=bytes(v.feed,'RSS enclosure length'),head=capture(v.head,'HEAD'),{range,body,exit}=rangeCapture(v.range);
      const received=String(v.received??'').trim();
      const length=(s,label)=>{
        need(/^\d{1,15}$/.test(s),label+' must be an integer byte count up to 15 digits.');
        return BigInt(s);
      };
      const out=[];
      const {headers:h,status:hs}=head,{headers:r,status:rs}=range;
      if(hs!==200)out.push('HEAD returned '+hs+' instead of 200.');
      if(rs!==206)out.push(rs===200?'Range GET returned 200: bytes=0-1 was not served as a partial response.':'Range GET returned '+rs+' instead of 206.');
      for(const [name,headers] of [['HEAD',h],['Range GET',r]])
        if(headers.has('content-encoding')&&headers.get('content-encoding').toLowerCase()!=='identity')
          out.push(name+' uses a content encoding; repeat both requests with Accept-Encoding: identity.');
      if(hs===200&&rs===206&&h.has('content-type')&&r.has('content-type')&&
          mediaType(h.get('content-type'),'HEAD Content-Type',true)!==mediaType(r.get('content-type'),'Range GET Content-Type',true))
        out.push('HEAD and range GET report different base media types. Verify the full GET Content-Type for this episode.');
      if(hs===200){
        if(!h.has('content-length'))out.push('HEAD omitted Content-Length; it does not independently confirm the RSS length.');
        else if(length(h.get('content-length'),'HEAD Content-Length')!==full)out.push('HEAD Content-Length does not match RSS enclosure length.');
      }
      if(rs===200){
        if(r.has('content-length')){
          const announced=length(r.get('content-length'),'GET Content-Length');
          out.push('HTTP 200 advertises '+announced+' bytes, not a measured transfer size.');
          if(announced!==full)out.push('GET Content-Length differs from the RSS enclosure length.');
        }
        if(exit===63)out.push('curl exit 63: file size limit exceeded. Keep the cap in place. A zero transfer count does not establish an empty episode.');
      }
      if(rs===416){
        const rejected=/^bytes \*\/(\d{1,15})$/i.exec(r.get('content-range')||'');
        if(!rejected)out.push('No usable bytes */N total in the 416 response. Do not use the error body length as the episode size.');
        else{
          const total=BigInt(rejected[1]);
          out.push('HTTP 416 reports '+total+' bytes for the selected representation. The error body length is separate.');
          if(total!==full)out.push('The 416 total differs from the RSS enclosure length.');
          if(total>0n)out.push('Byte zero exists at this length. Verify the requested range and the final response belong together.');
        }
      }
      if(rs===206){
        need(!exit,'The captured curl run did not finish successfully; capture the range again.');
        const actual=length(body??received,'Measured body size');
        if(body&&received)need(length(received,'Measured body size')===actual,'Manual measured body size disagrees with the curl output. Clear the manual entry to use the capture.');
        const m=/^bytes (\d{1,15})-(\d{1,15})\/(\*|\d{1,15})$/i.exec(r.get('content-range')||'');
        const end=full===1n?0n:1n;
        if(!m)out.push('Range GET needs one satisfied byte Content-Range field.');
        else {
          if(BigInt(m[1])!==0n||BigInt(m[2])!==end)out.push('Range GET did not report the expected byte positions 0–'+end+'.');
          if(m[3]==='*')out.push('Range GET did not disclose the complete length.');
          else if(BigInt(m[3])!==full)out.push('Range GET complete length does not match RSS enclosure length.');
        }
        if(r.has('content-length')&&length(r.get('content-length'),'Range GET Content-Length')!==actual)
          out.push('Range GET Content-Length does not match the measured body size.');
        if(actual!==end+1n)out.push('Range GET body size does not match the expected byte count: '+(end+1n)+'.');
      }
      return out.length?out.join('\n'):'The two captures agree with the RSS length and the requested first-byte interval. This does not test playback or any other episode.';
    },
    expected:'Range GET complete length does not match RSS enclosure length.'},
  {id:'podcast-rss-duplicate-enclosure-urls',title:'Podcast RSS duplicate enclosure URL check',zh:'播客 RSS 重复音频链接检查',
    desc:'Open one local RSS export or paste the enclosure URLs in feed order. Find episodes that declare the exact same audio URL before submission. Results show item numbers, not private URLs.',
    zhDesc:'打开本地 RSS 导出，或按 Feed 顺序粘贴音频链接，定位复用相同 URL 的节目。只输出条目序号，不输出链接，不联网。',
    evidence:[apple,rss+'#ltenclosuregtSubelementOfLtitemgt'],
    fields:[field('src','Decoded enclosure URLs in RSS order (one per line)','https://audio.example/ep-001.mp3\nhttps://audio.example/ep-002.mp3\nhttps://audio.example/ep-001.mp3','area')],
    run:({src})=>enclosureInventory(src),
    reviewCsv:({src})=>enclosureInventory(src,true),
    // The migration guide includes a repaired copy of the same three-item feed.
    isFictionalRun({src}){
      return String(src).trim().replace(/\r\n?/g,'\n')===this.fields[0][2].replace(/ep-001\.mp3$/,'ep-003.mp3');
    },
    expected:'Items read: 3. Exact repeated URL groups: 1.\nSame URL: items 1, 3.\nMatches use exact URL text; redirects and audio contents were not checked.'},
  {id:enclosureHealthId,title:'Podcast RSS missing enclosure attributes check',zh:'播客 RSS 音频 enclosure 缺失字段检查',
    desc:'Find episodes missing enclosure URL, byte length or MIME type, or declaring more than one enclosure. Open a saved RSS locally and export item positions and codes, not source values.',
    zhDesc:'打开本地播客 RSS，定位缺少音频地址、字节数、MIME 类型或拥有多条 enclosure 的节目；报告仅含条目位置和代码。',
    evidence:[apple,rss+'#ltenclosuregtSubelementOfLtitemgt'],
    fields:[field('src','Local item-status projection',enclosureHealthDemo,'area')],
    projectEnclosure:enclosureDeclaration,projectItems,
    markExampleFeed(rows){return isEnclosureCase(rows+caseSuffix)?rows+caseSuffix:rows;},
    quickDemos:Object.fromEntries(Object.entries(enclosureCases).map(([name,rows])=>[name,{src:rows+caseSuffix}])),
    isFictionalRun:({src})=>isEnclosureCase(String(src).replace(/\r\n?/g,'\n').trimEnd()),
    markEnclosureLab:rows=>(rows+'\n#kit-fictional-migration'===enclosureLab?enclosureLab:rows),
    normalizeExample:(_key,value)=>value===enclosureLab?enclosureHealthDemo:value,
    run({src}){
      const {count,issues}=enclosureHealth(src);
      return ['RSS items checked: '+count+'. Findings: '+issues.length+'.',
        ...issues.slice(0,100).map(([item,code])=>'Item '+item+': '+code+'.'),
        ...(issues.length>100?['First 100 findings shown. Download the CSV for all findings.']:[]),
        'Declaration check only. Does not inspect or fetch audio.'].join('\n');
    },
    reviewCsv({src}){return 'item,finding\r\n'+enclosureHealth(src).issues.map(row=>row.join(',')+'\r\n').join('');},
    expected:'RSS items checked: 4. Findings: 4.\nItem 2: enclosure_missing.\nItem 3: length_invalid.\nItem 3: type_missing.\nItem 4: enclosure_multiple.\nDeclaration check only. Does not inspect or fetch audio.'},
  {id:'podcast-feed-move-301-check',title:'Podcast RSS migration 301 and new-feed-url check',zh:'播客 RSS 迁站 301 与新 Feed 地址核对',
    desc:'Check whether the old podcast RSS first GET returns 301 to the intended feed and the new feed declares the same iTunes new-feed-url. Reads your saved evidence locally, without making requests.',
    zhDesc:'离线核对旧 RSS 的首个 GET 是否 301 到目标地址，以及新 RSS 的 itunes:new-feed-url 是否一致；不主动访问网址。',
    evidence:[feedMoveSource,'https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.2'],
    fields:[field('old','Old feed URL',feedMoveOld),field('expected','Intended new feed URL',feedMoveTarget),
      field('head','Headers from the first old feed GET',feedMoveDemoHead,'area'),
      field('tag','New feed new-feed-url (XML text value)',feedMoveTarget)],
    normalizeExample:(key,value)=>value===feedMoveLab[key]?feedMoveDemo[key]:value,
    quickDemos:feedMoveCases,
    isFictionalRun(input){
      return Object.values(feedMoveCases).some(pair=>Object.entries(pair).every(([key,value])=>
        String(input[key]).replace(/\r\n?/g,'\n').trim()===value));
    },
    run:feedMoveReport,
    expected:'Old GET status: HTTP 301.\nLocation: does not match the intended new feed.\nNew feed tag: matches the intended new feed.\nLocation difference: path.\nSaved evidence only. Does not verify the served new feed, listener uptake, or the four-week retention period.'},
  {id:'podcast-feed-guid-continuity',title:'Podcast migration GUID continuity',zh:'播客迁移节目 GUID 连续性核对',
    desc:'Compare old and new podcast GUIDs. Open two RSS exports for the same serial show if its numbering stayed unchanged, or paste independently matched episode keys. Reports positions, not GUID values.',
    zhDesc:'本地打开同一连载节目两份季号和集号未改的 RSS，或粘贴人工对齐的键；报告节目 GUID 变动与原始位置，不输出标识值。',
    evidence:[apple,rss],
    fields:[field('before','Before migration: episode_key TAB guid',guidTSV.before,'area'),
      field('after','After migration: same episode keys and decoded GUIDs',guidTSV.after,'area')],
    normalizeExample:(side,value)=>guidExample(side,value)?guidTSV[side]:value,
    isFictionalRun({before,after}){
      const demo=text=>/^episode_key\tguid\nE[12]\ttag:[ab]\nE[12]\ttag:[ab]$/.test(String(text).trim().replace(/\r\n?/g,'\n'));
      return demo(before)&&demo(after);
    },
    run({before,after}){
      if(isGuidSnapshot(before)||isGuidSnapshot(after))return compareSerialGuids(before,after);
      const a=rows(before,'Before'),b=rows(after,'After'),out=[...a.out,...b.out];
      let same=0;
      for(const [key,entry] of a.found){
        const current=b.found.get(key);
        if(!current)out.push('Before line '+entry.row+': episode key is absent after migration.');
        else if(current.guid!==entry.guid)out.push('Before line '+entry.row+' / after line '+current.row+': GUID changed.');
        else same++;
      }
      for(const [key,current] of b.found)if(!a.found.has(key))out.push('After line '+current.row+': new episode key, no previous GUID to compare.');
      return ['Unchanged matched GUIDs: '+same+'.',...out,...guidMoves(a.found,b.found,'row')].join('\n');
    },
    expected:'Unchanged matched GUIDs: 1.\nBefore line 3 / after line 2: GUID changed.\nBefore line 4: episode key is absent after migration.\nAfter line 4: new episode key, no previous GUID to compare.'},
  {id:'openexr-display-data-window-check',title:'OpenEXR display and data window check',zh:'OpenEXR 显示及数据窗口交接',
    desc:'Open an EXR header locally or paste displayWindow and dataWindow bounds. Find missing edges and overscan in pixels, even when the two sizes match.',
    zhDesc:'本地读取 EXR 文件头或输入显示窗口和数据窗口坐标。即使宽高相同，也能按边核对缺失像素和视野外区域。',
    evidence:['https://openexr.com/en/latest/TechnicalIntroduction.html'],
    quickDemos:{
      widerGap:{display:'0,0,9,9',data:'-3,0,8,9'},
      widerFull:{display:'0,0,9,9',data:'-3,0,9,9'},
      shifted:{display:'1,1,400,300',data:'0,0,399,299'},
      corner:{display:'399,299,499,399',data:'0,0,399,299'},
      disjoint:{display:'400,0,599,299',data:'0,0,399,299'}
    },
    isFictionalRun({display,data}){
      return Object.values(this.quickDemos).some(x=>x.display===display&&x.data===data);
    },
    fields:[field('display','displayWindow: xmin,ymin,xmax,ymax','0,0,1919,1079'),field('data','dataWindow: xmin,ymin,xmax,ymax','-10,0,1909,1079')],
    run(v){
      const a=windowBox(v.display,'displayWindow'),b=windowBox(v.data,'dataWindow');
      const [w,h]=spans(a),[dw,dh]=spans(b);
      const shared=[max(a[0],b[0]),max(a[1],b[1]),min(a[2],b[2]),min(a[3],b[3])];
      const [iw,ih]=spans(shared);
      const intersection=iw*ih;
      const edges=(outer,inner)=>['left','top','right','bottom'].map((label,i)=>
        label+' '+max(0n,i<2?inner[i]-outer[i]:outer[i]-inner[i])).join(', ');
      return 'Display window: '+w+' × '+h+' px.\nData window: '+dw+' × '+dh+
        ' px.\nDisplay pixels outside data window: '+(w*h-intersection)+
        '.\nData pixels outside display window: '+(dw*dh-intersection)+'.'+
        (intersection===0n?'\nNo shared pixels.':'\nShared pixels: '+intersection+' ('+iw+' × '+ih+'). Inclusive bounds: '+shared.join(',')+'.\nMissing display edges (px): '+edges(a,b)+'.\nData beyond display (px): '+edges(b,a)+'.'+
          (dw>w&&iw<w?'\nWider data still misses '+(w-iw)+' display column(s). Compare the inclusive x bounds.':'')+
          (dh>h&&ih<h?'\nTaller data still misses '+(h-ih)+' display row(s). Compare the inclusive y bounds.':''));
    },
    expected:'Display window: 1920 × 1080 px.\nData window: 1920 × 1080 px.\nDisplay pixels outside data window: 10800.\nData pixels outside display window: 10800.\nShared pixels: 2062800 (1910 × 1080). Inclusive bounds: 0,0,1909,1079.\nMissing display edges (px): left 0, top 0, right 10, bottom 0.\nData beyond display (px): left 10, top 0, right 0, bottom 0.'}
];
})();
