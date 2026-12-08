'use strict';
(() => {
 const el=id=>document.getElementById(id), picker=el('xlsx-literal-file'), path=el('xlsx-literal-path'),
  choice=el('xlsx-literal-tab'), row=el('xlsx-literal-tabs'), status=el('xlsx-literal-status'),
  capture=el('f-capture'), run=el('tool-run');
 const tool=globalThis.KitPack?.find(t=>t.id==='xlsx-worksheet-literal-cell-storage-review');
 if(!tool||run?.disabled||!choice)return;
 const advanced=path.closest('details'), pathHint=document.createElement('small');
 pathHint.id='xlsx-literal-path-help';
 pathHint.textContent='This path is used only once, when this panel is open and the next file you select is an XLSX. Choose the worksheet tab by name for other files.';
 path.insertAdjacentElement('afterend',pathHint);
 path.setAttribute('aria-describedby',pathHint.id);
 const workbookNS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const packageNS='http://schemas.openxmlformats.org/package/2006/relationships';
 const officeNS='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const decode=bytes=>{
  const source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('Workbook metadata with DTD or entity declarations is not supported.');
  const doc=new DOMParser().parseFromString(source,'application/xml');
  if(doc.getElementsByTagNameNS('*','parsererror').length)throw Error('Could not read workbook metadata as XML.');
  return doc.documentElement;
 };
 const child=(parent,ns,name)=>Array.from(parent.children).filter(node=>node.namespaceURI===ns&&node.localName===name);
 let ticket=0,activeFile=null,paths=[];
 const set=value=>{capture.value=value;capture.dispatchEvent(new Event('input',{bubbles:true}));};
 function reset(){
  ticket++;activeFile=null;paths=[];row.hidden=true;choice.replaceChildren();run.disabled=false;
 }
 async function read(file,part,source){
  set('');
  const id=++ticket,canceled=()=>id!==ticket;
  run.disabled=true;status.textContent='Reading '+source+' locally…';
  try{
   const value=await tool.readLocal(file,canceled,part);
   if(!canceled()){set(value);status.textContent='Local structure loaded from '+source+'. Select Run to review the findings.';}
  }catch(error){if(!canceled())status.textContent=error.message;}
  finally{if(!canceled())run.disabled=false;}
 }
 path.addEventListener('input',()=>{reset();set('');status.textContent='Worksheet path changed. Open the file again.';});
 for(const id of ['tool-example','tool-clear-example'])el(id).addEventListener('click',()=>{reset();path.value='';status.textContent='';});
 choice.addEventListener('change',()=>{
  if(activeFile&&choice.value!==''&&paths[Number(choice.value)])
   read(activeFile,paths[Number(choice.value)],'worksheet tab “'+choice.selectedOptions[0].textContent+'”');
  else {ticket++;set('');run.disabled=false;status.textContent='Choose a worksheet tab before running the comparison.';}
 });
 picker.addEventListener('change',async()=>{
  const file=picker.files?.[0];if(!file)return;
  const explicitPart=advanced?.open ? path.value.trim() : '';
  path.value='';
  picker.value='';reset();
  if(!/\.xlsx$/i.test(file.name)){await read(file,'','the uploaded worksheet XML');return;}
  if(explicitPart){
   await read(file,explicitPart,'explicit part path '+explicitPart+' (tab name not checked)');return;
  }
  set('');
  const id=++ticket,canceled=()=>id!==ticket;
  run.disabled=true;status.textContent='Reading workbook tab names locally…';
  try{
   const zip=await globalThis.KitWorksheetListZip(file,canceled);
   if(canceled())return;
   const book=decode(zip.workbook), root=decode(zip.packageRels), rels=decode(zip.relationships), map=new Map();
   const office=child(root,packageNS,'Relationship').filter(r=>r.getAttribute('Type')===officeNS+'/officeDocument');
   if(root.namespaceURI!==packageNS||root.localName!=='Relationships'||office.length!==1||
      !['xl/workbook.xml','/xl/workbook.xml'].includes(office[0].getAttribute('Target'))||
      ![null,'Internal'].includes(office[0].getAttribute('TargetMode')))
    throw Error('This package does not declare the conventional workbook part. Use the exact worksheet part path.');
   if(book.namespaceURI!==workbookNS||book.localName!=='workbook'||rels.namespaceURI!==packageNS||rels.localName!=='Relationships')
    throw Error('Cannot match tabs in this workbook. Enter an exact part path or open extracted worksheet XML.');
   for(const rel of child(rels,packageNS,'Relationship')){
    const id=rel.getAttribute('Id');
    if(!id||map.has(id))throw Error('Workbook relationships must have unique IDs.');
    map.set(id,rel);
   }
   const groups=child(book,workbookNS,'sheets'),seen=new Set(),tabs=[];
   if(groups.length!==1)throw Error('Expected one workbook sheet list.');
   for(const sheet of child(groups[0],workbookNS,'sheet')){
    const name=sheet.getAttribute('name'),rel=map.get(sheet.getAttributeNS(officeNS,'id'));
    if(!rel||rel.getAttribute('Type')!==officeNS+'/worksheet')continue;
    if(!name||seen.has(name))throw Error('Workbook worksheet tab names must be unique and nonempty.');
    seen.add(name);
    if(seen.size>200)throw Error('Too many worksheet tabs. Use an exact worksheet part path.');
    const target=rel.getAttribute('Target')||'', mode=rel.getAttribute('TargetMode');
    const part=target.startsWith('/')?target.slice(1):'xl/'+target;
    if((!mode||mode==='Internal')&&zip.containsWorksheet(part))tabs.push([name,part]);
   }
   if(!tabs.length)throw Error('No supported worksheet tabs found. Enter an exact part path or open extracted worksheet XML.');
   choice.replaceChildren(new Option('Choose a worksheet tab',''),...tabs.map(([name],i)=>new Option(name,String(i))));
   paths=tabs.map(tab=>tab[1]);activeFile=file;row.hidden=false;
   status.textContent='Choose a worksheet tab. No sheet cells have been read yet.';
  }catch(error){if(!canceled())status.textContent=error.message;}
  finally{if(!canceled())run.disabled=false;}
 });
 picker.disabled=false;
})();
