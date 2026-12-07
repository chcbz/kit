'use strict';
(()=>{
  function exportReview(values,review,shortagesOnly=false){
    const {rows,scope}=review(values);
    const quote=v=>'"'+(/^[\s\x00-\x1f]*[=+@＝＋＠−－-]/u.test(v)?"'"+v:v).replace(/"/g,'""')+'"';
    const result=['sku,on_hand,reserved,safety,signed_net,available_units,shortage_units'+
      (scope?',stock_pool,snapshot_cutoff_utc':'')];
    for(const {sku,onHand,reserved,safety,net} of rows){
      if(shortagesOnly&&net>=0)continue;
      result.push([quote(sku),onHand,reserved,safety,net,Math.max(0,net),Math.max(0,-net),
        ...(scope?[quote(scope.pool),quote(scope.cutoff)]:[])].join(','));
    }
    return '\uFEFF'+result.join('\r\n')+'\r\n';
  }
  if(typeof module!=='undefined')module.exports=exportReview;
  if(typeof document==='undefined')return;
  const el=id=>document.getElementById(id);
  const tool=globalThis.KitPack?.find(t=>t.id==='inventory-available-units');
  if(!tool)return;
  function download(button,shortagesOnly){
    if(!button)return;
    button.hidden=false;
    button.addEventListener('click',()=>{
      if(el('tool-result').hidden||!el('tool-output').value)return;
      try{
        const input=el('f-csv').value,values={csv:input,pool:el('f-pool').value,cutoff:el('f-cutoff').value},
          csv=exportReview(values,tool.availabilityReview,shortagesOnly),link=document.createElement('a');
        const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
        link.href=url;link.download=(shortagesOnly?'inventory-shortages-':'inventory-availability-')+(input===tool.fields[0][2]?'example':'review')+'.csv';
        document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
        el('tool-status').textContent='Review CSV download requested. No stock quantities were changed.';
      }catch{el('tool-status').textContent='Could not export. Run the tool again or copy the text result.';}
    });
  }
  download(el('availability-csv-download'),false);
  download(el('availability-shortages-download'),true);
})();
