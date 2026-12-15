'use strict';
(()=>{
async function sizes(file,report=()=>{}){
  if(file.size>0xffffffff)throw Error('File exceeds the 32-bit WOFF2 size limit.');
  const header=new DataView(await file.slice(0,48).arrayBuffer());
  if(header.byteLength!==Math.min(file.size,48))throw Error('Incomplete local read.');
  if(header.byteLength>=4&&header.getUint32(0)!==0x774f4632){
    const prefix=String.fromCharCode(...new Uint8Array(header.buffer));
    const text=prefix.replace(/^(?:\xEF\xBB\xBF)?[ \r\n\t]*/,'');
    const detail=/^(?:<!doctype\s+html\b|<html\b)/i.test(text)?
      'Looks like HTML. Check the font URL, redirects and fallback pages.':
      /^export\s+default\b/.test(text)?'Looks like a JavaScript module. Check the CSS font URL and asset loader.':
      prefix.startsWith('wOFF')?'This is a WOFF 1 signature, not WOFF2.':
      /^(?:OTTO|\x00\x01\x00\x00)/.test(prefix)?'Looks like an uncompressed OpenType font.':
      'Check the saved response and its format.';
    throw Error('Missing wOF2 signature. First four bytes (big-endian decimal): '+header.getUint32(0)+'. '+detail);
  }
  if(header.byteLength<48)throw Error('Incomplete WOFF2 header: need at least 48 bytes.');
  if(header.getUint32(8)!==file.size&&String.fromCharCode(...new Uint8Array(header.buffer)).includes('\xEF\xBF\xBD'))
    report(' Header includes EF BF BD and the size differs. Check for a UTF-8 text conversion; this byte sequence alone is not proof.');
  return [header.getUint32(8),file.size,header.getUint32(20)];
}
if(typeof module==='object'&&module.exports){module.exports=sizes;return;}
const get=id=>document.getElementById(id),file=get('woff-file'),status=get('woff-status'),run=get('tool-run');
const fields=['length','observed','compressed'].map(name=>get('f-'+name));
if(!file||!status||!run||run.disabled||fields.some(f=>!f))return;
let revision=0;
function reset(){revision++;status.textContent='';run.disabled=false;}
for(const f of fields)f.addEventListener('input',reset);
for(const id of ['tool-example','tool-clear-example'])get(id)?.addEventListener('click',reset);
file.addEventListener('change',async()=>{
  const input=file.files[0];
  if(!input)return;
  file.value='';
  fields[0].dispatchEvent(new Event('input',{bubbles:true}));
  const token=++revision;
  run.disabled=true;
  status.textContent='Reading header…';
  try{
    let hint='';
    const values=await sizes(input,message=>{hint=message;});
    if(token!==revision)return;
    fields.forEach((f,i)=>{f.value=String(values[i]);});
    fields[0].dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent=(values[0]<48||!values[2]?'Invalid header: length must be at least 48 and totalCompressedSize must be positive.':'Header loaded locally. Select Run to compare.')+hint;
  }catch(error){
    if(token===revision)status.textContent=(error instanceof DOMException?'Cannot read this file.':error.message)+' Previous fields kept. Choose another file or edit the fields to run.';
  }
});
file.disabled=false;
})();
