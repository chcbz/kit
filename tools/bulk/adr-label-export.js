'use strict';
(()=>{
  const el=id=>document.getElementById(id),button=el('adr-label-download');
  const tool=globalThis.KitPack?.find(t=>t.id==='adr-three-beep');
  if(!button||!tool?.audacityPoints)return;
  button.addEventListener('click',()=>{
    if(el('tool-result').hidden)return;
    const start=el('f-start'),input={start:start.value};
    try{
      if(tool.run(input)!==el('tool-output').value)throw Error('Run again before exporting.');
      const normalized=start.value.replace('.',',');
      const example=[tool.fields[0][2],start.dataset.guideValue].includes(normalized);
      const url=URL.createObjectURL(new Blob([tool.audacityPoints(input)],{type:'text/plain;charset=utf-8'}));
      const link=document.createElement('a');
      link.href=url;link.download=example?'adr-point-labels-example.txt':'adr-point-labels.txt';
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      el('tool-status').textContent='Audacity point-label download requested. No audio was generated.';
    }catch{el('tool-status').textContent='Could not export point labels. Run the check again.';}
  });
  button.hidden=false;
})();
