'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='supplier-lead-time'),button=el('supplier-lead-download');
 if(!tool?.reviewCsv||!button)return;
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  const csv=tool.reviewCsv({csv:el('f-csv').value,receivedFrom:el('f-receivedFrom').value,receivedThrough:el('f-receivedThrough').value});
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
  link.href=url;link.download='supplier-lead-time-review.csv';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  el('tool-status').textContent='Supplier lead-time review CSV download requested.';
 });
})();
