'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const tool=globalThis.KitPack?.find(t=>t.id==='image-alt-backlog'),button=el('image-alt-download');
  if(!tool?.reviewCsv||!button)return;
  button.hidden=false;
  button.addEventListener('click',()=>{
    if(el('tool-result').hidden||!el('tool-output').value)return;
    try{
      const fields={csv:el('f-csv').value};
      if(tool.run(fields)!==el('tool-output').value)throw Error('Input changed.');
      const url=URL.createObjectURL(new Blob([tool.reviewCsv(fields)],{type:'text/csv;charset=utf-8'}));
      const link=document.createElement('a');link.href=url;link.download='product-image-alt-review.csv';
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      el('tool-status').textContent='Review CSV download requested. No product images were changed.';
    }catch{
      el('tool-status').textContent='Could not export the review CSV. Run the check again.';
    }
  });
})();
