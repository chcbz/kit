'use strict';
(() => {
 const el=id=>document.getElementById(id),run=el('tool-run');
 const tool=globalThis.KitPack?.find(t=>t.id==='xlsx-defined-name-scope-review');
 if(!run||run.disabled||!tool)return;
 const sides=['current','baseline'],state=sides.map(key=>({key,field:el('f-'+key),status:el('xlsx-scope-'+key+'-status'),picker:el('xlsx-scope-'+key+'-file'),ticket:null,picked:false}));
 const refresh=()=>{run.disabled=state.some(s=>s.ticket!==null);};
 const set=(s,value)=>{s.field.value=value;s.field.dispatchEvent(new Event('input',{bubbles:true}));};
 el('tool-example').addEventListener('click',()=>{state.forEach(s=>{s.ticket=null;s.picked=false;s.status.textContent='';});refresh();});
 const remove=el('xlsx-scope-remove-baseline');
 remove.addEventListener('click',()=>{const s=state[1];s.ticket=null;s.picked=false;set(s,'');s.status.textContent='Baseline removed.';refresh();});
 remove.disabled=false;
 state.forEach((s,i)=>{
  const other=state[1-i];
  s.picker.addEventListener('change',async()=>{
   const file=s.picker.files?.[0];if(!file)return;
   s.picker.value='';
   const ticket={};s.ticket=ticket;s.picked=true;set(s,'');
   const stale=()=>s.ticket!==ticket;
   if(!other.picked&&other.field.value){set(other,'');other.status.textContent='Built-in example cleared.';}
   s.status.textContent='Reading workbook structure locally…';refresh();
   try{
    const capture=await tool.readLocal(file,stale);
    if(stale())return;
    set(s,capture);s.status.textContent='Local workbook loaded. Select Run to review scope.';
   }catch(e){
    if(stale())return;
    if(i)set(s,'invalid-baseline');
    s.status.textContent=e.message+(i?' Choose a replacement or remove the baseline explicitly.':'');
   }finally{if(!stale()){s.ticket=null;refresh();}}
  });
  s.picker.disabled=false;
 });
})();
