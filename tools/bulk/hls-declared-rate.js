'use strict';
(()=>{
 function rates(text){
  const lines=text.split(/\r\n?|\n/),out=[];
  if(lines[0]!=='#EXTM3U'||text.length>160000||lines.length>8001)throw Error('Choose a multivariant #EXTM3U file up to 160,000 characters and 8,000 content lines.');
  for(const [i,line] of lines.entries()){
   if(/^#EXT(?:INF:|-X-(?:TARGETDURATION|PART|SKIP):)/.test(line))throw Error('Use a multivariant playlist, not a media playlist.');
   if(!line.startsWith('#EXT-X-STREAM-INF:'))continue;
   if(!/^[^#\s]\S*$/.test(lines[i+1]||''))throw Error('Missing variant URI after line '+(i+1)+'.');
   const values=new Map();
   let rest=line.slice(18);
   while(rest){
    const m=/^([A-Z0-9-]+)=("[^"]*"|[^,"\s]+)(,|$)/.exec(rest);
    if(!m||values.has(m[1])||m[3]&&m[0].length===rest.length)throw Error('Malformed or repeated attribute on line '+(i+1)+'.');
    values.set(m[1],m[2]);rest=rest.slice(m[0].length);
   }
   for(const key of ['BANDWIDTH','AVERAGE-BANDWIDTH']){
    if(key==='AVERAGE-BANDWIDTH'&&!values.has(key))continue;
    const value=values.get(key);
    if(!/^\d{1,20}$/.test(value)||!BigInt(value)||BigInt(value)>18446744073709551615n)
     throw Error('Expected a positive '+key+' on line '+(i+1)+'.');
    out.push({line:i+1,key,value});
   }
   if(out.length>1000)throw Error('Choose a smaller file with up to 1,000 declarations.');
  }
  if(!out.length)throw Error('No EXT-X-STREAM-INF declarations found.');
  return out;
 }
 if(typeof module!=='undefined'&&module.exports){module.exports=rates;return;}
 const el=id=>document.getElementById(id),file=el('rate-file'),pick=el('rate-choice'),status=el('rate-read');
 const input=el('f-declared'),groups=el('f-groups'),run=el('tool-run');
 if(!file||!pick||!input||!groups||!run||run.disabled)return;
 let serial=0;
 const set=(field,value)=>{field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));};
 function reset(){
  serial++;file.value='';pick.replaceChildren(new Option('Choose a line and rate',''));
  pick.disabled=true;status.textContent='';run.disabled=false;
 }
 for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',reset);
 input.addEventListener('input',e=>{if(e.isTrusted)reset();});
 pick.addEventListener('change',()=>{
  set(input,pick.value);set(groups,'');
  status.textContent=pick.value?'Enter independent measurements for this selection. Switching clears previous measurements.':'Choose a declaration.';
 });
 file.addEventListener('change',async()=>{
  const item=file.files[0];if(!item)return;
  reset();const ticket=serial;
  set(input,'');set(groups,'');run.disabled=true;
  try{
   if(item.size>640000)throw Error('Choose a playlist up to 640,000 bytes.');
   const data=await item.arrayBuffer();if(serial!==ticket)return;
   const list=rates(new TextDecoder('utf-8',{fatal:true}).decode(data));
   for(const r of list)pick.add(new Option('Line '+r.line+' · '+r.key+' · '+r.value,r.value));
   pick.disabled=false;status.textContent=list.length+' declarations found. Select one below.';
  }catch(e){if(ticket===serial)status.textContent=e.message;}
  finally{if(ticket===serial)run.disabled=false;}
 });
 reset();file.disabled=false;
})();
