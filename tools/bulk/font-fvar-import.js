'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const picker=el('fvar-file'),status=el('fvar-status'),axes=el('f-axes'),run=el('tool-run');
  const tool=globalThis.KitPack?.find(t=>t.id==='variable-font-instance-coordinate-review');
  if(!picker||!status||!axes||!run||run.disabled||!tool)return;
  let revision=0,pending=false;
  function cancel(){
    if(!pending)return;
    revision++;
    pending=false;
    status.textContent='Canceled local font read. Current TSV kept.';
    run.disabled=false;
  }
  el('tool-example').addEventListener('click',cancel);
  axes.addEventListener('input',cancel);
  picker.addEventListener('change',async()=>{
    const file=picker.files?.[0];
    if(!file)return;
    picker.value='';
    const token=++revision;
    pending=true;run.disabled=true;status.textContent='Reading local fvar axes…';
    try{
      const tsv=await tool.readSfntAxes(file);
      if(token!==revision)return;
      pending=false;
      axes.value=tsv;
      axes.dispatchEvent(new Event('input',{bubbles:true}));
      status.textContent='Axes loaded locally. Enter requested values in the fifth column, then select Run.';
    }catch(err){
      if(token===revision)status.textContent=err.message+' Existing TSV kept.';
    }finally{
      if(token===revision){pending=false;run.disabled=false;}
    }
  });
  picker.disabled=false;
})();
