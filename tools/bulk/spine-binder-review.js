'use strict';
(()=>{
 const tool=globalThis.KitPack?.find(t=>t.id==='perfect-bind-cover-spine');
 const el=id=>document.getElementById(id);
 const result=el('tool-result'), save=el('tool-download'), form=el('tool-form'), status=el('tool-status');
 if(!tool?.binderReviewText||!result||!save||!form||!status)return;
 const fields=[...form.querySelectorAll('[data-field]')];
 const button=document.createElement('button');
 button.type='button';button.id='binder-review-download';button.textContent='Download binder review (TXT)';
 save.after(button);
 button.addEventListener('click',()=>{
  if(result.hidden)return;
  try{
   const current=fields.map(input=>[input.dataset.field,input.value.trim()]);
   const fixture=key=>fields.every((input,i)=>{
    const [name,value]=current[i];
    const ref=key?input.dataset[key]:tool.fields[i][2];
    return ref!==undefined && tool.normalizeExample(name,value)===tool.normalizeExample(name,String(ref));
   });
   const values=Object.fromEntries(current);
   const fictional=[null,'guideValue','alternateGuideValue'].some(fixture)||!!tool.isFictionalRun?.(values);
   const text=tool.binderReviewText(values,fictional);
   const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
   const link=document.createElement('a');link.href=url;
   link.download=fictional?'binder-review-example.txt':'binder-review.txt';
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
   status.textContent='Binder review download requested. Nothing was sent.';
  }catch{status.textContent='Could not prepare the binder review. Check the inputs and run again.';}
 });
})();
