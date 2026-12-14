'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='purchase-order-receiving');
 const input=el('f-csv');
 if(!input||!tool?.normalizeRawExample)return;
 const samples=new Set([tool.fields[0][2],input.dataset.guideValue,tool.quickDemos?.overReceived?.csv].filter(Boolean)
  .map(csv=>tool.normalizeRawExample('csv',csv)));
 const summary=el('receiving-shortfall-summary'),preview=el('receiving-shortfall-preview');
 if(summary&&preview&&typeof tool.goodShortfallReview==='function')el('tool-form').addEventListener('submit',()=>{
  summary.textContent='';preview.replaceChildren();
  if(el('tool-result').hidden)return;
  const review=tool.goodShortfallReview({csv:input.value});
  if(!review.count){summary.textContent='No order lines are short on good units.';return;}
  summary.textContent=`Lines short on good units: ${review.count}. Physically short: ${review.physicallyShort}. Enough units arrived but too few were good: ${review.count-review.physicallyShort}.`+
   (review.count>review.preview.length?` Showing the first ${review.preview.length} lines; the CSV contains all ${review.count}.`:'');
  for(const row of review.preview){
   const item=document.createElement('li');
   item.textContent=`Data row ${row.i} · ${row.line}: ${row.good} good of ${row.ordered} ordered; ${row.goodShortfall} short on good units. Received ${row.received} including ${row.damaged} damaged; ${row.extra ? row.extra+" extra" : row.missing+" physically missing"}.`;
   preview.append(item);
  }
 });
 const exports=[
  ['receiving-review-download','reviewCsv','purchase-order-receiving-exceptions.csv','Exceptions CSV'],
  ['receiving-reconciliation-download','reconciliationCsv','purchase-order-receiving-reconciliation.csv','All reviewed lines CSV'],
  ['receiving-good-shortfall-download','goodShortfallCsv','purchase-order-receiving-good-shortfall.csv','Good-unit shortfall CSV']
 ];
 for(const [id,method,filename,label] of exports){
 const button=el(id);
 if(!button||typeof tool?.[method]!=='function')continue;
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  try{
   const csv=tool[method]({csv:input.value});
   const fictional=samples.has(tool.normalizeRawExample('csv',input.value));
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
   link.href=url;link.download=(fictional?'fictional-':'')+filename;
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   el('tool-status').textContent=(fictional?'Fictional example. ':'')+label+' download requested. No stock was changed.';
  }catch{
   el('tool-status').textContent='Could not export the CSV. Run the check again.';
  }
 });
 }
})();
