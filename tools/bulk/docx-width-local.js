'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const file=el('width-file'),status=el('width-read'),run=el('tool-run');
 const grid=!!el('f-widths');
 const fields=(grid?['widths','budget']:['w','h','edges']).map(k=>el('f-'+k));
 if(!file||!run||run.disabled||!globalThis.KitWordDocumentZip||fields.some(x=>!x))return;
 function read(bytes){
  let xml;
  try{xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
  catch{throw Error('Expected UTF-8 Word document XML.');}
  if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(xml))throw Error('DTD and entity declarations are not supported.');
  const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement,ns=root.namespaceURI;
  if(!['http://schemas.openxmlformats.org/wordprocessingml/2006/main','http://purl.oclc.org/ooxml/wordprocessingml/main'].includes(ns)||
    root.localName!=='document'||doc.getElementsByTagNameNS('*','parsererror').length)
   throw Error('Select the main Word document XML or its DOCX.');
  const children=(n,key)=>Array.from(n.children).filter(c=>c.namespaceURI===ns&&c.localName===key);
  function one(n,key){
   const all=children(n,key);
   if(all.length!==1)throw Error('Expected one direct '+key+' element. Use manual fields for other layouts.');
   return all[0];
  }
  function value(n,key){
   const v=n.getAttributeNS(ns,key);
   if(!/^\d{1,10}$/.test(v)||Number(v)>2147483647)
    throw Error('Expected an explicit nonnegative integer in '+n.localName+'/@'+key+'.');
   return Number(v);
  }
  const body=one(root,'body');
  if(doc.getElementsByTagNameNS(ns,'sectPr').length!==1)
   throw Error('Expected one section. Enter the bounds of the relevant section manually.');
  const section=one(body,'sectPr'),size=one(section,'pgSz'),m=one(section,'pgMar');
  const w=value(size,'w'),h=value(size,'h');
  const edges=['left','right','top','bottom'].map(k=>value(m,k));
  if(!w||!h)throw Error('Page width and height must be positive.');
  if(!grid)return {w,h,edges:edges.join(',')};
  if(doc.getElementsByTagNameNS(ns,'tbl').length!==1)
   throw Error('Expected one body table and no nested tables. Use the manual fields for multiple tables.');
  const cols=children(section,'cols');
  if(cols.length>1||cols.some(c=>children(c,'col').length>1||c.hasAttributeNS(ns,'num')&&value(c,'num')!==1)||
     m.hasAttributeNS(ns,'gutter')&&value(m,'gutter')!==0)
   throw Error('Use a manual reference budget for columns or a gutter.');
  const widths=children(one(one(body,'tbl'),'tblGrid'),'gridCol').map(c=>value(c,'w'));
  if(!widths.length||widths.length>500)throw Error('Expected 1–500 explicit grid columns.');
  const budget=w-edges[0]-edges[1];
  if(budget<=0||h<=edges[2]+edges[3])throw Error('No positive base body rectangle.');
  return {widths:widths.join(','),budget};
 }
 // Keep the article's corrected grid out of non-example runs too.
 if(grid){
  fields[0].dataset.alternateGuideValue='3200,3060,3100';
  fields[1].dataset.alternateGuideValue='9360';
 }
 let serial=0;
 function cancel(){serial++;run.disabled=false;status.textContent='';}
 for(const field of fields)field.addEventListener('input',cancel);
 for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',cancel);
 file.addEventListener('change',async()=>{
  const pick=file.files[0];if(!pick)return;
  file.value='';
  for(const field of fields){field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));}
  const token=++serial;
  run.disabled=true;status.textContent='Reading locally…';
  try{
   const packed=/\.docx$/i.test(pick.name)||new Uint8Array(await pick.slice(0,4).arrayBuffer()).join(',')==='80,75,3,4';
   if(!packed&&pick.size>524288)throw Error('Choose main XML up to 512 KiB.');
   const bytes=packed?await globalThis.KitWordDocumentZip(pick,()=>token!==serial,globalThis.KitWordMainPart):await pick.arrayBuffer();
   if(token!==serial)return;
   const values=read(bytes);
   for(const field of fields)field.value=String(values[field.dataset.field]);
   status.textContent=grid?'Grid and base body width loaded. Select Run.':'Stored page size and base margins loaded. Select Run.';
  }catch(e){if(token===serial)status.textContent=e.message;}
  finally{if(token===serial)run.disabled=false;}
 });
 file.disabled=false;
})();
