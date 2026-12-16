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
  const start=el('f-start'),zero=el('adr-zero'),line=el('adr-line'),apply=el('adr-apply'),notice=el('adr-notice');
  if(!apply||!zero||!line||!start||!notice)return;
  function read(value){
    const m=/^(\d{2}):([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(value.trim());
    if(!m)throw Error('Use HH:MM:SS.mmm for both times. Frame numbers are not milliseconds.');
    return ((Number(m[1])*60+Number(m[2]))*60+Number(m[3]))*1000+Number(m[4]);
  }
  function clock(ms){
    const two=n=>String(Math.floor(n)%60).padStart(2,'0');
    return String(Math.floor(ms/3600000)).padStart(2,'0')+':'+two(ms/60000)+':'+two(ms/1000)+'.'+String(ms%1000).padStart(3,'0');
  }
  let applied=null;
  function reset(){applied=null;notice.textContent='';}
  start.addEventListener('input',reset);
  for(const id of ['tool-example','tool-clear-example','tool-quick-example'])el(id)?.addEventListener('click',reset);
  for(const field of [zero,line]){
    field.addEventListener('input',()=>{
      if(applied===start.value){
        start.value='';
        start.dispatchEvent(new Event('input',{bubbles:true}));
      }
      reset();
    });
    field.addEventListener('keydown',event=>{
      if(event.key==='Enter'&&!event.isComposing){event.preventDefault();apply.click();}
    });
  }
  apply.addEventListener('click',()=>{
    try{
      const ms=read(line.value)-read(zero.value);
      if(ms<0)throw Error('The line precedes project zero. Check that the clocks share a timeline.');
      if(ms<3000)throw Error('Not enough preroll. Include at least three seconds before the line.');
      start.value=clock(ms);
      start.dispatchEvent(new Event('input',{bubbles:true}));
      applied=start.value;
      notice.textContent='Line start set to '+applied+'. Select Run below to place the markers.';
    }catch(error){notice.textContent=error.message+' Line start not replaced.';}
  });
  apply.disabled=false;
})();
