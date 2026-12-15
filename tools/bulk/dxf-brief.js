'use strict';
(()=>{
  const main=document.querySelector('main[data-kit-id="dxf-insunits-handoff-review"]');
  const picker=document.getElementById('dxf-local-file'),brief=document.getElementById('f-expected');
  if(!main||!picker||!brief)return;
  let demo=document.getElementById('tool-clear-example')?.hidden===false;
  main.addEventListener('kit:example-loaded',()=>{demo=true;});
  brief.addEventListener('input',()=>{demo=false;});
  picker.addEventListener('change',()=>{
    if(!demo||!picker.files?.length)return;
    brief.value='';
    demo=false;
  },true);
})();
