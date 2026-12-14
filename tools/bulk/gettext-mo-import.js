(() => {
  'use strict';
  const el=id=>document.getElementById(id);
  const picker=el('mo-local'),header=el('f-header'),size=el('f-length'),status=el('mo-status');
  if(!picker||!header||!Blob.prototype.arrayBuffer)return;
  let version=0;
  const cancel=()=>{version++;status.textContent='';};
  const put=(input,value)=>{
    input.value=value;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  };
  for(const field of [header,size])field?.addEventListener('input',cancel);
  document.addEventListener('kit:example-loaded',cancel,true);
  picker.addEventListener('change',async()=>{
    const file=picker.files[0];
    if(!file)return;
    picker.value='';
    put(header,'');
    if(size)put(size,'');
    const token=++version;
    status.textContent='Reading the first 28 bytes locally…';
    try{
      const bytes=new Uint8Array(await file.slice(0,28).arrayBuffer());
      if(token!==version)return;
      if(bytes.length!==28){
        status.textContent='Too short for a 28-byte GNU MO header. Previous inputs cleared.';
        return;
      }
      const magic=new DataView(bytes.buffer).getUint32(0);
      if(magic!==0xde120495&&magic!==0x950412de){
        status.textContent='Not a GNU MO signature. Choose a compiled .mo file, not a .po source. Previous inputs cleared.';
        return;
      }
      put(header,Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join(' '));
      if(size)put(size,String(file.size));
      status.textContent='Loaded the 28-byte header'+(size?' and file size':'')+' locally. Select Run to check.';
    }catch{
      if(token===version)status.textContent='Could not read the header. Choose the file again or paste the header below.';
    }
  });
  picker.disabled=false;
})();
