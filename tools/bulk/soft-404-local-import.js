'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const run=el('tool-run'),pending=new Map(),keys=['suspect','missing','working'];
 if(!run||run.disabled)return;
 const line=node=>String(node?.textContent??'').replace(/\s+/g,' ').trim();
 function extract(source){
  if(!/<\/?[a-z][^>]*>/i.test(source))throw Error('Choose saved HTML or paste the main text below.');
  // The template contents owner document has no browsing context. Do not attach
  // any parsed nodes to the active page, even briefly.
  const inert=document.createElement('template').content.ownerDocument,root=inert.createElement('html');
  root.innerHTML=source;
  root.querySelectorAll('script,style,template,noscript,iframe,object,svg,[hidden]').forEach(node=>node.remove());
  const body=root.querySelector(':scope > body');
  const main=body?.querySelector('main,[role="main"]')||body?.querySelector('article')||body;
  const title=line(root.querySelector(':scope > head > title')),heading=line(main?.querySelector('h1'));
  main?.querySelectorAll('h1,nav,header,footer,aside').forEach(node=>node.remove());
  main?.querySelectorAll('p,div,li,br,h2,h3,section').forEach(node=>node.before(inert.createTextNode(' ')));
  const capture='Title: '+title+'\nH1: '+heading+'\n\n'+line(main);
  if(capture.length>10000)throw Error('Extracted text exceeds 10,000 characters. Paste a comparable section that includes the relevant page content.');
  return capture;
 }
 for(const key of keys){
  const file=el('soft404-file-'+key),status=el('soft404-status-'+key),field=el('f-'+key);
  field.addEventListener('input',()=>{
   if(pending.delete(key))status.textContent='';
   run.disabled=pending.size>0;
  });
  file.addEventListener('change',async()=>{
   const selected=file.files?.[0];if(!selected)return;
   file.value='';
   const job={};pending.set(key,job);run.disabled=true;el('tool-result').hidden=true;
   status.textContent='Reading locally…';
   try{
    if(!selected.size||selected.size>2097152)throw Error('Choose a nonempty HTML file up to 2 MiB.');
    let source;
    try{source=new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer());}catch{throw Error('Choose a UTF-8 file.');}
    if(pending.get(key)!==job)return;
    const value=extract(source);
    pending.delete(key);
    field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent='Loaded a text excerpt only. Review it before running.';
   }catch(error){
    if(pending.get(key)===job)status.textContent=error.message+' Existing input was kept.';
   }finally{
    if(pending.get(key)===job)pending.delete(key);
    run.disabled=pending.size>0;
   }
  });
  file.disabled=false;
 }
 el('tool-form').addEventListener('input',()=>{run.disabled=pending.size>0;});
 for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',()=>{
  pending.clear();run.disabled=false;
  for(const key of keys)el('soft404-status-'+key).textContent='';
 });
})();
