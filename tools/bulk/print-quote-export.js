'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='print-quote-crossover'),button=el('print-quote-review-download');
 if(!tool?.reviewCsv||!button)return;
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  try{
   const inputs=Object.fromEntries(tool.fields.map(([key])=>[key,el('f-'+key).value]));
   if(tool.run(inputs)!==el('tool-output').value)throw Error('Run the comparison again.');
   const csv=tool.reviewCsv(inputs);
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
   link.href=url;
   link.download='print-quote-review.csv';
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   el('tool-status').textContent='Quote review CSV download requested.';
  }catch{
   el('tool-status').textContent='Could not export the quote review. Run the comparison again.';
  }
 });
})();
