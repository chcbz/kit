'use strict';
(()=>{
 const el=id=>document.getElementById(id),input=el('stl-local-file'),status=el('stl-local-status');
 const tool=globalThis.KitPack?.find(t=>t.id==='stl-binary-facet-length-review');
 const capture=el('f-capture'),run=el('tool-run'),names=el('stl-local-order');
 if(!tool||!input||!capture||!run||run.disabled)return;
 let generation=0;
 function reset(){
  generation++;
  status.textContent='';
  names.replaceChildren();
  el('stl-file-order').hidden=true;
  run.disabled=false;
 }
 el('tool-example').addEventListener('click',reset);
 input.addEventListener('change',async()=>{
  const files=Array.from(input.files);
  if(!files.length)return;
  reset();
  input.value='';
  capture.value='';
  capture.dispatchEvent(new Event('input',{bubbles:true}));
  if(files.length>50){status.textContent='Choose up to 50 files at a time.';return;}
  const current=generation,canceled=()=>current!==generation;
  run.disabled=true;
  try{
   const records=[];
   for(const file of files){
    status.textContent='Reading header '+(records.length+1)+' of '+files.length+' locally…';
    try{records.push(JSON.parse(await tool.readLocal(file,canceled)));}
    catch(error){
     if(canceled())return;
     if(files.length===1)throw error;
     records.push({error:typeof error.code==='string'?error.code:'read_failed'});
    }
    if(canceled())return;
   }
   capture.value=JSON.stringify(records.length===1?records[0]:records);
   if(records.length>1){
    for(const file of files){
     const row=document.createElement('li'),bdi=document.createElement('bdi'),code=document.createElement('code');
     bdi.textContent=file.name;code.append(bdi);row.append(code);names.append(row);
    }
    el('stl-file-order').hidden=false;
   }
   status.textContent='Local structure loaded. Select Run to review '+files.length+' file(s).';
  }catch(error){if(!canceled())status.textContent=typeof error.code==='string'?error.message:'Could not read the local file. Choose it again.';}
  finally{if(!canceled())run.disabled=false;}
 });
 input.disabled=false;
})();
