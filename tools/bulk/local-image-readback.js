'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const main=document.querySelector('main[data-kit-id]');
  const picker=main?.querySelector('input[data-kit-local-status]'),status=el(picker?.dataset.kitLocalStatus);
  const capture=el('f-'+(picker?.dataset.kitLocalTarget||'capture')),run=el('tool-run');
  const memberPath=el(picker?.dataset.kitLocalPath);
  const paste=el(picker?.dataset.kitLocalPaste),pasteRead=el(paste?.dataset.kitLocalRead);
  const tool=globalThis.KitPack?.find(t=>t.id===main?.dataset.kitId);
  if(!tool||!picker||!status||!capture||!run||run.disabled)return;
  const demos=picker.hasAttribute('data-kit-local-pause-demos')?[...main.querySelectorAll('[data-kit-demo]')].filter(button=>!button.disabled):[];
  let version=0;
  function invalidate(){
    ++version;
    capture.value='';
    capture.dispatchEvent(new Event('input',{bubbles:true}));
    run.disabled=false;
  }
  if(!capture.readOnly)capture.addEventListener('input',event=>{
    if(!event.isTrusted)return;
    ++version;
    run.disabled=false;
    status.textContent='';
  });
  memberPath?.addEventListener('input',()=>{
    ++version;
    capture.value='';
    capture.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent='Worksheet path changed. Open the file again.';
    run.disabled=false;
  });
  el('tool-example').addEventListener('click',()=>{
    // The example supersedes the pending read. Its stale finally must not
    // touch a later import, so release the Run button here.
    version++;
    status.textContent='';
    run.disabled=false;
    for(const demo of demos)demo.disabled=false;
  });
  for(const demo of demos)demo.addEventListener('click',()=>{status.textContent='';});
  picker.addEventListener('change',()=>{
    const file=picker.files?.[0];
    if(!file)return;
    picker.value='';
    if(paste)paste.value='';
    for(const key of (picker.dataset.kitLocalClear||'').split(' ').filter(Boolean)){
      const field=el('f-'+key);
      if(field)field.value='';
    }
    void ingest(file,'file structure');
  });
  async function ingest(file,label){
    invalidate();
    const token=++version;
    run.disabled=true;status.textContent='Reading '+label+' locally…';
    for(const demo of demos)demo.disabled=true;
    try{
      const value=await tool.readLocal(file,()=>token!==version,memberPath?.value);
      if(token!==version)return;
      capture.value=value;
      picker.dispatchEvent(new Event('kit:local-loaded'));
      status.textContent='Local structure loaded. Select Run to review the findings.';
    }catch(error){if(token===version)status.textContent=error.message;}
    finally{if(token===version){run.disabled=false;for(const demo of demos)demo.disabled=false;}}
  }
  if(paste&&pasteRead){
    paste.addEventListener('input',()=>{
      invalidate();
      pasteRead.disabled=!paste.value.trim();
      status.textContent=paste.value.trim()?'Pasted JSON changed. Select Read pasted JSON.':'';
    });
    pasteRead.addEventListener('click',()=>{
      if(paste.value.trim())void ingest(new File([paste.value],'pasted.json'),'pasted JSON');
    });
    picker.addEventListener('change',()=>{pasteRead.disabled=!paste.value.trim();});
    el('tool-example').addEventListener('click',()=>{
      paste.value='';
      pasteRead.disabled=true;
    });
    paste.disabled=false;
    pasteRead.disabled=!paste.value.trim();
  }
  picker.disabled=false;
})();
