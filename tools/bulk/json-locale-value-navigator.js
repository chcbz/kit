'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const form=el('tool-form'),input=el('f-doc'),result=el('tool-result');
 const group=el('locale-value-locate'),select=el('locale-value-position'),button=el('locale-value-select');
 const tool=globalThis.KitPack?.find(t=>t.id==='json-locale-dotted-key-collision-review');
 if(!form||!input||!result||!group||!select||!button||!tool)return;
 let positions=[],snapshot='';
 const clear=()=>{positions=[];snapshot='';select.replaceChildren();group.hidden=true;};
 input.addEventListener('input',clear);
 form.addEventListener('submit',()=>{
  clear();
  if(result.hidden||el('tool-run').disabled)return;
  try{positions=tool.localeValuePositions(input.value);}catch{return;}
  if(!positions.length)return;
  snapshot=input.value;
  select.replaceChildren(...positions.map(({group,line,column},i)=>
    new Option('Group '+group+' · line '+line+', column '+column,String(i))));
  group.hidden=false;
 });
 button.addEventListener('click',event=>{
  if(!event.isTrusted||group.hidden||result.hidden||snapshot!==input.value)return;
  const row=positions[Number(select.value)];
  if(!row)return;
  input.focus();input.setSelectionRange(row.start,row.end);
  el('tool-status').textContent='Selected the original value at line '+row.line+', column '+row.column+'. Nothing copied or changed.';
 });
})();
