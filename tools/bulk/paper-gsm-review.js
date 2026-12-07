'use strict';
(()=>{
 const tool=globalThis.KitPack?.find(t=>t.id==='paper-gsm-sample');
 const el=id=>document.getElementById(id);
 const button=el('paper-gsm-review-download'),result=el('tool-result'),status=el('tool-status');
 if(!tool?.reviewText||!tool?.sampleKey||!button||!result||!status)return;
 const fields=[...el('tool-form').querySelectorAll('[data-field]')];
 const inputs=value=>Object.fromEntries(fields.map((input,i)=>[input.dataset.field,value(input,i)]));
 const examples=new Set([tool.sampleKey(inputs((_,i)=>tool.fields[i][2]))]);
 if(fields.every(input=>Object.hasOwn(input.dataset,'guideValue')))
  examples.add(tool.sampleKey(inputs(input=>input.dataset.guideValue)));
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(result.hidden)return;
  try{
   const values=inputs(input=>input.value),text=tool.reviewText(values),fictional=examples.has(tool.sampleKey(values));
   const title=fictional?'FICTIONAL EXAMPLE — Paper GSM sample review':'Paper GSM sample review';
   const url=URL.createObjectURL(new Blob([title+'\n\n'+text+'\n'],{type:'text/plain;charset=utf-8'}));
   const a=document.createElement('a');
   a.href=url;
   a.download=fictional?'paper-gsm-example-review.txt':'paper-gsm-sample-review.txt';
   document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
   status.textContent='Receiving review download requested. Nothing was sent.';
  }catch{
   status.textContent='Could not prepare the review. Check the inputs and run the calculation again.';
  }
 });
})();
