'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const form=el('tool-form'),run=el('tool-run'),format=el('f-format');
  const tool=globalThis.KitPack?.find(x=>x.id==='bagit-custom-tag-coverage');
  if(!tool||!form||!run||run.disabled||!format)return;
  const pending=new Map(),edited=new Set();
  const defaults=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
  let writing=false;
  const notice=key=>el('tag-status-'+key);
  function cancel(key){
    pending.delete(key);
    notice(key).textContent='';
  }
  for(const id of ['tool-example','tool-clear-example','tool-quick-example']){
    el(id)?.addEventListener('click',()=>{
      cancel('listed');cancel('inventory');edited.clear();
    });
  }
  form.addEventListener('input',event=>{
    const key=event.target.dataset.field;
    if(!key||writing)return;
    edited.add(key);
    cancel(key==='format'?'listed':key);
  });
  form.addEventListener('submit',event=>{
    if(!pending.size)return;
    event.preventDefault();event.stopImmediatePropagation();
    el('tool-status').textContent='Wait for the selected text files to finish opening.';
  },true);
  function set(key,value){
    const field=el('f-'+key);
    field.value=value;
    field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  for(const key of ['inventory','listed']){
    const raw=key==='listed',picker=el('tag-file-'+key);
    picker.disabled=false;
    picker.addEventListener('change',async()=>{
      const file=picker.files[0];
      if(!file)return;
      picker.value='';
      const token={};
      pending.set(key,token);
      notice(key).textContent='Reading locally…';
      try{
        if(raw&&!/^(?:fictional-)?tagmanifest-sha256\.txt$/i.test(file.name))
          throw Error('Select tagmanifest-sha256.txt, not a payload manifest or a different algorithm.');
        if(!file.size||file.size>480003)throw Error('Choose a nonempty UTF-8 text file up to 120,000 characters.');
        let text;
        try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
        catch{throw Error('Cannot read this file as UTF-8.');}
        if(pending.get(key)!==token)return;
        // Check the selected side alone. The independent input may still be empty.
        tool.compare(raw?{inventory:'placeholder.txt',format:'sha256',listed:text}:
          {inventory:text,format:'paths',listed:''});
        writing=true;
        try{
          const other=raw?'inventory':'listed',peer=el('f-'+other);
          if(!edited.has(other)&&[defaults[other],tool.rawSample[other]].includes(peer.value))set(other,'');
          if(raw)set('format','sha256');
          set(key,text);
          edited.add(key);
        }finally{writing=false;}
        notice(key).textContent=raw?'SHA-256 tag manifest loaded. Confirm the expected paths before running.':
          'Expected paths loaded. Confirm the manifest before running.';
      }catch(error){
        if(pending.get(key)===token)notice(key).textContent=error.message+' File not loaded. Previous input kept.';
      }finally{
        if(pending.get(key)===token)pending.delete(key);
      }
    });
  }
})();
