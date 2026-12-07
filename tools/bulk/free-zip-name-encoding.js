(() => {
'use strict';
const bit=0x800,limit=1000;
const demoName='kit-fictional-café.txt';
const labels={
  utf8_flag_mismatch:'local and central UTF-8 flags disagree',
  name_bytes_mismatch:'local and central filename bytes differ',
  invalid_flagged_utf8:'a filename marked UTF-8 contains invalid UTF-8 bytes',
  unmarked_utf8_candidate:'non-ASCII bytes are valid UTF-8 but unmarked; confirm the expected encoding',
  unmarked_legacy_bytes:'non-ASCII bytes are not valid UTF-8 and have no UTF-8 flag; confirm the legacy encoding'
};
const caveat='Filename metadata only. No encoding is inferred, extra fields interpreted, or file content extracted.';
const demo={entries:1,issues:[[1,'unmarked_utf8_candidate']],fictional:true};
const requireZip=(ok,message='ZIP filename headers are missing or outside the supported bounds.')=>{if(!ok)throw Error(message);};
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
async function readLocal(file,canceled=()=>false){
  const size=file.size;
  async function read(start,count){
    requireZip(!canceled(),'Local read canceled.');
    requireZip(Number.isSafeInteger(start)&&start>=0&&count>=0&&start+count<=size);
    const bytes=new Uint8Array(await file.slice(start,start+count).arrayBuffer());
    requireZip(!canceled(),'Local read canceled.');requireZip(bytes.length===count);
    return bytes;
  }
  const base=Math.max(0,size-65557),tail=view(await read(base,size-base));
  let end=-1;
  for(let p=tail.byteLength-22;p>=0;p--)
    if(tail.getUint32(p,true)===0x06054b50&&p+22+tail.getUint16(p+20,true)===tail.byteLength){end=p;break;}
  requireZip(end>=0,'No ordinary ZIP end record found.');
  const count=tail.getUint16(end+10,true),length=tail.getUint32(end+12,true),start=tail.getUint32(end+16,true);
  requireZip(!tail.getUint16(end+4,true)&&!tail.getUint16(end+6,true)&&tail.getUint16(end+8,true)===count&&
    count<=limit&&length<=1048576&&start<0xffffffff&&start+length===base+end,
    'Use an ordinary single-disk non-ZIP64 archive with at most 1,000 directory entries and 1 MiB of central metadata.');

  const directory=await read(start,length),d=view(directory),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  const decoded=bytes=>{try{return decoder.decode(bytes);}catch{return null;}};
  const issues=[];
  let at=0,fictional=count===1;
  for(let row=1;row<=count;row++){
    requireZip(at+46<=length&&d.getUint32(at,true)===0x02014b50&&d.getUint16(at+34,true)===0);
    const centralSize=d.getUint16(at+28,true),offset=d.getUint32(at+42,true),next=at+46+centralSize+d.getUint16(at+30,true)+d.getUint16(at+32,true);
    requireZip(centralSize>0&&next<=length&&offset+30<=start);
    const central=directory.subarray(at+46,at+46+centralSize);
    const header=view(await read(offset,30));
    requireZip(header.getUint32(0,true)===0x04034b50);
    const localSize=header.getUint16(26,true);
    requireZip(localSize>0&&offset+30+localSize+header.getUint16(28,true)<=start);
    const local=await read(offset+30,localSize);
    const localFlag=Boolean(header.getUint16(6,true)&bit),centralFlag=Boolean(d.getUint16(at+8,true)&bit);
    const sameName=local.length===central.length&&local.every((byte,i)=>byte===central[i]);
    const text=decoded(central),localText=sameName?text:decoded(local);
    const issue=code=>issues.push([row,code]);
    if(localFlag!==centralFlag)issue('utf8_flag_mismatch');
    if(!sameName)issue('name_bytes_mismatch');
    if((localFlag&&localText===null)||(centralFlag&&text===null))issue('invalid_flagged_utf8');
    if(!localFlag&&!centralFlag&&sameName&&central.some(byte=>byte>=0x80))
      issue(text===null?'unmarked_legacy_bytes':'unmarked_utf8_candidate');
    fictional=fictional&&sameName&&localFlag===centralFlag&&text===demoName;
    at=next;
  }
  requireZip(at===length);
  return JSON.stringify({entries:count,issues,fictional});
}
function result(raw){
  let data;try{data=JSON.parse(raw);}catch{throw Error('Open an ordinary local ZIP, or load the fictional example first.');}
  if(!Number.isInteger(data?.entries)||data.entries<0||data.entries>limit||!Array.isArray(data.issues)||data.issues.length>limit*3||
    data.issues.some(row=>!Array.isArray(row)||row.length!==2||!Number.isInteger(row[0])||row[0]<1||row[0]>data.entries||!Object.hasOwn(labels,row[1])))
    throw Error('Unsupported filename metadata report.');
  return data;
}
globalThis.KitPack=[{
  id:'zip-filename-utf8-flag-review',title:'ZIP filename UTF-8 flag check',zh:'ZIP 文件名 UTF-8 标志核对',
  desc:'Open an ordinary ZIP locally and compare filename bytes and UTF-8 flags in its local and central headers. Spot non-ASCII names without a declared encoding.',
  zhDesc:'本地打开普通 ZIP，核对本地文件头与中央目录的文件名字节及 UTF-8 标志，区分未声明编码和声明错误。',
  evidence:['https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT','https://github.com/mozilla/send/issues/1432','https://github.com/libarchive/libarchive/issues/1281'],
  fields:[['capture','Local filename metadata',JSON.stringify(demo),'area']],demoName,readLocal,
  isFictionalRun:({capture})=>result(capture).fictional===true,
  run({capture}){
    const {entries,issues}=result(capture);
    return ['Central directory entries reviewed: '+entries+'.','Findings: '+issues.length+'.',
      ...issues.slice(0,80).map(([i,code])=>'Entry '+i+': '+labels[code]+'.'),
      ...(issues.length>80?['Showing the first 80 findings. Download the CSV for all positions.']:[]),caveat].join('\n');
  },
  reviewCsv({capture}){return ['entry,issue',...result(capture).issues.map(row=>row.join(','))].join('\r\n')+'\r\n';},
  expected:'Central directory entries reviewed: 1.\nFindings: 1.\nEntry 1: non-ASCII bytes are valid UTF-8 but unmarked; confirm the expected encoding.\n'+caveat
}];
})();
