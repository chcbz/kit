'use strict';
(()=>{
 const picker=document.getElementById('podcast-numbering-file'),field=document.getElementById('f-src');
 const status=document.getElementById('podcast-numbering-status'),example=document.getElementById('tool-example');
 if(!picker||!field||!status||!example)return;
 const byDate=picker.dataset.podcastProjection==='pubdate';
 const byTranscript=picker.dataset.podcastProjection==='transcript';
 const byBlock=picker.dataset.podcastProjection==='block';
 const transcriptNamespaces=new Set(['https://podcastindex.org/namespace/1.0',
  'https://github.com/Podcastindex-org/podcast-namespace/blob/main/docs/1.0.md']);
 const itunes='http://www.itunes.com/dtds/podcast-1.0.dtd';
 const children=(node,name,ns=null)=>[...node.children].filter(x=>x.localName===name&&x.namespaceURI===ns);
 const tag=(node,name,syntax)=>{
  const nodes=children(node,name,itunes);
  if(!nodes.length)return '';
  const value=nodes[0].textContent.trim();
  return nodes.length!==1||nodes[0].children.length||!syntax.test(value)?'!':value;
 };
 function extract(xml){
  if(/<!DOCTYPE|<!ENTITY|\u0000/i.test(xml))throw Error('Use a UTF-8 RSS export without DTDs or custom entities.');
  const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
  if(root.localName!=='rss'||root.namespaceURI||root.getAttribute('version')!=='2.0'||doc.querySelector('parsererror'))
   throw Error('Choose an RSS 2.0 feed export.');
  const channels=children(root,'channel');
  if(channels.length!==1)throw Error('Choose an RSS feed with one channel.');
  const [channel]=channels,items=children(channel,'item');
  if(!items.length||items.length>(byBlock?5000:1500))throw Error(byBlock?'Choose a feed with 1–5,000 items.':'Choose a feed with 1–1,500 items.');
  if(byBlock){
   const block=node=>{
    const value=tag(node,'block',/^(yes|no)$/i);
    return value==='!'?'invalid':value?value.toLowerCase():'absent';
   };
   return ['channel_block\t'+block(channel),'item_block',...items.map(block)].join('\n');
  }
  if(byTranscript){
   const langs=children(channel,'language');
   const language=langs.length===1&&!langs[0].children.length?langs[0].textContent.trim():null;
   const rows=['podcast-transcript-inventory',JSON.stringify({language})];
   for(const item of items){
    const tags=[...item.children].filter(el=>el.localName==='transcript'&&transcriptNamespaces.has(el.namespaceURI));
    if(tags.length>40)throw Error('Use no more than 40 transcript declarations per item.');
    rows.push(JSON.stringify(tags.map(el=>['url','type','language','rel'].map(k=>el.getAttribute(k)))));
   }
   const projected=rows.join('\n');
   if(projected.length>500000)throw Error('Use a transcript inventory up to 500,000 characters.');
   return projected;
  }
  if(byDate)return ['pubDate',...items.map(item=>{
   const nodes=children(item,'pubDate');
   if(!nodes.length)return '-';
   const value=nodes[0].textContent.trim().replace(/\s+/g,' ');
   if(nodes.length!==1||nodes[0].children.length||!value)return '!';
   if(value.length>90||value==='!'||value==='-')return '?';
   return value;
  })].join('\n');
  const mode=tag(channel,'type',/^(serial|episodic)$/);
  if(mode==='!')throw Error('The channel should declare at most one serial or episodic itunes:type.');
  return [`show_type\t${mode||'unspecified'}`,'item_type\tseason\tepisode',
   ...items.map(item=>[tag(item,'episodeType',/^(full|trailer|bonus)$/),
    tag(item,'season',/^\d{1,12}$/),tag(item,'episode',/^\d{1,12}$/)].join('\t'))].join('\n');
 }
 let revision=0;
 const cancel=()=>{revision++;status.textContent='';};
 field.addEventListener('input',cancel);
 example.addEventListener('click',cancel);
 picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];
  if(!file)return;
  const current=++revision;
  picker.value='';status.textContent='Opening RSS locally…';
  const limit=byBlock?8:2;
  if(byBlock){
   field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));
   // The synthetic input invalidates any earlier asynchronous selection.
   status.textContent='Opening RSS locally…';
  }
  const reading=byBlock?revision:current;
  try{
   if(!file.size||file.size>limit*1024*1024)throw Error('Use a nonempty RSS file of '+limit+' MiB or less.');
   const bytes=await file.arrayBuffer();
   if(reading!==revision)return;
   const projected=extract(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   field.value=projected;
   field.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent=(byBlock?'Block declarations':byTranscript?'Transcript attributes':byDate?'Date fields':'Numbering fields')+' loaded locally. Select Run to review.';
  }catch(error){if(reading===revision)status.textContent=error.message+(byBlock?'':' Existing input was kept.');}
 });
 picker.disabled=false;
})();
