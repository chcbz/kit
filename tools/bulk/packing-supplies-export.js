'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='order-packaging-materials'),button=el('packing-supplies-download');
 if(!tool?.reviewCsv||!button)return;
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  try{
   const csv=tool.reviewCsv({csv:el('f-csv').value});
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
   link.href=url;link.download='packing-supplies-pick-list.csv';
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   el('tool-status').textContent='Pick list download requested. No stock was reserved.';
  }catch{el('tool-status').textContent='Could not export the pick list. Run the check again.';}
 });
})();
