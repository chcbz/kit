'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const form=el('tool-form'),input=el('f-doc'),result=el('tool-result');
 const group=el('json-locate'),select=el('json-duplicate-position'),button=el('json-locate-button');
 const tool=globalThis.KitPack?.find(x=>x.id==='json-i-json-duplicate-member-review');
 if(!form||!input||!result||!group||!select||!button||!tool)return;
 let positions=[],snapshot='';
 form.addEventListener('submit',()=>{
  if(el('tool-run').disabled)return;
  group.hidden=true;positions=[];snapshot='';
  if(result.hidden)return;
  snapshot=input.value;
  positions=tool.duplicatePositions(snapshot).slice(0,80);
  if(!positions.length)return;
  select.replaceChildren(...positions.map(({line,column},i)=>new Option('Line '+line+', column '+column,String(i))));
  group.hidden=false;
 });
 button.addEventListener('click',()=>{
  const selected=positions[Number(select.value)];
  if(!selected||group.hidden||result.hidden||snapshot!==input.value)return;
  input.focus();input.setSelectionRange(selected.start,selected.end);
  el('tool-status').textContent='Selected the repeated key at line '+selected.line+', column '+selected.column+'. Source unchanged.';
 });
})();
