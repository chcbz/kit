'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const picker=el('wal-snapshot'),length=el('f-length'),page=el('f-page'),message=el('wal-message'),run=el('tool-run');
  if(!picker||!length||!page||!run||!message)return;
  let revision=0;
  function cancel(){revision++;message.textContent='';run.disabled=false;}
  for(const field of [length,page])field.addEventListener('input',cancel);
  for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',cancel);
  picker.addEventListener('change',async()=>{
    const file=picker.files?.[0];
    if(!file)return;
    picker.value='';
    length.dispatchEvent(new Event('input',{bubbles:true}));
    const current=++revision;
    run.disabled=true;
    message.textContent='Reading locally…';
    try{
      if(file.size<32)throw Error('A WAL header needs at least 32 bytes.');
      const view=new DataView(await file.slice(0,12).arrayBuffer());
      if(current!==revision)return;
      if(![0x377f0682,0x377f0683].includes(view.getUint32(0)))throw Error('Expected a SQLite WAL, not the main database.');
      if(view.getUint32(4)!==3007000)throw Error('Unsupported WAL version.');
      const size=view.getUint32(8);
      if(size<512||size>65536||(size&(size-1)))throw Error('Invalid WAL page size.');
      length.value=String(file.size);
      page.value=String(size);
      for(const field of [length,page])field.dispatchEvent(new Event('input',{bubbles:true}));
      message.textContent='Length and page size loaded. Select Run to count slots.';
    }catch(error){
      if(current!==revision)return;
      message.textContent=(error instanceof DOMException?'Could not read this copy.':error.message)+' Previous fields kept. Edit them or choose another copy.';
    }
  });
  picker.disabled=false;
})();
