'use strict';
(() => {
 const el=id=>document.getElementById(id);
 const picker=el('edit-list-movie-file'),chooser=el('edit-list-track'),status=el('edit-list-local-status');
 const fields=['movie','media','entries'].map(key=>el('f-'+key));
 if(!picker||!chooser||!status||fields.some(f=>!f)||!globalThis.KitMp4EditList||el('tool-run').disabled)return;
 let index,epoch=0,step=0,applying=false;
 function fill(values={}){
  applying=true;
  try{
   fields.forEach(field=>{field.value=values[field.dataset.field]??'';});
   fields[2].dispatchEvent(new Event('input',{bubbles:true}));
  }finally{applying=false;}
 }
 function reset(){
  ++epoch;++step;index=undefined;
  chooser.replaceChildren(new Option('Choose a track',''));chooser.disabled=true;
  status.textContent='';
 }
 async function selected(){
  const request=++step;
  fill();
  if(!index||!chooser.value){status.textContent='Choose one track. No report has been carried over.';return;}
  status.textContent='Reading the selected track’s edit list locally…';
  try{
   const result=await index.select(Number(chooser.value));
   if(step!==request)return;
   fill(result);
   status.textContent='Track '+chooser.value+' loaded locally. Select Run to check the declaration.';
  }catch(error){if(step===request)status.textContent=error.message;}
 }
 fields.forEach(field=>field.addEventListener('input',()=>{if(!applying)reset();}));
 picker.closest('main').addEventListener('kit:example-loaded',reset);
 el('tool-clear-example').addEventListener('click',reset);
 el('edit-list-tsv').addEventListener('change',reset);
 chooser.addEventListener('change',selected);
 picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];if(!file)return;
  picker.value='';reset();fill();
  const request=epoch;status.textContent='Reading track headers locally…';
  try{
   const found=await globalThis.KitMp4EditList(file,()=>epoch!==request);
   if(epoch!==request)return;
   index=found;
   const tracks=found.tracks;
   for(const {id,kind} of tracks)chooser.add(new Option('Track '+id+' · '+kind,String(id)));
   chooser.disabled=false;
   if(tracks.length===1){chooser.value=String(tracks[0].id);await selected();}
   else status.textContent='Choose the track to inspect; no track was assumed.';
  }catch(error){if(epoch===request)status.textContent=error.message;}
 });
 picker.disabled=false;
})();
