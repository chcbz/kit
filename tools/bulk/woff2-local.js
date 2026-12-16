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
      /^version https:\/\/git-lfs\.github\.com\/spec\/v1\r?\n/.test(prefix)?'Git LFS pointer header, not WOFF2 bytes. Check that the build fetched the font object before packaging.':
      prefix.startsWith('wOFF')?'This is a WOFF 1 signature, not WOFF2.':
      /^(?:OTTO|\x00\x01\x00\x00)/.test(prefix)?'Looks like an uncompressed OpenType font.':
      'Check the saved response and its format.';
    throw Error('Missing wOF2 signature. First four bytes (big-endian decimal): '+header.getUint32(0)+'. '+detail);
  }
  if(header.byteLength<48)throw Error('Incomplete WOFF2 header: need at least 48 bytes.');
  if(header.getUint32(8)!==file.size&&String.fromCharCode(...new Uint8Array(header.buffer)).includes('\xEF\xBF\xBD'))
    report(' Header includes EF BF BD and the size differs. Check for a UTF-8 text conversion; this byte sequence alone is not proof.');
  return [header.getUint32(8),file.size,header.getUint32(20),header.getUint16(12)];
}
if(typeof module==='object'&&module.exports){module.exports=sizes;return;}
const get=id=>document.getElementById(id),file=get('woff-file'),status=get('woff-status'),run=get('tool-run');
const fields=['length','observed','compressed','tables'].map(name=>get('f-'+name));
if(!file||!status||!run||run.disabled||fields.some(f=>!f))return;
const code=get('woff-ots'),decoded=get('woff-decoded');
if(code&&decoded){
  code.disabled=false;
  // Inspect the whole paste before maxlength can silently drop a second error.
  // Never copy a request URL or a console prefix into the field or the report.
  code.addEventListener('paste',event=>{
    if(!event.clipboardData)return;
    event.preventDefault();
    const text=event.clipboardData.getData('text/plain').trim();
    let value='';
    if(text.length<=8192){
      const errors=text.match(/\binvalid\s+sfntVersion\b/gi)||[];
      const match=text.match(/\binvalid\s+sfntVersion:\s*([0-9]{1,10})(?=\s|$)/i);
      if(errors.length===1&&match)value=match[1];
      else if(/^[0-9]{1,10}$/.test(text))value=text;
    }
    code.value=value;
    code.dispatchEvent(new Event('input',{bubbles:true}));
    if(!value)decoded.textContent='Paste one invalid sfntVersion error or a single decimal value (up to 8,192 characters per paste).';
  });
  code.addEventListener('input',()=>{
    const raw=code.value.trim();
    if(!raw){decoded.textContent='';return;}
    const match=raw.match(/^(?:(?:OTS parsing error:\s*)?invalid sfntVersion:\s*)?([0-9]{1,10})$/i);
    if(!match||Number(match[1])>0xffffffff){
      decoded.textContent='Enter a decimal value from 0 to 4294967295 or the invalid sfntVersion message.';return;
    }
    const n=Number(match[1]),bytes=[24,16,8,0].map(shift=>(n>>>shift)&255);
    const hex=bytes.map(b=>b.toString(16).toUpperCase().padStart(2,'0')).join(' ');
    const rawPrefix=String.fromCharCode(...bytes);
    const ascii=rawPrefix.replace(/[^\x20-\x7e]/g,'·');
    const hint=/^(<!do|<htm)/i.test(rawPrefix)?'Possible HTML. Check the request path and fallback page.':
      rawPrefix==='vers'?'Possible Git LFS pointer. Check the first line of the saved response for version https://git-lfs.github.com/spec/v1.':
      rawPrefix==='expo'?'Possible JavaScript export. Check the asset URL.':
      rawPrefix==='wOF2'?'WOFF2 signature only. Compare the saved bytes below.':
      rawPrefix==='wOFF'?'WOFF 1 signature, not WOFF2.':
      rawPrefix==='OTTO'||n===65536?'Possible uncompressed OpenType font.':
      'Compare these bytes with the saved response.';
    decoded.textContent=hex+' · ASCII: “'+ascii+'”. '+hint;
  });
}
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
    status.textContent=(values[0]<48||!values[2]?'Invalid header: length must be at least 48 and totalCompressedSize must be positive.':(!values[3]?'Invalid header: numTables is zero. Check the file before continuing.':'Header loaded locally. Select Run to compare.'))+hint;
  }catch(error){
    if(token===revision)status.textContent=(error instanceof DOMException?'Cannot read this file.':error.message)+' Previous fields kept. Choose another file or edit the fields to run.';
  }
});
file.disabled=false;
})();
