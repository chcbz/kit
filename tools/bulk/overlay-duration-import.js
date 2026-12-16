'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const tool=globalThis.KitPack?.find(t=>t.id==='epub-overlay-duration-total-tieout');
  const picker=el('duration-file'),status=el('duration-status'),run=el('tool-run');
  const fields=['total','parts','anchors'].map(k=>el('f-'+k));
  if(!picker||!status||!run||!tool?.readOverlayTimes||!globalThis.KitEpubZip)return;
  let revision=0;
  function cancel(){
    revision++;
    status.textContent='';
    run.disabled=false;
  }
  for(const field of fields)field.addEventListener('input',cancel);
  el('tool-example').addEventListener('click',cancel);
  el('tool-clear-example')?.addEventListener('click',cancel);
  picker.addEventListener('change',async()=>{
    const file=picker.files[0];if(!file)return;
    picker.value='';
    const current=++revision,stale=()=>current!==revision;
    run.disabled=true;
    el('tool-result').hidden=true;
    el('tool-status').textContent='';
    status.textContent='Checking declarations locally…';
    try{
      const data=await tool.readOverlayTimes(file,stale);
      if(stale())return;
      fields[0].value=data.total;
      fields[1].value=data.parts;
      fields[2].value='';
      fields[0].dispatchEvent(new Event('input',{bubbles:true}));
      status.textContent='Loaded '+data.parts.split('\n').length+' overlay durations in manifest order. Optional anchors cleared. Select Run to compare.';
    }catch(error){
      if(!stale())status.textContent=(error.name==='Error'?error.message:'Could not read the selected file.')+' Previous inputs kept; not results for this file.';
    }finally{if(!stale())run.disabled=false;}
  });
  picker.disabled=false;
})();
