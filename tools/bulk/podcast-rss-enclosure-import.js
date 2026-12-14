'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const picker=el('podcast-rss-file'),status=el('podcast-rss-file-status'),field=el('f-src');
  const tool=globalThis.KitPack?.find(t=>t.id==='podcast-rss-duplicate-enclosure-urls');
  if(!picker||!field||!status||!tool)return;
  let generation=0;
  const cancel=()=>{generation++;status.textContent='';};
  field.addEventListener('input',cancel);
  el('tool-example').addEventListener('click',cancel);
  function urlsFromRss(xml){
    if(/<!DOCTYPE|<!ENTITY|\u0000/i.test(xml))throw Error('Use a UTF-8 RSS export without a DTD or custom entities.');
    const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
    if(!root||root.localName!=='rss'||root.namespaceURI||root.getAttribute('version')!=='2.0'||doc.querySelector('parsererror'))
      throw Error('Choose an RSS 2.0 XML export.');
    const children=(parent,name)=>Array.from(parent.children).filter(n=>n.localName===name&&!n.namespaceURI);
    const channels=children(root,'channel');
    if(channels.length!==1)throw Error('RSS 2.0 needs one channel.');
    const items=children(channels[0],'item');
    if(!items.length||items.length>1500)throw Error('Choose a feed with 1–1,500 items.');
    return items.map(item=>{
      const candidates=children(item,'enclosure');
      if(candidates.length>1)return '!';
      const url=candidates[0]?.getAttribute('url')||'';
      return url?(url==='!'||url==='-'||/[\r\n]/.test(url)?'invalid-url':url):'-';
    }).join('\n');
  }
  picker.addEventListener('change',async()=>{
    const file=picker.files[0];
    if(!file)return;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    const version=++generation;
    picker.value='';
    status.textContent='Reading RSS locally…';
    try{
      if(!file.size||file.size>2*1024*1024)throw Error('Choose a nonempty RSS file of 2 MiB or less.');
      const data=await file.arrayBuffer();
      if(version!==generation)return;
      let xml;
      try{xml=new TextDecoder('utf-8',{fatal:true}).decode(data);}
      catch{throw Error('Choose a UTF-8 RSS export.');}
      const rows=urlsFromRss(xml);
      tool.run({src:rows});
      field.value=rows;
      field.dispatchEvent(new Event('input',{bubbles:true}));
      status.textContent='RSS loaded locally. Select Run to see the item numbers.';
    }catch(error){
      if(version===generation)status.textContent=error.message+' Existing inputs were kept.';
    }
  });
  picker.disabled=false;
})();
