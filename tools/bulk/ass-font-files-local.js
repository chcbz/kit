'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const picker=el('ass-font-files'),field=el('f-families'),status=el('ass-font-files-status');
 if(!picker||!field||!status||!globalThis.KitSfntFamilies)return;
 let serial=0,dispatching=false;
 function cancel(){serial++;status.textContent='';}
 field.addEventListener('input',()=>{if(!dispatching)cancel();});
 for(const button of document.querySelectorAll('#tool-example,#tool-clear-example,#tool-quick-example,[data-kit-demo]'))button.addEventListener('click',cancel);
 const fill=value=>{
  field.value=value;dispatching=true;
  try{field.dispatchEvent(new Event('input',{bubbles:true}));}finally{dispatching=false;}
 };
 picker.addEventListener('change',async()=>{
  const files=Array.from(picker.files||[]);
  picker.value='';
  if(!files.length)return;
  const current=++serial,stale=()=>current!==serial;
  fill('');
  status.textContent='Reading family names locally…';
  try{
   if(files.length>32)throw Error('Choose at most 32 font files, or use a reviewed text list.');
   const families=new Set();
   for(const [index,file] of files.entries()){
    let names;
    try{names=await globalThis.KitSfntFamilies.read(file,stale);}
    catch(error){throw Error('Selection '+(index+1)+': '+error.message);}
    if(stale())return;
    for(const value of names)families.add(value);
   }
   const list=[...families].sort().join('\n');
   if(list.length>32000)throw Error('The family list exceeds 32,000 characters.');
   if(stale())return;
   fill(list);
   status.textContent='Read '+families.size+' distinct names from '+files.length+' local font file(s). Review the list, then Run.';
  }catch(error){if(!stale())status.textContent=error.message+' No partial font list was applied.';}
 });
 picker.disabled=false;
})();
