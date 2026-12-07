'use strict';
(() => {
  const el=id=>document.getElementById(id);
  const run=globalThis.KitPack?.find(t=>t.id==='srt-paper-edit');
  const button=el('paper-csv-download');
  if(!button||typeof run?.reviewCsv!=='function')return;
  button.hidden=false;
  button.addEventListener('click',()=>{
    if(el('tool-result').hidden||!el('tool-output').value)return;
    try{
      const src=el('f-src').value, csv=run.reviewCsv({src});
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
      const link=document.createElement('a');
      link.href=url;
      link.download=src===run.fields[0][2]?'paper-edit-example.csv':'paper-edit-review.csv';
      document.body.append(link);
      link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      el('tool-status').textContent='CSV download requested. The CSV contains caption text; nothing was sent.';
    }catch{el('tool-status').textContent='Could not export. Run the paper edit again or use the TXT result.';}
  });
})();
