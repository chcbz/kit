'use strict';
(()=>{
 const el=id=>document.getElementById(id),field=el('f-units'),file=el('utf16-file'),order=el('utf16-order');
 const quoted=el('utf16-json'),convert=el('utf16-convert'),status=el('utf16-source-status'),run=el('tool-run');
 if(!field||!file||!order||!quoted||!convert||!status||!run||run.disabled)return;
 let revision=0;
 function cancel(){
  revision++;
  status.textContent='';
  run.disabled=false;
 }
 function update(text,message){
  field.value=text;
  field.dispatchEvent(new Event('input',{bubbles:true}));
  status.textContent=message;
 }
 const hex=n=>n.toString(16).toUpperCase().padStart(4,'0');
 function openJSON(){
  cancel(); update('','');
  try{
   const value=JSON.parse(quoted.value);
   if(typeof value!=='string')throw Error();
   if(!value.length||value.length>12000){
    status.textContent='Use a nonempty JSON string with at most 12,000 decoded code units.';
    return;
   }
   const units=[];
   for(let i=0;i<value.length;i++)units.push(hex(value.charCodeAt(i)));
   update(units.join(' '),'JSON string loaded. Run to check zero-based positions in the decoded string, not in its escape sequences.');
  }catch{status.textContent='Paste one JSON string including both double quotes, not an object or array.';}
 }
 async function openFile(){
  const f=file.files[0];
  if(!f)return;
  file.value='';quoted.value='';
  update('','Reading locally…');
  const token=++revision;
  run.disabled=true;
  try{
   if(!f.size||f.size>24002||f.size%2)throw Error('Choose a nonempty UTF-16 file of even byte length, up to 24,000 bytes plus a possible BOM.');
   const bytes=new DataView(await f.arrayBuffer());
   if(token!==revision)return;
   const first=bytes.getUint16(0),bom=first===0xfeff?'be':first===0xfffe?'le':'';
   const endian=bom||order.value;
   if(!endian)throw Error('No byte order mark. Confirm LE or BE, then select the file again.');
   if(bom&&order.value&&order.value!==bom)throw Error('The selected byte order conflicts with the BOM. Check your source.');
   const offset=bom?2:0;
   if(f.size===offset||f.size-offset>24000)throw Error('Use 1 to 12,000 code units after the optional BOM.');
   const units=[];
   for(let i=offset;i<f.size;i+=2)units.push(hex(bytes.getUint16(i,endian==='le')));
   update(units.join(' '),'UTF-16'+endian.toUpperCase()+(bom?' · BOM skipped.':' · no BOM.')+' Run to check. File byte offset = '+offset+' + 2 × reported position.');
  }catch(error){if(token===revision)status.textContent=error.name==='Error'?error.message:'Unable to read this local file.';}
  finally{if(token===revision)run.disabled=false;}
 }
 field.addEventListener('input',cancel);
 order.addEventListener('change',()=>{cancel();status.textContent='Byte order applies to the next file only. Select it again to replace existing units.';});
 quoted.addEventListener('input',()=>{cancel();update('','Choose Convert to load the new string.');});
 for(const id of ['tool-example','tool-clear-example','tool-quick-example']){
  el(id)?.addEventListener('click',()=>{cancel();quoted.value='';});
 }
 file.addEventListener('change',openFile);
 convert.addEventListener('click',openJSON);
 for(const node of [file,order,quoted,convert])node.disabled=false;
})();
