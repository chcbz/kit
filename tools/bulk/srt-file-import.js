'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const picker=document.querySelector('[data-srt-file]'),source=el('f-src'),form=el('tool-form'),status=el('tool-status'),run=el('tool-run');
 if(!run||run.disabled||!picker||!source||!form||!status)return;
 const format=picker.dataset.timedTextFormat==='LRC'?'LRC':'SRT';
 const limit=Number(source.dataset.kitTextLimit)||(source.maxLength>0?source.maxLength:160000);
 const replaceFirst=picker.hasAttribute('data-replace-source');
 const holdDraft=picker.hasAttribute('data-hold-srt-draft');
 let current=0;
 const invalidate=()=>{current++;};
 form.addEventListener('input',event=>{if(event.target!==picker)invalidate();});
 form.addEventListener('submit',()=>{if((!replaceFirst&&!holdDraft)||!run.disabled)invalidate();},true);
 if(holdDraft){
  // The runner clears the disabled state when the source is edited or an example loads.
  picker.closest('main').addEventListener('kit:example-loaded',invalidate);
 }else el('tool-example').addEventListener('click',invalidate);
 picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];
  if(!file)return;
  picker.value='';
  if(replaceFirst||holdDraft){
   if(replaceFirst)source.value='';
   source.dispatchEvent(new Event('input',{bubbles:true}));
   run.disabled=true;
  }
  const request=++current;
  status.textContent='Reading '+format+' locally…';
  try{
   if(!file.size)throw Error('This '+format+' file is empty.');
   if(file.size>limit*4+3)throw Error('This '+format+' file is too large.');
   const bytes=new Uint8Array(await file.arrayBuffer());
   if(request!==current)return;
   const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':
    bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
   let text;
   try{text=new TextDecoder(encoding,{fatal:true}).decode(bytes);}
   catch{throw Error('Use UTF-8 '+format+' or UTF-16 '+format+' with a byte-order mark.');}
   if(text.includes('\u0000'))throw Error('This file is not supported '+format+' text. Export it as UTF-8 '+format+'.');
   if(!text.trim())throw Error('This '+format+' file is empty.');
   if(text.length>limit)throw Error('The '+format+' contains more than 160,000 characters.');
   source.value=text;
   source.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent=format+' opened locally. '+picker.dataset.srtFile;
  }catch(error){
   if(request===current)status.textContent=(error instanceof DOMException?'Could not read this file.':error.message)+(replaceFirst?' No file was loaded.':holdDraft?' No WebVTT was created. To run again, open another SRT or edit the kept caption text.':' Existing caption text was kept.');
  }finally{
   if(replaceFirst&&request===current)run.disabled=false;
  }
 });
 picker.disabled=false;
})();
