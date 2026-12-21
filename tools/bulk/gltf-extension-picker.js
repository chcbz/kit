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
 const before=el('export-before'),after=el('export-after'),result=el('export-diff'),clear=el('export-reset');
 if(!before||!after||!result||!clear)return;
 const support=el('export-support'),coverage=el('export-support-result');
 let revision=0,latest=null;
 function updateSupport(){
  coverage.textContent='';
  if(!latest||!support.value.trim())return;
  try{coverage.textContent=tool.run({manifest:latest,support:support.value});}
  catch(error){coverage.textContent=error.message;}
 }
 support.addEventListener('input',updateSupport);

 async function compare(){
  latest=null;updateSupport();
  const id=++revision,stale=()=>revision!==id;
  const files=[before.files[0],after.files[0]];
  if(!files.every(Boolean)){
   result.textContent='Choose both exports to compare their requirements.';
   return;
  }
  result.textContent='Reading local declarations…';
  let label='Earlier export';
  async function read(file){
   const doc=JSON.parse(await tool.readLocal(file,stale));
   const used=new Set(doc.extensionsUsed),required=new Set(doc.extensionsRequired);
   for(const name of required)if(!used.has(name))throw Error(name+' is required but missing from extensionsUsed.');
   return {used,required,manifest:JSON.stringify(doc)};
  }
  try{
   const old=await read(files[0]);
   if(stale())return;
   label='New export';
   const next=await read(files[1]);
   if(stale())return;
   const added=[...next.required].filter(n=>!old.required.has(n));
   const removed=[...old.required].filter(n=>!next.required.has(n));
   const list=names=>names.sort().join(', ')||'none';
   result.textContent=[
    added.length||removed.length?'Required extensions changed.':'Same required extensions.',
    'Newly required: '+list(added),
    'Of those, previously optional: '+list(added.filter(n=>old.used.has(n))),
    'No longer required: '+list(removed),
    'Of those, still used: '+list(removed.filter(n=>next.used.has(n)))
   ].join('\n');
   latest=next.manifest;updateSupport();
  }catch(error){if(!stale())result.textContent=label+': '+error.message;}
 }
 for(const picker of [before,after]){
  picker.addEventListener('input',e=>e.stopPropagation());
  picker.addEventListener('change',e=>{e.stopPropagation();compare();});
 }
 clear.addEventListener('click',()=>{before.value=after.value='';compare();});
 el('compare-exports').hidden=false;
})();
