'use strict';
(()=>{
  function decodeLabelFile(bytes,limit){
    const view=new Uint8Array(bytes);
    const utf16le=view[0]===0xff&&view[1]===0xfe, utf16be=view[0]===0xfe&&view[1]===0xff;
    let value;
    try{value=new TextDecoder(utf16le?'utf-16le':utf16be?'utf-16be':'utf-8',{fatal:true}).decode(bytes);}
    catch{throw Error('Choose UTF-8 or UTF-16 text with a byte-order mark.');}
    if(value.includes('\u0000'))throw Error('This is not supported plain label text. Use UTF-8 or marked UTF-16.');
    if(!value.trim())throw Error('This file contains no label text.');
    if(value.length>limit)throw Error('Limit the label input to '+limit.toLocaleString('en-US')+' characters.');
    return value;
  }
  if(typeof module==='object'&&module.exports){module.exports={decodeLabelFile};return;}
  const el=id=>document.getElementById(id);
  const picker=el('audacity-file'),source=el('f-src'),status=el('tool-status');
  const form=el('tool-form'),run=el('tool-run'),example=el('tool-example');
  const tool=globalThis.KitPack?.find(x=>x.id==='audacity-label-ranges');
  if(!picker||!source||!status||!form||!run||run.disabled||!example||!tool)return;
  let revision=0;
  const limit=Number(source.dataset.kitTextLimit)||(source.maxLength>0?source.maxLength:160000);
  const changed=()=>{revision++;};
  form.addEventListener('input',event=>{if(event.target===source)changed();});
  form.addEventListener('submit',()=>{if(!run.disabled)changed();},true);
  example.addEventListener('click',changed);
  picker.addEventListener('change',async()=>{
    const file=picker.files?.[0];
    if(!file)return;
    picker.value='';
    source.dispatchEvent(new Event('input',{bubbles:true}));
    const chosen=revision;
    status.textContent='Reading label text locally…';
    run.disabled=true;
    try{
      if(file.size>limit*4+3)throw Error('This file is too large. Choose a smaller TSV or TXT.');
      let bytes;
      try{bytes=await file.arrayBuffer();}
      catch{throw Error('Could not read this file. Choose it again or paste the label text.');}
      if(chosen!==revision)return;
      const value=decodeLabelFile(bytes,limit);
      // Validate all rows before replacing anything the editor already typed.
      tool.run({src:value});
      source.value=value;
      status.textContent='Label text opened locally. Review it, then select Run.';
    }catch(error){
      if(chosen===revision)status.textContent='No file was loaded; existing text was kept. '+error.message;
    }finally{
      if(chosen===revision)run.disabled=false;
    }
  });
  picker.disabled=false;
})();
