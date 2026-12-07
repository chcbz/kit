'use strict';
(()=>{
 const el=id=>document.getElementById(id),run=el('tool-run'),demo=el('tool-example'),state=new Map();
 if(!run||!demo||!globalThis.KitWavRiff)return;
 const busy=()=>{run.disabled=[...state.values()].some(item=>item.pending);};
 function reset(){
  state.clear();
  for(const key of ['baseline','delivered'])el('bwf-'+key+'-status').textContent='';
  busy();
 }
 for(const id of ['tool-example','tool-clear-example','tool-quick-example'])el(id)?.addEventListener('click',reset);
 for(const key of ['baseline','delivered']){
  const picker=el('bwf-'+key+'-file'),field=el('f-'+key),status=el('bwf-'+key+'-status');
  picker.addEventListener('change',async()=>{
   const file=picker.files?.[0];if(!file)return;
   const item={pending:true};state.set(key,item);
   const stale=()=>state.get(key)!==item;
   picker.value='';field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));
   busy();status.textContent='Reading local WAV headers…';
   try{
    const {result,format,bext}=await globalThis.KitWavRiff.read(file,stale,'bwf');
    if(stale())return;
    if(result.flags.length||!format)throw Error('Expected a complete classic WAV with a unique format chunk, data chunk and at most one complete supported bext chunk.');
    const rate=format.rate,time=bext?.time??null,position=bext?.position??null;
    const example=file.size===660&&(
     rate===48000&&time==='172800000'&&position==='before data'&&file.name==='fictional-original.wav'||
     rate===44100&&file.name==='fictional-raw-rate-change.wav'&&time==='172800000'&&position==='after data'||
     rate===44100&&file.name==='fictional-rescaled.wav'&&time==='158760000'&&position==='before data');
    field.value=JSON.stringify({rate,time,position,example});
    field.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent='Local headers loaded. Select Run after choosing both files.';
   }catch(e){if(!stale())status.textContent=e.message;}
   finally{if(!stale()){item.pending=false;busy();}}
  });
  picker.disabled=false;
 }
})();
