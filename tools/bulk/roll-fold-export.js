'use strict';
(()=>{
 const el=id=>document.getElementById(id),button=el('roll-fold-download');
 const tool=globalThis.KitPack?.find(t=>t.id==='roll-fold-score-positions');
 if(!tool?.reviewCsv||!button)return;
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  const input=Object.fromEntries(['width','tuck','side'].map(k=>[k,el('f-'+k).value]));
  const url=URL.createObjectURL(new Blob([tool.reviewCsv(input)],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
  link.href=url;link.download='roll-fold-score-review.csv';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  el('tool-status').textContent='Score review CSV download requested. Verify positions on a folded proof.';
 });
})();
