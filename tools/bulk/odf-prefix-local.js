'use strict';
(()=>{
async function prefix(file){
  const bytes=[];
  async function take(n){
    const start=bytes.length;
    if(start+n>4000)throw Error('Opening record exceeds the 4,000-byte read limit.');
    if(start+n>file.size)throw Error('Incomplete ZIP header, name or stored MIME payload.');
    const buf=await file.slice(start,start+n).arrayBuffer();
    if(buf.byteLength!==n)throw Error('Incomplete local read.');
    bytes.push(...new Uint8Array(buf));
    return new DataView(buf);
  }
  const h=await take(30);
  if(h.getUint32(0,true)!==0x04034b50)throw Error('Expected a ZIP local header at byte zero. Flat XML is not a package.');
  const n=h.getUint16(26,true);
  if(n)await take(n);
  const mime=n===8&&String.fromCharCode(...bytes.slice(30))==='mimetype';
  const size=h.getUint32(18,true);
  if(mime&&h.getUint16(8,true)===0&&h.getUint16(28,true)===0&&
     !(h.getUint16(6,true)&9)&&size>0&&size===h.getUint32(22,true))await take(size);
  return bytes.map(b=>b.toString(16).padStart(2,'0')).join(' ');
}
if(typeof module==='object'&&module.exports){module.exports=prefix;return;}
const get=id=>document.getElementById(id),picker=get('odf-file'),info=get('odf-status'),field=get('f-data'),run=get('tool-run');
if(!picker||!info||!field||!run||run.disabled)return;
let revision=0;
function cancel(){revision++;info.textContent='';run.disabled=false;}
field.addEventListener('input',cancel);
for(const id of ['tool-example','tool-clear-example'])get(id)?.addEventListener('click',cancel);
picker.addEventListener('change',async()=>{
  const file=picker.files[0];
  if(!file)return;
  picker.value='';
  field.dispatchEvent(new Event('input',{bubbles:true}));
  const token=++revision;
  run.disabled=true;info.textContent='Reading opening bytes locally…';
  try{
    const hex=await prefix(file);
    if(token!==revision)return;
    field.value=hex;
    field.dispatchEvent(new Event('input',{bubbles:true}));
    info.textContent='Loaded '+(hex.length+1)/3+' opening bytes. Select Run to inspect the first member.';
  }catch(e){
    if(token===revision)info.textContent=(e instanceof DOMException?'Cannot read this file.':e.message)+' Previous bytes kept. Edit the field or choose another file before running.';
  }
});
picker.disabled=false;
})();
