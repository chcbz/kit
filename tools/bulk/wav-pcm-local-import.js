'use strict';
(() => {
 const el=id=>document.getElementById(id),picker=el('wav-pcm-local-file'),run=el('tool-run'),status=el('wav-pcm-local-status');
 const inputs=['channels','rate','bits','align','byteRate','dataBytes'].map(f=>el('f-'+f));
 if(!picker||!run||!status||inputs.some(e=>!e)||!globalThis.KitWavRiff||run.disabled)return;
 let seq=0;
 function supersede(){seq++;run.disabled=false;status.textContent='';}
 el('tool-example').addEventListener('click',supersede);
 inputs.forEach(e=>e.addEventListener('input',supersede));
 picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];if(!file)return;
  picker.value='';const attempt=++seq,stale=()=>seq!==attempt;
  run.disabled=true;status.textContent='Reading WAV structure locally…';
  try{
   const {result,format}=await globalThis.KitWavRiff.read(file,stale,true);
   if(stale())return;
   if(result.flags.length)throw Error('Size or chunk structure needs review first; use the WAV RIFF and data length check.');
   if(!format)throw Error('Expected one plain integer PCM fmt chunk before data (8, 16, 24 or 32 bits).');
   const values={...format,dataBytes:result.data};
   inputs.forEach(e=>{e.value=String(values[e.dataset.field]);});
   inputs[0].dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent='Local PCM fields loaded. Select Run to check the arithmetic.';
  }catch(error){if(!stale())status.textContent=error.message+' Previous fields were kept.';}
  finally{if(!stale())run.disabled=false;}
 });
 picker.disabled=false;
})();
