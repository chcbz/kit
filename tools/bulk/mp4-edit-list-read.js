'use strict';
// Bounded ISO BMFF metadata walk. Never follows sample offsets or reads mdat payload.
globalThis.KitMp4EditList=async function(file,canceled=()=>false){
 const need=(condition,message)=>{if(!condition)throw Error(message);};
 const check=()=>need(!canceled(),'The selected input changed.');
 need(Number.isSafeInteger(file.size)&&file.size>=8,'Choose an MP4 or MOV with complete box headers.');
 async function read(at,n){
  check();
  need(Number.isSafeInteger(at)&&at>=0&&n>=0&&at+n<=file.size,'Incomplete MP4 metadata.');
  const bytes=await file.slice(at,at+n).arrayBuffer();check();
  need(bytes.byteLength===n,'Incomplete MP4 metadata.');
  return new DataView(bytes);
 }
 const four=(v,o)=>String.fromCharCode(...[0,1,2,3].map(i=>v.getUint8(o+i)));
 let walked=0;
 async function boxes({start,end,top=false}){
  const out=[];
  for(let at=start;at<end;){
   need(++walked<=512,'More than 512 box headers; no partial report.');
   need(end-at>=8,'Incomplete box header inside its parent.');
   const head=await read(at,8),type=four(head,4),short=head.getUint32(0);
   const width=short===1?16:8;
   need(end-at>=width,'Incomplete extended box header.');
   const size=short===1?(await read(at+8,8)).getBigUint64(0):short===0&&top?BigInt(end-at):BigInt(short);
   need(size>=BigInt(width+(type==='uuid'?16:0))&&size<=BigInt(end-at),'Box length is outside its parent.');
   const next=at+Number(size);
   out.push({type,start:at+width,end:next});at=next;
  }
  return out;
 }
 function one(rows,type,optional=false){
  const found=rows.filter(box=>box.type===type);
  need(found.length===1||optional&&found.length===0,'Expected one '+type+' box at its proper level.');
  return found[0];
 }
 function payload(box,count){
  need(box.end-box.start>=count,'Incomplete '+box.type+' fields.');
  return read(box.start,count);
 }
 async function clockOrId(box){
  const version=(await payload(box,4)).getUint8(0);
  need(version===0||version===1,'Unsupported '+box.type+' version.');
  const offset=version===1?20:12;
  need(box.end-box.start>=offset+4,'Incomplete '+box.type+' field.');
  const result=(await read(box.start+offset,4)).getUint32(0);
  need(result>0,'Invalid zero field in '+box.type+'.');
  return result;
 }
 const top=await boxes({start:0,end:file.size,top:true});
 const movieChildren=await boxes(one(top,'moov')),movie=await clockOrId(one(movieChildren,'mvhd'));
 const trackBoxes=movieChildren.filter(b=>b.type==='trak'),ids=new Set(),tracks=[],byId=new Map();
 need(trackBoxes.length>0&&trackBoxes.length<=32,'Use a movie with 1–32 tracks.');
 for(const trackBox of trackBoxes){
  const children=await boxes(trackBox),id=await clockOrId(one(children,'tkhd'));
  need(!ids.has(id),'Duplicate track ID; cannot select reliably.');ids.add(id);
  const subs=await boxes(one(children,'mdia'));
  const type=four(await payload(one(subs,'hdlr'),12),8);
  const kind=type==='vide'?'video':type==='soun'?'audio':'other';
  const edit=one(children,'edts',true);
  tracks.push({id,kind});byId.set(id,{subs,list:edit?one(await boxes(edit),'elst',true):null});
 }
 return {tracks,async select(trackId){
  check();
  need(byId.has(trackId),'Choose a track from this movie.');
  const {subs,list}=byId.get(trackId);
  const media=await clockOrId(one(subs,'mdhd'));
  need(list,'This track has no edit list. No gap is assumed.');
  const h=await payload(list,8),version=h.getUint8(0),count=h.getUint32(4);
  need((version===0||version===1)&&!(h.getUint32(0)&0xffffff),'Unsupported elst version or flags.');
  const rowBytes=version===1?20:12;
  need(count>=1&&count<=500&&list.end-list.start===8+count*rowBytes,'Use an edit list with 1–500 complete entries and an exact byte length.');
  const data=await read(list.start+8,count*rowBytes),rows=['segment_duration\tmedia_time\tmedia_rate'];
  for(let i=0;i<count;i++){
   const p=i*rowBytes,d=version?data.getBigUint64(p):BigInt(data.getUint32(p));
   const t=version?data.getBigInt64(p+8):BigInt(data.getInt32(p+4));
   const rate=data.getUint32(p+rowBytes-4);
   need(t>=-1n,'Edit '+(i+1)+': unsupported negative media time.');
   need(rate===0x00010000,'Edit '+(i+1)+': non-unit media rate; no gap report.');
   rows.push(d+'\t'+t+'\t0x00010000');
  }
  return {movie:String(movie),media:String(media),entries:rows.join('\n')};
 }};
};
