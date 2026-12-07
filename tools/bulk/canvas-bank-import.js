'use strict';
(()=>{
 const picker=document.getElementById('canvas-cartridge'),field=document.getElementById('f-src');
 const status=document.getElementById('canvas-bank-status'),example=document.getElementById('tool-example');
 const map=document.getElementById('canvas-bank-paths');
 if(!picker||!field||!status||!example||!map||!globalThis.KitCanvasBankZip)return;
 const path=/^non_cc_assessments\/[A-Za-z0-9_-]+\.xml\.qti$/;
 const xmlBase='http://www.w3.org/XML/1998/namespace';
 const manifests=new Set([
  'http://www.imsglobal.org/xsd/imsccv1p1/imscp_v1p1','http://www.imsglobal.org/xsd/imsccv1p2/imscp_v1p1',
  'http://www.imsglobal.org/xsd/imsccv1p3/imscp_v1p1','http://www.imsglobal.org/xsd/imscp_v1p1',
  'http://www.imsproject.org/xsd/imscp_rootv1p1p2'
 ]);
 const kids=(node,key,ns=node.namespaceURI)=>[...node.children].filter(el=>el.localName===key&&el.namespaceURI===ns);
 function xml(bytes){
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(/<!DOCTYPE|<!ENTITY|\u0000/i.test(text))throw Error('Use UTF-8 XML without a DTD or custom entities.');
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length)
   throw Error('An XML document is not well formed.');
  return doc.documentElement;
 }
 async function capture(file,canceled){
  const bundle=await globalThis.KitCanvasBankZip(file,canceled);
  const root=xml(bundle.data),ms=kids(root,'resources');
  if(root.localName!=='manifest'||!manifests.has(root.namespaceURI)||ms.length!==1)
   throw Error('Expected one supported Common Cartridge resources list.');
  const listed=new Set();
  const inspect=el=>{
   if(el.hasAttributeNS(xmlBase,'base'))throw Error('Manifest base overrides are outside this check.');
   const href=el.getAttribute('href')||'';
   if(path.test(href))listed.add(href);
  };
  inspect(root);inspect(ms[0]);
  for(const resource of kids(ms[0],'resource')){
   inspect(resource);
   for(const file of kids(resource,'file'))inspect(file);
  }
  const names=new Set(bundle.names.filter(name=>path.test(name)));
  const positions=[...new Set([...names,...listed])].sort();
  if(positions.length>80)throw Error('This check supports at most 80 scoped QTI positions.');
  const result=['manifest\tshape\titems'];
  for(const name of positions){
   if(canceled())throw Error('Local read canceled.');
   let kind='missing',count=0;
   if(names.has(name)){
    try{
     const doc=xml(await bundle.readBank(name));
     const ns=doc.namespaceURI;
     if(ns!==null&&ns!=='http://www.imsglobal.org/xsd/ims_qtiasiv1p2')kind='other';
     else{
      const banks=doc.localName==='objectbank'?[doc]:doc.localName==='questestinterop'?kids(doc,'objectbank'):[];
      const assessments=doc.localName==='assessment'||doc.localName==='questestinterop'&&kids(doc,'assessment').length>0;
      kind=banks.length?(assessments?'mixed':'bank'):assessments?'assessment':'other';
      count=banks.reduce((n,bank)=>n+kids(bank,'item').length,0);
     }
    }catch{if(canceled())throw Error('Local read canceled.');kind='unreadable';}
   }
   result.push([listed.has(name)?'yes':'no',kind,count].join('\t'));
  }
  return {text:result.join('\n'),positions};
 }
 let rev=0;
 const reset=()=>{rev++;status.textContent='';map.value='';};
 field.addEventListener('input',reset);example.addEventListener('click',reset);
 picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];if(!file)return;
  picker.value='';field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));
  const current=rev;
  status.textContent='Inspecting local cartridge metadata…';
  try{
   const {text,positions}=await capture(file,()=>current!==rev);
   if(current!==rev)return;
   field.value=text;field.dispatchEvent(new Event('input',{bubbles:true}));
   map.value=positions.map((name,i)=>(i+1)+'  '+name).join('\n');
   status.textContent='Inventory loaded locally. Select Run.';
  }catch(error){if(current===rev)status.textContent=error.message;}
 });
 picker.disabled=false;
})();
