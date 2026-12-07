'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='gallery-row-layout'),button=el('gallery-row-download');
 if(!tool?.reviewCsv||!button)return;
 const hash='#right-clearance-example';
 const loadClearanceExample=()=>{
  if(location.hash!==hash)return;
  const fields=tool.fields.map(([key])=>el('f-'+key));
  if(!fields.every(field=>field.hasAttribute('data-alternate-guide-value')))return;
  for(const field of fields)field.value=field.dataset.alternateGuideValue;
  el('f-wall').dispatchEvent(new Event('input',{bubbles:true}));
  el('tool-status').textContent='Fictional example loaded. Select Run to check the 250 mm right clearance.';
 };
 loadClearanceExample();
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden||!el('tool-output').value)return;
  const csv=tool.reviewCsv(Object.fromEntries(tool.fields.map(([key])=>[key,el('f-'+key).value])));
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  link.href=url;link.download='gallery-row-layout-review.csv';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  el('tool-status').textContent='Layout CSV download requested. Coordinates are not attachment positions.';
 });
})();
