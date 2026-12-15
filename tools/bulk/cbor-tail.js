'use strict';
(()=>{
 const el=id=>document.getElementById(id),input=el('f-data'),button=el('cbor-tail');
 const tool=globalThis.KitPack?.find(t=>t.id==='cbor-sequence-item-boundary-review');
 if(!button||!tool||!input)return;
 el('tool-status').after(button);
 let start,end;
 function reset(){button.hidden=true;start=end=undefined;}
 input.addEventListener('input',reset);
 for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',reset);
 el('tool-form').addEventListener('submit',()=>{
  reset();
  if(!el('tool-result').hidden)return;
  const data=input.value;
  try{tool.run({data});}catch(e){
   if(!Number.isInteger(e.tailOffset))return;
   let digits=0;
   for(let i=0;i<data.length;i++){
    if(/\s/.test(data[i]))continue;
    if(digits++===2*e.tailOffset){start=i;break;}
   }
   end=data.trimEnd().length;
   button.hidden=start===undefined;
  }
 });
 button.addEventListener('click',()=>{
  if(button.hidden)return;
  input.focus();
  input.setSelectionRange(start,end);
 });
})();
