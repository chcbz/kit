'use strict';
(()=>{
 const picker=document.getElementById('new-podcast-feed'),field=document.getElementById('f-tag'),status=document.getElementById('new-podcast-feed-status');
 if(!picker||!field||!status)return;
 const ns='http://www.itunes.com/dtds/podcast-1.0.dtd';
 const children=(node,name,namespace=null)=>[...node.children].filter(el=>el.localName===name&&el.namespaceURI===namespace);
 let revision=0,pending=false;
 const reset=()=>{revision++;pending=false;status.textContent='';};
 field.addEventListener('input',reset);
 for(const id of ['tool-example','tool-quick-example','tool-clear-example'])document.getElementById(id)?.addEventListener('click',reset);
 picker.form.addEventListener('submit',event=>{
  if(!pending)return;
  event.preventDefault();event.stopImmediatePropagation();
  status.textContent='Wait for the local RSS read to finish.';
 },true);
 picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];
  picker.value='';
  if(!file)return;
  const request=++revision;
  pending=true;status.textContent='Reading RSS locally…';
  try{
   if(!file.size||file.size>2*1024*1024)throw Error('Choose a UTF-8 RSS file of at most 2 MiB.');
   const bytes=await file.arrayBuffer();
   if(request!==revision)return;
   const xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   if(/<!DOCTYPE|<!ENTITY|\u0000/i.test(xml))throw Error('Choose RSS 2.0 without DTDs or custom entities.');
   const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
   if(root.localName!=='rss'||root.namespaceURI||root.getAttribute('version')!=='2.0'||doc.querySelector('parsererror'))
    throw Error('Choose an RSS 2.0 export.');
   const channels=children(root,'channel');
   if(channels.length!==1)throw Error('Expected one RSS channel.');
   const tags=children(channels[0],'new-feed-url',ns);
   const value=tags.length===0?'':(tags.length!==1||tags[0].children.length?'!multiple':tags[0].textContent.trim());
   if(value.length>4096||/[\r\n]/.test(value))throw Error('The new-feed-url must be one URL on one line.');
   field.value=value;
   field.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent='RSS read locally. '+(value?'Run to compare the declaration.':'No nonempty channel-level tag was found.');
  }catch(error){if(request===revision)status.textContent=error.message+' Previous input kept.';}
  finally{if(request===revision)pending=false;}
 });
 picker.disabled=false;
})();
