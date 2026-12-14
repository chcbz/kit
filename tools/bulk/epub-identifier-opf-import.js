'use strict';
(() => {
  const el=id=>document.getElementById(id);
  const picker=el('identifier-opf-file'),status=el('identifier-opf-status'),run=el('tool-run');
  const ref=el('f-ref'),ids=el('f-ids');
  if(!picker||!status||!run||run.disabled||!ref||!ids)return;
  const tool=globalThis.KitPack.find(t=>t.id==='epub-package-identifier-reference-readback');
  const opf='http://www.idpf.org/2007/opf',dc='http://purl.org/dc/elements/1.1/';
  const elements=(node,ns,name)=>Array.from(node.children).filter(x=>x.namespaceURI===ns&&x.localName===name);
  const token=s=>s&&s.length<=160&&!/\s/.test(s);
  let version=0;
  const reset=()=>{version++;run.disabled=false;status.textContent='';};
  for(const field of [ref,ids])field.addEventListener('input',event=>{if(event.isTrusted)reset();});
  picker.closest('main').addEventListener('kit:example-loaded',reset);
  picker.addEventListener('change',async()=>{
    const file=picker.files?.[0];
    if(!file)return;
    picker.value='';
    const current=++version;
    ref.value=ids.value='';
    ref.dispatchEvent(new Event('input',{bubbles:true}));
    run.disabled=true;
    status.textContent='Reading package metadata locally…';
    try{
      const zip=/\.epub$/i.test(file.name);
      if(!file.size||(!zip&&file.size>524288))throw Error('Choose an EPUB or a nonempty UTF-8 OPF up to 512 KiB.');
      let prefix='';
      const bytes=zip?await tool.readIdentifierPackage(file,()=>current!==version,value=>{prefix=value;}):await file.arrayBuffer();
      if(current!==version)return;
      let xml;
      try{xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
      catch{throw Error('Re-export the OPF as UTF-8.');}
      const encoding=xml.match(/^\s*<\?xml\s[^?]*?\bencoding\s*=\s*(['"])([^'"]+)\1/i)?.[2];
      if(encoding&&!/^utf-8$/i.test(encoding))throw Error('Use an OPF with a UTF-8 XML declaration.');
      if(/<!DOCTYPE/i.test(xml))throw Error('DOCTYPE is not supported. No external content was opened.');
      const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
      if(!root||root.localName==='parsererror'||['http://www.mozilla.org/newlayout/xml/parsererror.xml','http://www.w3.org/1999/xhtml']
        .some(ns=>doc.getElementsByTagNameNS(ns,'parsererror').length))
        throw Error('The OPF is not well-formed XML.');
      if(root.namespaceURI!==opf||root.localName!=='package'||!['2.0','3.0'].includes(root.getAttribute('version')))
        throw Error('Expected an EPUB 2 or 3 OPF package in the OPF namespace.');
      const metadata=elements(root,opf,'metadata');
      if(metadata.length!==1)throw Error('Expected one top-level OPF metadata element.');
      const key=root.getAttribute('unique-identifier');
      if(!token(key))throw Error('The package unique-identifier is missing or is not one ID.');
      const identifiers=elements(metadata[0],dc,'identifier');
      const other=Array.from(metadata[0].children).filter(x=>x.localName==='identifier'&&x.namespaceURI!==dc).length;
      if(!identifiers.length&&other)throw Error('Identifier elements found outside the Dublin Core namespace. Check the namespace URI, not just the prefix.');
      const list=identifiers.filter(x=>x.hasAttribute('id')).map(x=>x.getAttribute('id'));
      if(!list.length)throw Error('No dc:identifier in metadata declares an ID for this reference.');
      if(list.length>1200||!list.every(token)||list.join('\n').length>60000)
        throw Error('The identifier ID list exceeds the supported size or contains an invalid ID.');
      ref.value=key;ids.value=list.join('\n');
      run.disabled=false;
      const prefixed=identifiers.filter(x=>x.prefix&&x.prefix!=='dc').length;
      status.textContent=(prefix?'Container prefix: '+prefix+'. ':'')+'OPF identifiers loaded locally. Package prefix: '+(root.prefix?'explicit':'default')+
        '. Dublin Core elements with IDs: '+list.length+'. Identifier elements with a prefix other than dc: '+prefixed+
        '. Other-namespace identifiers skipped: '+other+'. Select Run. Report lines refer to the extracted ID list, not XML line numbers.';
    }catch(error){
      if(current===version)status.textContent=error.message+' Choose another EPUB or OPF, or enter the IDs manually.';
    }
  });
  picker.disabled=false;
})();
