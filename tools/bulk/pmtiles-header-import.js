'use strict';
(()=>{
  const tool=globalThis.KitPack?.find(t=>t.id==='pmtiles-v3-header-span-readback');
  const el=id=>document.getElementById(id);
  const form=el('tool-form'),file=el('pmtiles-header-file'),status=el('pmtiles-header-status'),run=el('tool-run');
  if(!tool||!file||!form||!status||!run)return;
  let revision=0;
  const invalidate=()=>{revision++;status.textContent='';};
  form.addEventListener('input',event=>{if(event.target!==file)invalidate();});
  for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',invalidate);
  file.addEventListener('change',async()=>{
    const selected=file.files?.[0];if(!selected)return;
    const current=++revision;
    file.value='';
    run.disabled=true;
    status.textContent='Reading the first 127 bytes locally…';
    try{
      if(!Number.isSafeInteger(selected.size)||selected.size<127)throw Error('Choose an archive at least 127 bytes long.');
      const bytes=new Uint8Array(await selected.slice(0,127).arrayBuffer());
      if(current!==revision)return;
      const header=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''),size=String(selected.size);
      tool.run({header,size});
      for(const [id,value] of [['f-header',header],['f-size',size]]){
        const input=el(id);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));
      }
      status.textContent='Header and archive size loaded locally. Review the inputs, then select Run.';
    }catch(error){if(current===revision)status.textContent=error.message+' Existing inputs were kept.';}
    finally{if(current===revision)run.disabled=false;}
  });
  file.disabled=false;
})();
