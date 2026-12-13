'use strict';
(()=>{
 const tool=globalThis.KitPack?.find(x=>x.id==='gltf-required-extension-receiver-check');
 const el=id=>document.getElementById(id),field=el('f-manifest'),input=el('glb-extension-file'),status=el('glb-extension-status'),run=el('tool-run');
 if(!tool||!field||!input||!run)return;
 let serial=0,writing=false;
 function cancel(){serial++;run.disabled=false;status.textContent='';}
 for(const id of ['tool-example','tool-clear-example','tool-quick-example'])el(id)?.addEventListener('click',cancel);
 field.addEventListener('input',()=>{if(!writing)cancel();});
 const fill=text=>{writing=true;try{field.value=text;field.dispatchEvent(new Event('input',{bubbles:true}));}finally{writing=false;}};
 input.addEventListener('change',async()=>{
  const file=input.files?.[0];if(!file)return;
  const current=++serial,stale=()=>current!==serial;
  input.value='';fill('');run.disabled=true;
  status.textContent='Reading the local JSON header…';
  try{
   const manifest=await tool.readLocal(file,stale);
   if(stale())return;
   fill(manifest);status.textContent='Extension declarations loaded. Add receiver support if known, then Run.';
  }catch(error){if(!stale())status.textContent=error.message;}
  finally{if(!stale())run.disabled=false;}
 });
 input.disabled=false;
 const receiver=el('meshopt-support');
 if(receiver&&tool.compareMeshopt){
  const refresh=()=>{el('meshopt-outcome').textContent=tool.compareMeshopt(receiver.value);};
  // The independent example must not invalidate the saved file comparison.
  for(const event of ['input','change'])receiver.addEventListener(event,e=>e.stopPropagation());
  receiver.addEventListener('change',refresh);
  refresh();
  el('meshopt-comparison').hidden=false;
 }
})();
