'use strict';
(()=>{
 const el=id=>document.getElementById(id),button=el('vcard-refold'),status=el('vcard-refold-status');
 const tool=globalThis.KitPack?.find(t=>t.id==='vcard-folded-line-octet-readback');
 if(!button||!tool?.refold)return;
 const input=el('f-data');
 input.addEventListener('input',()=>{status.textContent='';});
 el('tool-form').addEventListener('submit',()=>{status.textContent='';});
 button.addEventListener('click',()=>{
  if(el('tool-result').hidden)return;
  try{
   const value=tool.refold(input.value);
   const url=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download='refolded-vcard-lines.txt';
   a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
   status.textContent='Prepared '+(value.split('\r\n').length-1)+' physical lines as UTF-8 text with CRLF endings.';
  }catch(error){status.textContent=error.message;}
 });
 button.disabled=false;
})();
