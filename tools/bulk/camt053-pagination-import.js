'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const pick=el('camt053-pagination-files'),scope=el('f-scope'),rows=el('f-rows'),status=el('camt053-pagination-status');
 const run=el('tool-run');
 const tool=globalThis.KitPack?.find(t=>t.id==='camt053-pagination-sequence-review');
 if(!tool||!pick||!scope||!rows||!status||!run||run.disabled)return;
 let version=0, blocked=false;
 function cancel(){
   blocked=false;
   status.textContent='';
   version++;
 }
 scope.addEventListener('change',()=>{
   const oldLayer=rows.dataset.camtImportedLayer;
   if(blocked||(oldLayer&&oldLayer!==scope.value)){
     rows.value='';
     rows.dispatchEvent(new Event('input',{bubbles:true}));
     status.textContent='The file-derived list was cleared. Reopen the files to read the selected layer.';
   }else cancel();
 });
 rows.addEventListener('input',()=>{delete rows.dataset.camtImportedLayer;cancel();});
 pick.closest('main').addEventListener('kit:example-loaded',()=>{delete rows.dataset.camtImportedLayer;cancel();});
 document.querySelector('[data-kit-tsv-field="rows"]')?.addEventListener('change',event=>{
   if(!event.target.files?.length)return;
   if(blocked){
     rows.value='';
     rows.dispatchEvent(new Event('input',{bubbles:true}));
   }else cancel();
 },true);
 pick.addEventListener('change',async()=>{
  const files=Array.from(pick.files),layer=scope.value;pick.value='';
  if(!files.length)return;
  const previousLayer=rows.dataset.camtImportedLayer;
  rows.dispatchEvent(new Event('input',{bubbles:true}));
  if(previousLayer)rows.dataset.camtImportedLayer=previousLayer;
  blocked=true;
  run.disabled=true;
  const token=++version;
  status.textContent='Reading page metadata locally. The list is unchanged until all files pass.';
  try{
   const data=await tool.readPaginationFiles(files,layer,()=>token!==version);
   if(token!==version||scope.value!==layer)return;
   rows.value=data;
   rows.dispatchEvent(new Event('input',{bubbles:true}));
   rows.dataset.camtImportedLayer=layer;
   status.textContent=files.length+' file(s) loaded locally. Review the page list, then select Run.';
  }catch(error){
   if(token===version)status.textContent=error.message+' The existing list was kept as a draft. Open a valid batch or edit the draft to run again.';
  }
 });
 pick.disabled=false;
})();
