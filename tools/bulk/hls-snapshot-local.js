'use strict';
(()=>{
 const fail=message=>{throw Error(message);};
 function parse(text){
  const lines=text.split(/\r\n?|\n/);
  if(text.length>160000||lines.shift()!=='#EXTM3U'||lines.length>8000)fail('Choose a UTF-8 media playlist with #EXTM3U and up to 8,000 content lines.');
  const meta=new Map(),segments=[];
  let duration=null,date=null,tags=0;
  for(const line of lines){
   if(!line.trim())continue;
   if(/^#EXT-X-(?:STREAM-INF|I-FRAME|MEDIA:|SESSION-|PLAYLIST-TYPE|ENDLIST|BYTERANGE|PART|PRELOAD-HINT|SKIP|GAP|DEFINE)/.test(line))
    fail('Use a regular live media snapshot without ENDLIST, EVENT, byte ranges, gaps, variables or partial segments.');
   const match=/^#EXT-X-(TARGETDURATION|MEDIA-SEQUENCE|DISCONTINUITY-SEQUENCE):(\d{1,20})$/.exec(line);
   if(match){
    const [,key,value]=match;
    if(meta.has(key)||segments.length||duration||tags||BigInt(value)>18446744073709551615n)fail('Expected a single in-range '+key+' in the header.');
    meta.set(key,value);continue;
   }
   if(line==='#EXT-X-DISCONTINUITY'){tags++;continue;}
   if(line.startsWith('#EXT-X-PROGRAM-DATE-TIME:')){
    if(date!==null||line.length>80)fail('Expected one date per marked segment.');
    date=line.split(':').slice(1).join(':');
    if(!date)fail('Missing program date.');continue;
   }
   if(line.startsWith('#EXTINF')){
    const m=/^#EXTINF:(\d{1,10}(?:\.\d{1,6})?),/.exec(line);
    if(!m||duration!==null||Number(m[1])<=0)fail('Each segment needs one positive EXTINF with a comma.');
    duration=m[1];continue;
   }
   if(/^#EXT-X-(?:TARGETDURATION|MEDIA-SEQUENCE|DISCONTINUITY|PROGRAM-DATE-TIME)/.test(line))fail('Malformed HLS tag.');
   if(line.startsWith('#'))continue;
   if(duration===null||/\s/.test(line)||segments.length>=1000)fail('Use at most 1,000 complete EXTINF and URI pairs.');
   segments.push({uri:line,duration,tags,date});date=null;duration=null;
  }
  const target=meta.get('TARGETDURATION');
  if(!target||!BigInt(target)||!segments.length||date!==null||duration!==null||segments.at(-1).tags!==tags)
   fail('Expected TARGETDURATION and complete segments, with no dangling tags.');
  return {target,seq:meta.get('MEDIA-SEQUENCE')??'0',base:meta.get('DISCONTINUITY-SEQUENCE')??'0',segments};
 }
 function fields(mode,a,b){
  const x=a.segments;
  if(mode==='window')return {target:a.target,durations:x.map(s=>s.duration).join('\n')};
  if(mode==='clock'){
   const marks=x.filter(s=>s.date!==null);
   if(marks.length<2||marks[0].tags!==marks.at(-1).tags)fail('Need two or more explicit timestamps without a discontinuity between the first and last.');
   return {first:marks[0].date,second:marks.at(-1).date,elapsed:''};
  }
  const y=b.segments;
  for(const list of [x,y])if(new Set(list.map(s=>s.uri)).size!==list.length)fail('Repeated URI. Pair segments independently and enter values manually.');
  const removed=x.findIndex(s=>s.uri===y[0].uri);
  if(removed<0||x.length-removed>y.length||!x.slice(removed).every((s,i)=>s.uri===y[i].uri))
   fail('No exact suffix-to-prefix overlap. Check snapshot order, URI changes and variant identity.');
  if(mode==='sequence')return {before:a.seq,removed:String(removed),after:b.seq};
  return {baseA:a.base,tagsA:String(x[removed].tags),baseB:b.base,tagsB:String(y[0].tags)};
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={parse,fields};return;}
 const el=id=>document.getElementById(id),picker=el('snapshot-a'),other=el('snapshot-b'),status=el('snapshot-status'),run=el('tool-run');
 if(!picker||!status||!run||run.disabled)return;
 const mode=picker.dataset.mode;
 const controls=[...el('tool-form').querySelectorAll('[data-field]')];
 const pickers=other?[picker,other]:[picker];
 let serial=0;
 function cancel(){serial++;status.textContent='';run.disabled=false;for(const p of pickers)p.value='';}
 for(const field of controls)field.addEventListener('input',e=>{if(e.isTrusted)cancel();});
 for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',cancel);
 async function load(file){
  if(file.size>640000)fail('Choose a playlist up to 640,000 bytes.');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  return parse(text);
 }
 async function update(){
  const token=++serial;
  for(const c of controls){c.value='';c.dispatchEvent(new Event('input',{bubbles:true}));}
  run.disabled=false;
  if(pickers.some(p=>!p.files.length)){status.textContent='Choose both snapshots in time order.';return;}
  status.textContent='Reading locally…';run.disabled=true;
  try{
   const data=await Promise.all(pickers.map(p=>load(p.files[0])));
   if(token!==serial)return;
   const values=fields(mode,...data);
   for(const c of controls)c.value=values[c.dataset.field];
   status.textContent=mode==='clock'?'First and last explicit anchors loaded. Enter independent elapsed seconds.':
     other?'Aligned on the first URI in B. Verify the same content and variant before running.':'Durations loaded in playlist order. Select Run.';
  }catch(e){if(token===serial)status.textContent=e.message;}
  finally{if(token===serial)run.disabled=false;}
 }
 for(const p of pickers){p.disabled=false;p.addEventListener('change',update);}
})();
