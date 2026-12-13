'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='delivery-hash-compare');
 const form=el('tool-form'),run=el('tool-run'),status=el('tool-status');
 if(!tool?.validateManifest||!form||!run||run.disabled||!status)return;
 const sides=['src','dst'].map((key,i)=>({
  field:el('f-'+key),picker:el('manifest-'+key),label:i?'Receiver':'Sender',revision:0,pending:false
 }));
 const invalidate=state=>{state.revision++;state.pending=false;};
 el('tool-example').addEventListener('click',()=>sides.forEach(invalidate));
 form.addEventListener('submit',event=>{
  if(!sides.some(state=>state.pending))return;
  event.preventDefault();event.stopImmediatePropagation();
  status.textContent='Wait until both selected manifests have finished opening.';
 },true);
 for(const state of sides){
  const {field,picker,label}=state;
  if(!field||!picker)continue;
  const limit=Number(field.dataset.kitTextLimit)||(field.maxLength>0?field.maxLength:160000);
  field.addEventListener('input',()=>invalidate(state));
  picker.addEventListener('change',async()=>{
   const file=picker.files?.[0];
   if(!file)return;
   picker.value='';
   field.value='';
   field.dispatchEvent(new Event('input',{bubbles:true}));
   const revision=state.revision;
   state.pending=true;status.textContent='Opening '+label.toLowerCase()+' manifest locally…';
   try{
    if(file.size>limit*4+3)throw Error('Choose a smaller manifest.');
    let source;
    try{source=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
    catch{throw Error('Choose a UTF-8 SHA-256 manifest.');}
    if(revision!==state.revision)return;
    if(source.length>limit)throw Error('Limit each manifest to '+limit.toLocaleString('en-US')+' characters.');
    tool.validateManifest(source,label);
    field.value=source;
    status.textContent=label+' manifest opened locally. Review both lists, then select Run.';
   }catch(error){
    if(revision===state.revision)status.textContent=label+' manifest left empty. '+error.message;
   }finally{if(revision===state.revision)state.pending=false;}
  });
  picker.disabled=false;
 }
})();
