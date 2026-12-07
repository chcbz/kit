'use strict';
(()=>{
 const ns='http://www.idpf.org/2007/opf',el=id=>document.getElementById(id);
 const children=(node,name)=>Array.from(node.children).filter(e=>e.namespaceURI===ns&&e.localName===name);
 function primaryIds(bytes){
  let xml;
  try{xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('Choose a UTF-8 OPF document.');}
  if(/<!DOCTYPE/i.test(xml))throw Error('DOCTYPE declarations are not supported.');
  const declared=xml.match(/^<\?xml\s[^?]*\bencoding\s*=\s*(['"])([^'"]+)\1/i)?.[2];
  if(declared&&declared.toLowerCase()!=='utf-8')
   throw Error('Choose a UTF-8 OPF document.');
  const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
  if(!root||doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length||
     root.namespaceURI!==ns||root.localName!=='package'||root.getAttribute('version')!=='3.0')
   throw Error('Choose a well-formed EPUB 3 OPF package document.');
  const spines=children(root,'spine'),manifests=children(root,'manifest');
  if(spines.length!==1||manifests.length!==1)throw Error('The OPF must contain exactly one manifest and spine.');
  const refs=children(spines[0],'itemref'),items=children(manifests[0],'item');
  if(refs.length>2000||items.length>5000)throw Error('File exceeds the 2,000 spine reference or 5,000 manifest item limit.');
  const available=new Map(),ids=[];
  for(const item of items){
   const id=item.getAttribute('id');
   if(id)available.set(id,(available.get(id)||0)+1);
  }
  for(const [i,ref] of refs.entries()){
   const linear=ref.getAttribute('linear'),id=ref.getAttribute('idref')||'';
   if(linear!==null&&linear!=='yes'&&linear!=='no')throw Error('Invalid linear attribute at spine position '+(i+1)+'.');
   if(linear==='no')continue;
   if(!id||id.length>160||/[\s\u0000-\u001f\u007f]/.test(id)||available.get(id)!==1)
    throw Error('Expected one unambiguous manifest ID at spine position '+(i+1)+'.');
   ids.push(id);
  }
  if(!ids.length)throw Error('No primary spine IDs were found.');
  if(ids.join('\n').length>160000)throw Error('The primary ID list exceeds 160,000 characters.');
  return ids;
 }
 for(const side of ['planned','delivered']){
  const picker=el('opf-order-'+side),field=el('f-'+side),status=el('opf-order-'+side+'-status');
  if(!picker||!field||!status||el('tool-run')?.disabled)continue;
  let version=0;
  const reset=()=>{version++;status.textContent='';};
  field.addEventListener('input',reset);
  el('tool-example').addEventListener('click',reset);
  window.addEventListener('hashchange',reset);
  picker.addEventListener('change',async()=>{
   const file=picker.files?.[0];picker.value='';
   if(!file)return;
   const token=++version;
   status.textContent='Reading OPF locally. The list is unchanged until the read succeeds.';
   try{
    if(!file.size||file.size>524288)throw Error('Choose a non-empty extracted OPF document up to 512 KiB.');
    const ids=primaryIds(await file.arrayBuffer());
    if(token!==version)return;
    field.value=ids.join('\n');field.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent=ids.length+' primary spine IDs loaded locally. Review the list, then select Run.';
   }catch(error){if(token===version)status.textContent=error.message+' The existing list was kept.';}
  });
  picker.disabled=false;
 }
})();
