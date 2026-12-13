'use strict';
(() => {
  const el=id=>document.getElementById(id);
  const panel=el('tool-result'), section=el('proof-lookup'), input=el('proof-slots');
  const status=el('proof-status'), names=el('proof-names');
  if(!panel||!section||!input||!status||!names)return;
  const reset=()=>{
    names.value='';
    el('proof-list').hidden=true;
    status.textContent='';
  };
  const sync=()=>{
    reset();
    input.value='';
    section.hidden=panel.hidden;
  };
  // Only use the latest successful index, never an edited draft or a saved selection.
  new MutationObserver(sync).observe(panel,{attributes:true,attributeFilter:['hidden']});
  sync();
  input.addEventListener('input',reset);
  el('proof-find').addEventListener('click',()=>{
    reset();
    if(panel.hidden)return;
    const lookup=new Map();
    for(const row of el('tool-output').value.split('\n')){
      const m=/^P(\d+) R(\d+) C(\d+) — (.+)$/u.exec(row);
      if(!m){status.textContent='Rebuild the index before looking up positions.';return;}
      lookup.set(m.slice(1,4).join('/'),m[4]);
    }
    const chosen=new Set(),lines=input.value.split('\n');
    for(const [i,line] of lines.entries()){
      if(!line.trim())continue;
      const m=/^P(\d{1,3})\s+R(\d{1,2})\s+C(\d{1,2})$/i.exec(line.trim());
      const error=message=>{status.textContent='Line '+(i+1)+': '+message;};
      if(!m){error('use a position such as P2 R1 C1.');return;}
      const key=m.slice(1).map(Number).join('/');
      if(!lookup.has(key)){error('no proof at that position. Check the page and grid.');return;}
      if(chosen.has(key)){error('that position already appears above.');return;}
      chosen.add(key);
    }
    if(!chosen.size){status.textContent='Enter at least one position.';return;}
    names.value=Array.from(chosen,key=>lookup.get(key)).join('\n');
    el('proof-list').hidden=false;
    status.textContent='Matched positions: '+chosen.size+'. Names follow the selection order.';
  });
  el('proof-select').addEventListener('click',()=>{ names.focus();names.select(); });
})();
