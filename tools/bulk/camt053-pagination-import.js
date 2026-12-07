'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const pick=el('camt053-pagination-files'),scope=el('f-scope'),rows=el('f-rows'),status=el('camt053-pagination-status');
 const tool=globalThis.KitPack?.find(t=>t.id==='camt053-pagination-sequence-review');
 if(!tool||!pick||!scope||!rows||!status||el('tool-run')?.disabled)return;
 let version=0;
 function cancel(clearFromOldLayer=false){
   if(clearFromOldLayer&&rows.dataset.camtImportedLayer&&rows.dataset.camtImportedLayer!==scope.value){
     rows.value='';
     rows.dispatchEvent(new Event('input',{bubbles:true}));
     status.textContent='The file-derived list was cleared. Reopen the files to read the selected layer.';
   } else status.textContent='';
   version++;
 }
 scope.addEventListener('change',()=>cancel(true));
 rows.addEventListener('input',()=>{delete rows.dataset.camtImportedLayer;cancel();});
 el('tool-example').addEventListener('click',()=>{delete rows.dataset.camtImportedLayer;cancel();});
 window.addEventListener('hashchange',()=>cancel());
 document.querySelector('[data-kit-tsv-field="rows"]')?.addEventListener('change',()=>cancel());
 pick.addEventListener('change',async()=>{
  const files=Array.from(pick.files),layer=scope.value;pick.value='';
  if(!files.length)return;
  const token=++version;
  status.textContent='Reading page metadata locally. The list is unchanged until all files pass.';
  try{
   const data=await tool.readPaginationFiles(files,layer,()=>token!==version);
   if(token!==version||scope.value!==layer)return;
   rows.value=data;
   rows.dispatchEvent(new Event('input',{bubbles:true}));
   rows.dataset.camtImportedLayer=layer;
   status.textContent=files.length+' file(s) loaded locally. Review the page list, then select Run.';
  }catch(error){if(token===version)status.textContent=error.message+' The existing list was kept.';}
 });
 pick.disabled=false;
})();
