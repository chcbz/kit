'use strict';
(()=>{
 const get=id=>document.getElementById(id);
 const picker=get('enclosure-rss-input'),field=get('f-src'),status=get('enclosure-rss-status');
 const tool=globalThis.KitPack?.find(t=>t.id==='podcast-rss-enclosure-attribute-check');
 if(!picker||!field||!status||!tool)return;
 const children=(node,name)=>[...node.children].filter(el=>el.localName===name&&!el.namespaceURI);
 let revision=0,pending=false;
 const audit=get('length-audit'),item=get('length-item'),audio=get('length-file'),result=get('length-result');
 let sizes=[];
 function compare(){
   const pos=Number(item.value);
   if(!/^[1-9]\d{0,3}$/.test(item.value)||pos>sizes.length){
     audio.disabled=true;result.textContent='Enter an item from 1 to '+sizes.length+'.';return;
   }
   const size=sizes[pos-1],file=audio.files[0];
   audio.disabled=false;
   const declared=typeof size==='bigint';
   let message=declared?'Declared: '+size+' bytes.':size+'.';
   if(file){
     if(!Number.isSafeInteger(file.size)){result.textContent=message+' Local size cannot be compared exactly.';return;}
     message+=' Local: '+file.size+' bytes.';
     if(declared){
       const diff=BigInt(file.size)-size;
       message+=diff===0n?' Byte counts match.':' Local file is '+(diff<0n?-diff:diff)+' bytes '+(diff<0n?'smaller':'larger')+'.';
     }
   }
   result.textContent=message;
 }
 item.addEventListener('input',()=>{audio.value='';compare();});
 audio.addEventListener('change',compare);
 function showAudit(groups){
   sizes=groups.map(entries=>{
     if(entries.length!==1)return entries.length?'Multiple enclosures':'No enclosure';
     const value=entries[0][1];
     if(value===null)return 'Missing length';
     if(!/^[0-9]{1,30}$/.test(value))return 'Invalid length';
     return BigInt(value)===0n?'Zero length':BigInt(value);
   });
   const count=label=>sizes.filter(size=>size===label).length;
   get('length-counts').textContent=sizes.length+' items. Single enclosures: missing length '+count('Missing length')+', zero '+count('Zero length')+', other invalid '+count('Invalid length')+'.';
   item.value='1';audit.hidden=false;compare();
 }
 const reset=()=>{revision++;pending=false;status.textContent='';sizes=[];audit.hidden=true;audio.value='';result.textContent='';};
 field.addEventListener('input',reset);
 document.addEventListener('kit:example-loaded',reset,true);
 for(const id of ['tool-example','tool-quick-example','tool-clear-example'])get(id)?.addEventListener('click',reset);
 picker.form.addEventListener('submit',event=>{
  if(!pending)return;
  event.preventDefault();event.stopImmediatePropagation();
  status.textContent='Wait for the local RSS read to finish.';
 },true);
 picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];picker.value='';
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
   const items=children(channels[0],'item');
   if(!items.length||items.length>1500)throw Error('Choose a feed with 1–1,500 items.');
   const groups=items.map(item=>children(item,'enclosure').map(element=>
     ['url','length','type'].map(name=>element.getAttribute(name))));
   const rows=tool.projectItems(groups);
   const projection=['enclosure_count,url,length,type',...rows].join('\n');
   const generators=children(channels[0],'generator');
   const generator=generators.length===1?generators[0].textContent:'';
   field.value=generator==='Kit fictional migration lab 2026-12-05'?tool.markEnclosureLab(projection):
     generator==='Kit fictional enclosure cases 2026-12-15'?tool.markExampleFeed(projection):projection;
   field.dispatchEvent(new Event('input',{bubbles:true}));
   showAudit(groups);
   status.textContent='RSS read locally. Select Run to check the item positions.';
  }catch(error){if(request===revision)status.textContent=error.message+' Previous input kept.';}
  finally{if(request===revision)pending=false;}
 });
 picker.disabled=false;
})();
