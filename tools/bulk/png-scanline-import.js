(() => {
  'use strict';
  async function header(file,method){
    const bytes=new Uint8Array(await file.slice(0,33).arrayBuffer());
    const d=new DataView(bytes.buffer);
    if(bytes.length!==33||d.getUint32(0)!==0x89504e47||d.getUint32(4)!==0x0d0a1a0a||
       d.getUint32(8)!==13||d.getUint32(12)!==0x49484452)
      throw Error('Expected a PNG signature and a complete 13-byte IHDR.');
    let c=-1;
    for(const byte of bytes.subarray(12,29)){
      c^=byte;
      for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);
    }
    if((~c>>>0)!==d.getUint32(29))throw Error('IHDR checksum does not match.');
    if(bytes[26]||bytes[27]||bytes[28]>1)throw Error('Unsupported PNG compression, filter or interlace method.');
    if(bytes[28]!==method)throw Error(bytes[28]?'This uses Adam7. Open the Adam7 calculator below.':
      'This PNG is not interlaced. Open the non-interlaced calculator below.');
    return {width:d.getUint32(16),height:d.getUint32(20),type:bytes[25],bits:bytes[24]};
  }
  if(typeof document==='undefined'){module.exports=header;return;}
  const picker=document.getElementById('png-scan-file'),status=document.getElementById('png-scan-status');
  const field=document.getElementById('f-data'),id=document.querySelector('main[data-kit-id]').dataset.kitId;
  const tool=globalThis.KitPack?.find(t=>t.id===id);
  if(!tool||!picker||!Blob.prototype.arrayBuffer)return;
  let revision=0;
  function clear(){revision++;status.textContent='';}
  function set(value){field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));}
  field.addEventListener('input',clear);
  document.addEventListener('kit:example-loaded',clear,true);
  picker.addEventListener('change',async()=>{
    const file=picker.files[0];
    if(!file)return;
    picker.value='';set('');
    const token=revision;
    status.textContent='Reading IHDR locally…';
    try{
      const data=JSON.stringify(await header(file,id==='png-adam7-pass-coverage-review'?1:0),null,2);
      if(token!==revision)return;
      tool.run({data}); // Reuse the release's dimensions and color/depth validation.
      set(data);
      status.textContent='Header loaded locally. Select Run to calculate the expected byte count.';
    }catch(e){
      if(token===revision)status.textContent=e instanceof DOMException?'Could not read this file locally.':e.message;
    }
  });
  picker.disabled=false;
})();
