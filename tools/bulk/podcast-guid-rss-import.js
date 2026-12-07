'use strict';
(()=>{
 const confirmation=document.getElementById('guid-serial-confirm');
 const form=document.getElementById('tool-form');
 const pickers=[...document.querySelectorAll('[data-guid-rss-side]')];
 if(!confirmation||!form||!pickers.length)return;
 const ns='http://www.itunes.com/dtds/podcast-1.0.dtd';
 const pending=new Set();
 const children=(node,name,namespace=null)=>[...node.children].filter(el=>el.localName===name&&el.namespaceURI===namespace);
 function scalar(nodes,missing=null){
  if(!nodes.length)return missing;
  return nodes.length===1&&!nodes[0].children.length?nodes[0].textContent:null;
 }
 function number(item,tag){
  const text=scalar(children(item,tag,ns))?.trim()??'';
  return /^\d{1,12}$/.test(text)&&Number(text)>0?String(Number(text)):null;
 }
 function project(xml){
  if(/<!DOCTYPE|<!ENTITY|\u0000/i.test(xml))throw Error('Choose RSS 2.0 without DTDs or custom entities.');
  const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
  if(root.localName!=='rss'||root.namespaceURI||root.getAttribute('version')!=='2.0'||doc.querySelector('parsererror'))
   throw Error('Choose an RSS 2.0 export.');
  const channels=children(root,'channel');
  if(channels.length!==1)throw Error('Expected one RSS channel.');
  const channel=channels[0];
  if(scalar(children(channel,'type',ns))?.trim()!=='serial')throw Error('This export does not declare an unambiguous iTunes serial show. Use the manual TSV inputs.');
  const items=children(channel,'item');
  if(!items.length||items.length>1500)throw Error('Choose a snapshot with 1–1,500 items.');
  const text=['kit-serial-guid-v1',...items.map(item=>{
   const type=scalar(children(item,'episodeType',ns),'full')?.trim();
   const season=number(item,'season'),episode=number(item,'episode');
   const key=type==='bonus'||type==='trailer'?'skip':type!=='full'?'type':season&&episode?season+':'+episode:null;
   const raw=scalar(children(item,'guid'));
   const guid=raw&&raw.length<=1024&&raw.trim()===raw&&!/[\u0000-\u001f\u007f]/u.test(raw)?raw:null;
   return JSON.stringify([key,guid]);
  })].join('\n');
  if(text.length>160000)throw Error('Use a smaller RSS snapshot.');
  return text;
 }
 form.addEventListener('submit',event=>{
  if(!pending.size)return;
  event.preventDefault();
  event.stopImmediatePropagation();
  document.getElementById('tool-status').textContent='Wait for the local RSS read to finish.';
 },true);
 for(const picker of pickers){
  const side=picker.dataset.guidRssSide,field=document.getElementById('f-'+side),status=document.getElementById('guid-'+side+'-status');
  if(!field||!status)continue;
  let revision=0;
  const reset=()=>{revision++;pending.delete(picker);status.textContent='';};
  field.addEventListener('input',reset);
  for(const id of ['tool-example','tool-clear-example','tool-quick-example'])document.getElementById(id)?.addEventListener('click',reset);
  confirmation.addEventListener('change',()=>{reset();picker.disabled=!confirmation.checked;});
  picker.disabled=!confirmation.checked;
  picker.addEventListener('change',async()=>{
   const file=picker.files?.[0];
   picker.value='';
   if(!file||!confirmation.checked)return;
   const own=++revision;
   pending.add(picker);status.textContent='Reading RSS locally…';
   try{
    if(!file.size||file.size>2*1024*1024)throw Error('Choose a UTF-8 RSS file of at most 2 MiB.');
    const bytes=await file.arrayBuffer();
    if(own!==revision)return;
    field.value=project(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    field.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent='Serial RSS loaded locally.';
   }catch(error){if(own===revision)status.textContent=error.message+' Previous input kept.';}
   finally{if(own===revision)pending.delete(picker);}
  });
 }
})();
