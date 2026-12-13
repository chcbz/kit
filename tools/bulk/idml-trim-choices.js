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
  // Group declared point pairs before unit conversion; two close sizes may
  // look identical in rounded mm. Never infer an approved trim from frequency.
  const inventory=el('idml-inventory'),capture=el('f-capture');
  if(inventory&&capture){
    const choices=el('idml-sizes'),summary=el('idml-summary'),info=el('idml-positions');
    // Inspecting another group does not change the comparison inputs.
    choices.addEventListener("input",event=>event.stopPropagation());
    function ranges(numbers){
      const ranges=[];
      for(let i=0;i<numbers.length;i++){
        const first=numbers[i];
        while(numbers[i+1]===numbers[i]+1)i++;
        ranges.push(first===numbers[i]?String(first):first+'–'+numbers[i]);
      }
      return ranges.join(', ');
    }
    function refresh(){
      inventory.hidden=true;
      choices.replaceChildren();
      choices.onchange=null;
      summary.textContent=info.textContent='';
      if(!capture.value)return;
      const {source,spreads}=JSON.parse(capture.value);
      const sizes=new Map();
      let page=0;
      for(const spread of spreads){
        for(const [w,h] of spread){
          const key=w+' × '+h+' pt';
          if(!sizes.has(key))sizes.set(key,{w,h,positions:[]});
          sizes.get(key).positions.push(++page);
        }
      }
      if(!page)return;
      for(const [key,item] of sizes){
        const n=item.positions.length;
        choices.add(new Option(key+' · '+n+(n===1?' page':' pages'),key));
      }
      summary.textContent=(source==='document'?'Document':'Selected spread')+': '+page+
        (page===1?' page':' pages')+' · '+sizes.size+(sizes.size===1?' size':' sizes');
      choices.onchange=()=>{
        const {w,h,positions}=sizes.get(choices.value);
        const pair=scale=>[w,h].map(n=>Number((n*scale).toFixed(4))).join(' × ');
        info.textContent=choices.value+' (approx. '+pair(25.4/72)+' mm or '+pair(1/72)+
          ' in). Page positions: '+ranges(positions)+'.';
      };
      choices.onchange();
      inventory.hidden=false;
    }
    capture.addEventListener('input',refresh);
    el('idml-local-file').addEventListener('kit:local-loaded',refresh);
    document.querySelector('main').addEventListener('kit:example-loaded',refresh);
    refresh();
  }
  group.hidden=false;
})();
