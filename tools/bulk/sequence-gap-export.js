'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='sequence-gap-list'),button=el('sequence-gap-download');
 if(!tool?.reviewCsv||!button)return;
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  const csv=tool.reviewCsv({src:el('f-src').value,expected:el('f-expected').value});
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  link.href=url;link.download='image-sequence-review.csv';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  el('tool-status').textContent='Frame range CSV download requested.';
 });
})();
