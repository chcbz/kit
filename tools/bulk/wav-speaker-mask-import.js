'use strict';
(()=>{
 const e=id=>document.getElementById(id),picker=e('wav-speaker-file'),status=e('wav-speaker-status');
 const channels=e('f-channels'),mask=e('f-mask'),run=e('tool-run'),plan=e('f-plan'),example=e('tool-example');
 if(!picker||!status||!channels||!mask||!run||!plan||!example||!globalThis.KitWavRiff)return;
 let version=0;
 const cancel=()=>{version++;run.disabled=false;status.textContent='';};
 for(const field of [channels,mask,plan])field.addEventListener('input',cancel);
 example.addEventListener('click',cancel);
 picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];if(!file)return;
  picker.value='';channels.value='';mask.value='';channels.dispatchEvent(new Event('input',{bubbles:true}));
  const current=version,stale=()=>current!==version;
  run.disabled=true;status.textContent='Reading the local speaker mask…';
  try{
   const {result,format}=await globalThis.KitWavRiff.read(file,stale,'speaker');
   if(stale())return;
   if(result.flags.length)throw Error('WAV structure needs review before using its speaker mask.');
   if(!format)throw Error('Expected exactly one extensible PCM or float format declaration before data.');
   channels.value=String(format.channels);
   mask.value='0x'+format.mask.toString(16).padStart(8,'0');
   channels.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent='Local '+format.sampleFormat+' header loaded. Select Run to compare.';
  }catch(error){if(!stale())status.textContent=error.message;}
  finally{if(!stale())run.disabled=false;}
 });
 picker.disabled=false;
})();
