'use strict';
(()=>{
 const buttons=[...document.querySelectorAll('input[data-pubdate-side]')];
 const transcriptNamespaces=new Set(['https://podcastindex.org/namespace/1.0',
  'https://github.com/Podcastindex-org/podcast-namespace/blob/main/docs/1.0.md']);
 const children=(node,name)=>[...node.children].filter(child=>child.localName===name&&!child.namespaceURI);
 function value(item,name,otherwise){
  const nodes=children(item,name);
  if(!nodes.length)return null;
  if(nodes.length!==1||nodes[0].children.length||!nodes[0].textContent.trim())return otherwise;
  return nodes[0].textContent;
 }
 function project(source,byTranscript){
  if(/<!DOCTYPE|<!ENTITY|\u0000/i.test(source))throw Error('Use RSS 2.0 without DTDs or custom entities.');
  const doc=new DOMParser().parseFromString(source,'application/xml'),root=doc.documentElement;
  if(root.localName!=='rss'||root.namespaceURI||root.getAttribute('version')!=='2.0'||doc.querySelector('parsererror'))
   throw Error('Choose an RSS 2.0 export.');
  const channels=children(root,'channel');
  if(channels.length!==1)throw Error('Expected one RSS channel.');
  const items=children(channels[0],'item');
  if(!items.length||items.length>1500)throw Error('Expected 1–1,500 RSS items.');
  const projected=[byTranscript?'podcast-transcript-coverage-pairs':'podcast-pubdate-pairs',...items.map(item=>{
   const guid=value(item,'guid',null);
   if(byTranscript){
    const count=[...item.children].filter(child=>child.localName==='transcript'&&transcriptNamespaces.has(child.namespaceURI)).length;
    if(count>200)throw Error('Use no more than 200 transcript declarations per item.');
    return JSON.stringify([guid,count]);
   }
   const date=value(item,'pubDate','!')?.trim().replace(/\s+/g,' ')??null;
   return JSON.stringify([guid,date!==null&&date.length>90?'?':date]);
  })].join('\n');
  if(projected.length>900000)throw Error('Use a smaller RSS snapshot.');
  return projected;
 }
 const pending=new Set();
 const form=document.getElementById('tool-form');
 form.addEventListener('submit',event=>{
  if(!pending.size)return;
  event.preventDefault();event.stopImmediatePropagation();
  document.getElementById('tool-status').textContent='Wait for the RSS snapshots to finish loading.';
 },true);
 for(const picker of buttons){
  const side=picker.dataset.pubdateSide,field=document.getElementById('f-'+side),status=document.getElementById('pubdate-'+side+'-status');
  if(!field||!status)continue;
  let revision=0;
  const clear=()=>{revision++;pending.delete(side);status.textContent='';};
  picker.closest('main').addEventListener('kit:example-loaded',clear);
  field.addEventListener('input',clear);
  document.getElementById('tool-example')?.addEventListener('click',clear);
  document.getElementById('tool-clear-example')?.addEventListener('click',clear);
  picker.addEventListener('change',async()=>{
   const file=picker.files?.[0];
   if(!file)return;
   const own=++revision;
   pending.add(side);
   document.getElementById('tool-result').hidden=true;
   document.getElementById('tool-output').value='';
   picker.value='';status.textContent='Opening RSS locally…';
   try{
    if(!file.size||file.size>2*1024*1024)throw Error('Use a UTF-8 RSS file of at most 2 MiB.');
    const bytes=await file.arrayBuffer();
    if(own!==revision)return;
    const projected=project(new TextDecoder('utf-8',{fatal:true}).decode(bytes),picker.dataset.pairProjection==='transcript');
    field.value=projected;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent='Snapshot loaded locally.';
   }catch(error){if(own===revision)status.textContent=error.message+' Previous input kept.';}
   finally{if(own===revision)pending.delete(side);}
  });
  picker.disabled=false;
 }
})();
