'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const input=el('sqlite-wal-header-file'),field=el('f-header'),status=el('sqlite-wal-header-status'),run=el('tool-run');
  const tool=globalThis.KitPack?.find(t=>t.id==='sqlite-wal-header-checksum-readback');
  if(!input||!field||!status||!run||!tool)return;
  let revision=0;
  const invalidate=()=>{revision++;run.disabled=false;status.textContent='';};
  field.addEventListener('input',invalidate);
  field.closest('main')?.addEventListener('kit:example-loaded',invalidate);
  for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',invalidate);
  input.addEventListener('change',async()=>{
    const file=input.files?.[0];if(!file)return;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    const id=++revision;
    input.value='';
    run.disabled=true;
    status.textContent='Reading the first 32 bytes locally…';
    try{
      if(file.size<32)throw Error('Choose a saved WAL at least 32 bytes long.');
      const first=new Uint8Array(await file.slice(0,32).arrayBuffer());
      if(id!==revision)return;
      const header=Array.from(first,b=>b.toString(16).padStart(2,'0')).join('');
      tool.run({header});
      field.value=header;field.dispatchEvent(new Event('input',{bubbles:true}));
      status.textContent='WAL header loaded locally. Select Run to check it.';
    }catch(error){if(id===revision)status.textContent=error.message+' Existing input was kept. Open another file or edit the kept header to run again.';}
  });
  input.disabled=false;
})();
