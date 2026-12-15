'use strict';
(()=>{
  const limit=1024*1024;
  function windows(bytes){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(bytes.length<8||view.getUint32(0,true)!==20000630)throw Error('Choose an OpenEXR file.');
    const flags=view.getUint32(4,true);
    if((flags&255)!==2||(flags&~0x6ff)!==0)throw Error('Use manual bounds for multipart, deep or unsupported EXR files.');
    const maxName=flags&1024?255:31;
    const need=end=>{if(end>bytes.length||end>limit)throw Error('Incomplete EXR header or header exceeds 1 MiB.');};
    let i=8;
    function name(){
      const start=i;
      for(;;){
        need(i+1);
        if(bytes[i++]===0)return String.fromCharCode(...bytes.subarray(start,i-1));
        if(i-start>maxName)throw Error('Invalid EXR attribute name or type.');
      }
    }
    const result={};
    for(;;){
      const key=name();
      if(!key)break;
      const type=name();
      if(!type)throw Error('Missing EXR attribute type.');
      need(i+4);
      const size=view.getInt32(i,true);i+=4;
      if(size<0)throw Error('Negative EXR attribute length.');
      need(i+size);
      if(key==='pixelAspectRatio'){
        const ratio=type==='float'&&size===4?view.getFloat32(i,true):NaN;
        // Preserve independent window evidence if this attribute is unusable.
        result.aspect=!Object.hasOwn(result,'aspect')&&Number.isFinite(ratio)&&ratio>0?ratio:null;
      }
      if(key==='displayWindow'||key==='dataWindow'){
        const field=key==='dataWindow'?'data':'display';
        if(type!=='box2i'||size!==16||result[field])throw Error('Expected one box2i for '+key+'.');
        const box=[0,4,8,12].map(offset=>view.getInt32(i+offset,true));
        if(box[0]>box[2]||box[1]>box[3])throw Error('Reversed '+key+' bounds.');
        result[field]=box.join(',');
      }
      i+=size;
    }
    if(!result.display||!result.data)throw Error('Both displayWindow and dataWindow are required.');
    return result;
  }
  if(typeof module!=='undefined'&&module.exports){module.exports=windows;return;}
  const el=id=>document.getElementById(id),file=el('exr-file'),status=el('exr-read'),run=el('tool-run');
  const fields=['display','data'].map(key=>el('f-'+key));
  if(!file||!run||run.disabled||fields.some(x=>!x))return;
  let revision=0;
  const cancel=()=>{revision++;run.disabled=false;status.textContent='';};
  for(const field of fields)field.addEventListener('input',cancel);
  for(const button of el('exr-import').querySelectorAll('[data-kit-demo]'))
    button.addEventListener('click',cancel,true);
  for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',cancel);
  file.addEventListener('change',async()=>{
    const pick=file.files[0];
    if(!pick)return;
    file.value='';
    for(const field of fields){field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));}
    const ticket=++revision;
    status.textContent='Reading the header locally…';run.disabled=true;
    try{
      const bytes=await pick.slice(0,limit).arrayBuffer();
      if(ticket!==revision)return;
      const result=windows(new Uint8Array(bytes));
      for(const field of fields)field.value=result[field.dataset.field];
      const ratio=result.aspect;
      const aspect=ratio===undefined?'pixelAspectRatio not found; no ratio assumed.':
        ratio===null?'Invalid or duplicate pixelAspectRatio; ratio unknown.':
        'Pixel width / height: '+ratio+' ('+(ratio===1?'square':ratio>1?'wider than tall':'taller than wide')+').';
      status.textContent='Both windows loaded. '+aspect+' Select Run to compare them.';
    }catch(e){if(ticket===revision)status.textContent=e.message;}
    finally{if(ticket===revision)run.disabled=false;}
  });
  file.disabled=false;
})();
