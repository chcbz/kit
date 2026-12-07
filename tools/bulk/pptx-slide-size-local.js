'use strict';
(()=>{
  const el=id=>document.getElementById(id),picker=el('pptx-slide-size-file'),status=el('pptx-slide-size-status'),
    cx=el('f-cx'),cy=el('f-cy'),baseline=el('f-baseline'),run=el('tool-run'),tool=globalThis.KitPack?.find(t=>t.id==='pptx-slide-emu-size-readback');
  if(!picker||!status||!cx||!cy||!baseline||!run||!tool)return;
  const relns='http://schemas.openxmlformats.org/package/2006/relationships';
  const officeTypes=new Set(['http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument','http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument']);
  const presentationNS=new Set(['http://schemas.openxmlformats.org/presentationml/2006/main','http://purl.oclc.org/ooxml/presentationml/main']);
  function root(bytes,label){
    let text;
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('Use UTF-8 '+label+' XML.');}
    if(/<!DOCTYPE/i.test(text))throw Error('DOCTYPE declarations are not supported.');
    const doc=new DOMParser().parseFromString(text,'application/xml');
    const element=doc.documentElement;
    // Chromium may preserve a partially parsed root and insert an XHTML error element.
    if(!element||element.localName==='parsererror'||doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length||
      doc.getElementsByTagNameNS('http://www.w3.org/1999/xhtml','parsererror').length)
      throw Error('The '+label+' is not well-formed XML.');
    return element;
  }
  function presentationPart(bytes){
    const main=root(bytes,'package relationships');
    if(main.localName!=='Relationships'||main.namespaceURI!==relns)throw Error('Expected the package Relationships element.');
    const rels=Array.from(main.children).filter(x=>x.namespaceURI===relns&&x.localName==='Relationship'&&officeTypes.has(x.getAttribute('Type')));
    if(rels.length!==1)throw Error('Expected one package relationship to the main Office document.');
    const rel=rels[0],mode=rel.getAttribute('TargetMode'),target=(rel.getAttribute('Target')||'').replace(/^\//,'');
    if((mode!==null&&mode!=='Internal')||target.length>1024||!target.endsWith('.xml')||
      target.split('/').some(x=>!/^[A-Za-z0-9_.~-]+$/.test(x)||x.endsWith('.')))
      throw Error('Only an unescaped, internal presentation part path is supported.');
    return target;
  }
  function slideSize(bytes){
    const main=root(bytes,'presentation');
    if(main.localName!=='presentation'||!presentationNS.has(main.namespaceURI))throw Error('Expected a PresentationML presentation element.');
    const sizes=Array.from(main.children).filter(x=>x.localName==='sldSz'&&x.namespaceURI===main.namespaceURI);
    if(sizes.length!==1)throw Error('Expected exactly one slide size declaration; no dimensions were assumed.');
    const a=sizes[0].getAttribute('cx'),b=sizes[0].getAttribute('cy');
    tool.run({cx:a,cy:b,ratio:''});
    return [a,b];
  }
  const channels=[
    {picker,status,fields:[cx,cy],clear:['','']},
    {picker:el('pptx-baseline-file'),status:el('pptx-baseline-status'),fields:[baseline],clear:['unreadable']}
  ];
  let internalEdit=false;
  const refresh=()=>{run.disabled=channels.some(ch=>ch.ticket);};
  function set(ch,values){
    internalEdit=true;
    ch.fields.forEach((field,i)=>{field.value=values[i];});
    ch.fields[0].dispatchEvent(new Event('input',{bubbles:true}));
    internalEdit=false;
  }
  function cancel(ch){
    if(internalEdit)return;
    ch.ticket=null;ch.status.textContent='';refresh();
  }
  el('tool-example')?.addEventListener('click',()=>channels.forEach(cancel));
  el('pptx-baseline-clear').addEventListener('click',()=>{cancel(channels[1]);set(channels[1],['']);});
  for(const [i,ch] of channels.entries()){
    for(const input of ch.fields)input.addEventListener('input',()=>cancel(ch));
    ch.picker.addEventListener('change',async()=>{
      const file=ch.picker.files?.[0];if(!file)return;
      ch.picker.value='';
      const token={};ch.ticket=token;
      const canceled=()=>ch.ticket!==token;
      set(ch,ch.clear);refresh();ch.status.textContent='Reading presentation metadata locally…';
      try{
        const sig=new Uint8Array(await file.slice(0,4).arrayBuffer());
        if(canceled())return;
        const zip=/\.pptx$/i.test(file.name)||sig.join(',')==='80,75,3,4';
        if(!zip&&(!file.size||file.size>524288))throw Error('Choose a PPTX or a UTF-8 presentation XML up to 512 KiB.');
        const bytes=zip?await globalThis.KitPresentationZip(file,canceled,presentationPart):await file.arrayBuffer();
        if(canceled())return;
        const sizes=slideSize(bytes);
        set(ch,i?[sizes.join(',')]:sizes);
        ch.status.textContent='Slide dimensions loaded locally. Select Run to see the result.';
      }catch(error){if(!canceled())ch.status.textContent=error.message;}
      finally{if(!canceled()){ch.ticket=null;refresh();}}
    });
    ch.picker.disabled=false;
  }
})();
