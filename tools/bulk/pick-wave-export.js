'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const tool=globalThis.KitPack?.find(t=>t.id==='pick-wave-totals'),button=el('pick-wave-download');
  const repeated=el('pick-wave-repeat-download'),notice=el('pick-wave-repeat-status');
  if(!tool?.reviewCsv||!tool.repeatLineCsv||!button||!repeated||!notice)return;
  const result=el('tool-result'),fields=()=>({csv:el('f-csv').value});
  const bin=el('pick-wave-replenishment-bin'),draft=el('pick-wave-replenishment'),draftStatus=el('pick-wave-replenishment-status');
  const enableDraft=bin&&draft&&draftStatus&&tool.replenishmentBins&&tool.replenishmentCsv;
  button.hidden=false;
  function download(csv,name){
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download=name;
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  el('tool-form').addEventListener('submit',()=>{
    repeated.hidden=true;notice.textContent='';
    if(enableDraft){
      draftStatus.textContent='';draft.disabled=true;bin.replaceChildren();
    }
    if(result.hidden)return;
    const count=tool.repeatLineCount(fields());
    if(count){
      repeated.hidden=false;
      notice.textContent=count+' lines share the same order, bin, SKU and units with at least one other line. The pick totals still include every line.';
    }else notice.textContent='No repeated order, bin, SKU and quantity combinations in this input.';
    if(enableDraft){
      const bins=tool.replenishmentBins(fields());
      if(bins.length>1)bin.add(new Option('Choose one bin',''));
      for(const value of bins)bin.add(new Option(value,value));
      draft.disabled=!bin.value;
    }
  });
  if(enableDraft){
    bin.addEventListener('change',()=>{draft.disabled=!bin.value;draftStatus.textContent='';});
    draft.addEventListener('click',()=>{
      if(result.hidden||!bin.value)return;
      try{
        const input=fields();
        if(tool.run(input)!==el('tool-output').value)throw Error('Input no longer matches the result. Run the wave again.');
        download(tool.replenishmentCsv(input,bin.value),'wave-replenishment-draft.csv');
        draftStatus.textContent='One-bin draft downloaded. Fill in pick stock and eligible reserve before using it.';
      }catch(error){draftStatus.textContent=error.message;}
    });
  }
  function save(findRepeated){
    const input=fields();
    if(result.hidden||!el('tool-output').value||findRepeated&&repeated.hidden)return;
    try{
      if(tool.run(input)!==el('tool-output').value)throw Error('Input no longer matches the result.');
      const csv=findRepeated?tool.repeatLineCsv(input):tool.reviewCsv(input);
      download(csv,findRepeated?'pick-wave-repeated-lines.csv':'pick-wave-handoff.csv');
      el('tool-status').textContent='Review CSV download requested. No inventory was changed.';
    }catch{
      el('tool-status').textContent='Could not export the pick list. Run the check again.';
    }
  }
  button.addEventListener('click',()=>save(false));
  repeated.addEventListener('click',()=>save(true));
})();
