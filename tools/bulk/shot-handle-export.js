'use strict';
(()=>{
 const el=id=>document.getElementById(id),button=el('shot-handle-download');
 const tool=globalThis.KitPack?.find(t=>t.id==='shot-handle-pull');
 if(!tool?.reviewCsv||!button)return;
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  const fields=Object.fromEntries(['src','cut','h'].map(k=>[k,el('f-'+k).value]));
  const csv=tool.reviewCsv(fields);
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  link.href=url;link.download='vfx-handle-turnover.csv';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  el('tool-status').textContent='Turnover CSV download requested. Confirm source frame numbering before relaying the pull.';
 });
})();
