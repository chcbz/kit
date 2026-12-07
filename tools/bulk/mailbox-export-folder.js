'use strict';
(()=>{
 const el=id=>document.getElementById(id),picker=el('mailbox-export-folder'),inventory=el('f-inventory'),
  status=el('mailbox-folder-status');
 if(!picker||!inventory||!status||!('webkitdirectory' in picker))return;
 let rejected=false;
 inventory.addEventListener('input',()=>{rejected=false;status.textContent='';});
 el('tool-form').addEventListener('submit',e=>{
  if(!rejected)return;
  e.preventDefault();e.stopImmediatePropagation();
  status.textContent='The new folder could not be used. Choose a flat export folder or edit the filename list before running.';
 },true);
 for(const button of [el('tool-example'),...document.querySelectorAll('[data-kit-demo]')])
  button.addEventListener('click',()=>{rejected=false;status.textContent='';});
 picker.addEventListener('change',()=>{
  const files=picker.files;
  if(!files?.length)return;
  try{
   if(files.length>5000)throw Error('Choose a folder with no more than 5,000 listed files.');
   const names=Array.from(files,file=>{
    const path=file.webkitRelativePath?.split('/');
    if(path?.length!==2||path[1]!==file.name)throw Error('Nested or unresolved paths: choose a flat export folder.');
    if(!file.name||file.name.length>240||file.name!==file.name.trim()||/[\\/:\x00-\x1f\x7f]/.test(file.name))throw Error('The folder includes a filename this comparison cannot represent.');
    return file.name;
   });
   names.sort();
   const list=JSON.stringify(names,null,2);
   if(list.length>140000)throw Error('Choose a smaller filename list.');
   inventory.value=list;inventory.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent=names.length+' filenames listed locally, in exact text sort order. No files were opened. Review the inventory, then Run.';
  }catch(e){
   inventory.dispatchEvent(new Event('input',{bubbles:true}));rejected=true;
   status.textContent=e.message+' Existing filename text was kept.';
  }finally{picker.value='';}
 });
 picker.disabled=false;
})();
