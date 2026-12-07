'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='supplier-case-order'),button=el('supplier-case-download'),surplus=el('supplier-surplus-download');
 const mixed=el('supplier-mixed-download'),warning=el('supplier-mixed-warning');
 if(!tool?.reviewCsv||!button||!surplus)return;
 button.hidden=surplus.hidden=false;
 function save(mode){
  if(el('tool-result').hidden||!el('tool-output').value)return;
  try{
   const input={csv:el('f-csv').value};
   const csv=mode==='mixed'?tool.mixedPackCsv(input):tool.reviewCsv(input,mode==='surplus');
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
   link.href=url;link.download=mode==='mixed'?'supplier-mixed-case-packs.csv':mode==='surplus'?'supplier-case-surplus-review.csv':'supplier-case-review.csv';
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   el('tool-status').textContent=mode==='surplus'?'Surplus CSV download requested. If no row needs extra units, the file contains just the header.':'Review CSV download requested. No purchase order was created.';
  }catch{
   el('tool-status').textContent='Could not export the review CSV. Run the calculation again.';
  }
 }
 button.addEventListener('click',()=>save('all'));
 surplus.addEventListener('click',()=>save('surplus'));
 if(mixed&&warning&&tool.mixedPackCount){
  mixed.addEventListener('click',()=>save('mixed'));
  el('tool-form').addEventListener('submit',()=>{
   mixed.hidden=warning.hidden=true;
   if(el('tool-result').hidden||!el('tool-output').value)return;
   const count=tool.mixedPackCount({csv:el('f-csv').value});
   if(!count)return;
   warning.textContent=count+(count===1?' repeated SKU has':' repeated SKUs have')+' different case sizes. Confirm supplier or carton differences before ordering. Rows are still calculated separately.';
   mixed.hidden=warning.hidden=false;
  });
 }
})();
