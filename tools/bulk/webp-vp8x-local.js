'use strict';
(()=>{
  // RFC 9649 §2.7. Never decode or allocate the declared canvas.
  async function readCanvas(file){
    const bytes=new Uint8Array(await file.slice(0,30).arrayBuffer());
    const tag=i=>String.fromCharCode(...bytes.subarray(i,i+4));
    if(bytes.length<12||tag(0)!=='RIFF'||tag(8)!=='WEBP')throw Error('Expected a RIFF WebP file.');
    if(bytes.length<20)throw Error('Incomplete first WebP chunk header.');
    if(['VP8 ','VP8L'].includes(tag(12)))throw Error('The first chunk is a simple WebP bitstream. No leading VP8X canvas fields to read.');
    if(tag(12)!=='VP8X')throw Error('The first chunk must be VP8X for this check.');
    const view=new DataView(bytes.buffer);
    if(view.getUint32(16,true)!==10)throw Error('Expected a 10-byte VP8X payload.');
    const end=view.getUint32(4,true)+8;
    if(end<30||bytes.length<30)throw Error('Incomplete VP8X header inside RIFF.');
    if(end>4294967294||end%2)throw Error('Invalid declared WebP container length.');
    const u24=i=>view.getUint16(i,true)+bytes[i+2]*65536;
    const flags=[[32,'ICC profile'],[16,'alpha'],[8,'Exif'],[4,'XMP'],[2,'animation']]
      .filter(([mask])=>bytes[20]&mask).map(([,label])=>label);
    const warning=end>file.size?'File shorter than declared RIFF size. ':
      end<file.size?'Trailing bytes after declared RIFF end. ':'';
    return {wm:u24(24),hm:u24(27),flags,warning};
  }
  if(typeof module!=='undefined'){module.exports=readCanvas;return;}
  const el=id=>document.getElementById(id);
  const picker=el('vp8x-file'),status=el('vp8x-status'),run=el('tool-run');
  const width=el('f-wm'),height=el('f-hm');
  if(!picker||!width||!height||!run||run.disabled)return;
  let revision=0;
  function reset(){
    ++revision;
    status.textContent='';
    run.disabled=false;
  }
  for(const field of [width,height])field.addEventListener('input',reset);
  for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',reset);
  picker.addEventListener('change',async()=>{
    const file=picker.files?.[0];
    if(!file)return;
    picker.value='';
    width.value=height.value='';
    width.dispatchEvent(new Event('input',{bubbles:true}));
    const token=revision;
    run.disabled=true;
    status.textContent='Reading the first 30 bytes locally…';
    try{
      const result=await readCanvas(file);
      if(token!==revision)return;
      width.value=result.wm;
      height.value=result.hm;
      status.textContent=result.warning+'VP8X feature flags: '+(result.flags.join(', ')||'none')+'. Select Run to check the declared area.';
    }catch(error){
      if(token===revision)status.textContent=error.message;
    }finally{if(token===revision)run.disabled=false;}
  });
  picker.disabled=false;
})();
