'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='warehouse-transfer-check'),button=el('transfer-queue-download');
 if(!tool?.reviewCsv||!button)return;
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  try{
   const csv=tool.reviewCsv({csv:el('f-csv').value,asof:el('f-asof').value});
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
   link.href=url;link.download='overdue-transfer-review.csv';
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   el('tool-status').textContent='Review CSV download requested. No inventory was changed.';
  }catch{
   el('tool-status').textContent='Could not export the review CSV. Run the check again.';
  }
 });
})();
