'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='lot-expiry-window'),btn=el('lot-expiry-review-download');
 const result=el('tool-result'),warning=el('lot-expiry-conflict'),conflictButton=el('lot-expiry-conflict-download');
 if(!tool?.reviewCsv||!tool.dateConflictReview||!btn||!warning||!conflictButton)return;
 const values=()=>({csv:el('f-csv').value,asof:el('f-asof').value,days:el('f-days').value});
 function download(csv,filename){
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
  a.href=url;a.download=filename;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 let conflicts=null;
 function refresh(){
  conflicts=null;
  if(!result.hidden){
   try{conflicts=tool.dateConflictReview(values());}catch{}
  }
  const count=conflicts?.count||0;
  warning.hidden=conflictButton.hidden=!count;
  warning.textContent=count?(count===1?'1 lot ID has':count+' lot IDs have')+
   ' multiple dates across rows with stock, including rows outside the review window. Verify the item and shelf label; rows have not been merged.':'';
 }
 new MutationObserver(refresh).observe(result,{attributes:true,attributeFilter:['hidden']});
 refresh();
 btn.hidden=false;
 btn.addEventListener('click',()=>{
  if(result.hidden||!el('tool-output').value)return;
  try{
   download(tool.reviewCsv(values()),'lot-expiry-review.csv');
   el('tool-status').textContent='Review CSV download requested. No inventory was changed.';
  }catch{el('tool-status').textContent='Could not export the review CSV. Run the check again.';}
 });
 conflictButton.addEventListener('click',()=>{
  if(result.hidden||!conflicts?.count)return;
  download(conflicts.csv,'lot-expiry-date-conflicts.csv');
  el('tool-status').textContent='Lot/date conflict CSV download requested. Compare it with the source before making changes.';
 });
})();
