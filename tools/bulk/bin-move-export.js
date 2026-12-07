'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='bin-replenishment-moves'),button=el('bin-move-review-download');
 const csvInput=el('f-csv'),pickBin=el('bin-move-review-pick-bin');
 if(!tool?.reviewCsv||!button||!pickBin)return;
 const clearBin=()=>{pickBin.value='';};
 csvInput.addEventListener('input',clearBin);
 el('tool-csv-file')?.addEventListener('change',clearBin);
 el('tool-example').addEventListener('click',clearBin);
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  try{
   const csv=tool.reviewCsv({csv:csvInput.value,pickBin:pickBin.value});
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
   link.href=url;link.download='pick-face-replenishment-review.csv';
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   el('tool-status').textContent='Review CSV download requested. No stock was moved.';
  }catch(error){
   el('tool-status').textContent=error?.message||'Could not export the review CSV. Run the check again.';
  }
 });
})();
