'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const group=el('idml-trim'),width=el('f-width'),height=el('f-height');
  if(!group||!width||!height||el('tool-run')?.disabled)return;
  const swap=el('idml-swap'),undo=el('idml-undo'),note=el('idml-size-status');
  const values=()=>[width.value,height.value];
  let previous=null;
  function update(){
    swap.disabled=!values().every(s=>s.trim())||width.value===height.value;
    undo.disabled=!previous;
  }
  function forget(){
    previous=null;
    note.textContent='';
    update();
  }
  function apply(pair,restore=false){
    const old=values();
    if(old.every((value,i)=>value===pair[i]))return;
    [width.value,height.value]=pair;
    for(const field of [width,height])field.dispatchEvent(new Event('input',{bubbles:true}));
    previous=restore?null:old;
    update();
    note.textContent=(restore?'Previous dimensions restored.':'Dimensions changed.')+
      (el('f-tolerance').value.trim()?' Tolerance unchanged.':' Enter the agreed tolerance before running.');
  }
  for(const button of group.querySelectorAll('[data-trim]')){
    button.addEventListener('click',()=>apply(button.dataset.trim.split('|')));
  }
  swap.addEventListener('click',()=>apply(values().reverse()));
  undo.addEventListener('click',()=>{if(previous)apply(previous,true);});
  for(const field of [width,height])field.addEventListener('input',forget);
  document.querySelector('main').addEventListener('kit:example-loaded',forget);
  el('tool-clear-example')?.addEventListener('click',forget);
  el('f-tolerance').addEventListener('input',()=>{note.textContent='';});
  update();
  group.hidden=false;
})();
