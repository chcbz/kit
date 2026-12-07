'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='cmyk-coverage-audit'),button=el('cmyk-overages');
 if(!tool?.reviewCsv||!button)return;
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  try{
   const csv=tool.reviewCsv({swatches:el('f-swatches').value,cap:el('f-cap').value});
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
   link.href=url;link.download='cmyk-over-limit-swatches.csv';
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   el('tool-status').textContent='Swatch CSV download requested. No artwork was changed.';
  }catch{
   el('tool-status').textContent='Could not export the swatches. Run the check again.';
  }
 });
})();
