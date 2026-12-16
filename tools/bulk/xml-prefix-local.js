'use strict';
(()=>{
// Only ASCII code units from a leading XML declaration are needed.
// Do not parse the document or interpret any entity declarations.
async function prefix(file){
  const bytes=new Uint8Array(await file.slice(0,1024).arrayBuffer());
  if(bytes.length!==Math.min(file.size,1024)||bytes.length<4)throw Error('Read at least four bytes from the original XML file.');
  const hex=Array.from(bytes.slice(0,4),x=>x.toString(16).padStart(2,'0')).join(' ');
  const key=hex.replaceAll(' ','');
  if(key.startsWith('504b0304')||key.startsWith('1f8b'))throw Error('Choose uncompressed XML.');
  let start=0,width=1;
  if(/^(0000feff|fffe0000|0000fffe|feff0000|0000003c|3c000000|00003c00|003c0000|4c6fa794)$/.test(key))
    throw Error('Use manual entry for this byte order or encoding.');
  if(key.startsWith('efbbbf'))start=3;
  else if(key.startsWith('fffe')||key.startsWith('feff')){start=2;width=2;}
  else if(key==='3c003f00'||key==='003c003f')width=2;
  const little=key.startsWith('fffe')||key==='3c003f00';
  const view=new DataView(bytes.buffer);
  let text='';
  for(let i=start;i+width<=bytes.length;i+=width){
    const code=width===1?bytes[i]:view.getUint16(i,little);
    if(code>127)break;
    text+=String.fromCharCode(code);
    if(text.endsWith('?>'))break;
    if(text.length===6&&!/^<\?xml[ \t\r\n]/.test(text))break;
  }
  if(!/^<\?xml[ \t\r\n]/.test(text)){
    if(/^<\?xml$/.test(text))throw Error('Incomplete XML declaration. Check the source.');
    return {hex,declared:'',note:'No supported leading XML declaration detected.'};
  }
  const m=/^<\?xml\s+version\s*=\s*(["'])1\.[0-9]+\1(?:\s+encoding\s*=\s*(["'])([A-Za-z][A-Za-z0-9._-]{0,49})\2)?(?:\s+standalone\s*=\s*(["'])(?:yes|no)\4)?\s*\?>$/.exec(text);
  if(!m)throw Error('Cannot read a complete standard XML declaration in the first 1,024 bytes. Check it manually.');
  return {hex,declared:m[3]||'',note:m[3]?'Encoding label found.':'Declaration has no encoding label.'};
}
if(typeof module==='object'&&module.exports){module.exports=prefix;return;}
const get=id=>document.getElementById(id);
const file=get('xml-prefix-file'),status=get('xml-prefix-status'),run=get('tool-run');
const hex=get('f-hex'),label=get('f-declared');
if(!file||!status||!hex||!label||!run||run.disabled)return;
let version=0;
function reset(){version++;status.textContent='';run.disabled=false;}
for(const field of [hex,label])field.addEventListener('input',reset);
for(const id of ['tool-example','tool-clear-example'])get(id)?.addEventListener('click',reset);
file.addEventListener('change',async()=>{
  const input=file.files[0];if(!input)return;
  file.value='';
  hex.value='';label.value='';
  hex.dispatchEvent(new Event('input',{bubbles:true}));
  const token=++version;
  run.disabled=true;status.textContent='Reading local prefix…';
  try{
    const result=await prefix(input);
    if(token!==version)return;
    hex.value=result.hex;label.value=result.declared;
    hex.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent=result.note+' Check the fields and select Run.';
  }catch{
    if(token===version)status.textContent='Could not read a supported prefix or complete declaration. Try manual entry or another file.';
  }
});
file.disabled=false;
})();
