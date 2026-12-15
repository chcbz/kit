'use strict';
(()=>{
// Read the two style fields, not glyphs, names or the rest of the font.
async function readStyleFields(file){
  async function read(start,size){
    if(!Number.isSafeInteger(file.size)||start+size>file.size)throw Error('Truncated font.');
    const buf=await file.slice(start,start+size).arrayBuffer();
    if(buf.byteLength!==size)throw Error('Incomplete local read.');
    return new DataView(buf);
  }
  const header=await read(0,12),n=header.getUint16(4);
  if(![0x00010000,0x4f54544f].includes(header.getUint32(0)))
    throw Error('Choose a single uncompressed TTF or OTF, not WOFF or a collection.');
  if(!n||n>512)throw Error('Expected 1–512 directory entries.');
  const dir=await read(12,16*n),tables=new Map();
  for(let i=0;i<16*n;i+=16){
    const tag=String.fromCharCode(...[0,1,2,3].map(j=>dir.getUint8(i+j)));
    if(tag!=='head'&&tag!=='OS/2')continue;
    if(tables.has(tag))throw Error('Duplicate '+tag+' table.');
    const start=dir.getUint32(i+8),size=dir.getUint32(i+12);
    if(start<12+n*16||start%4||size<(tag==='head'?54:64)||start+size>file.size)
      throw Error('Invalid '+tag+' table bounds.');
    tables.set(tag,{start,end:start+size});
  }
  const head=tables.get('head'),os=tables.get('OS/2');
  if(!head||!os)throw Error('Both head and OS/2 are required.');
  if(head.start<os.end&&os.start<head.end)throw Error('The two tables overlap.');
  const hex=async pos=>(await read(pos,2)).getUint16(0).toString(16).padStart(4,'0').toUpperCase();
  return {selection:await hex(os.start+62),mac:await hex(head.start+44)};
}

function attachStyleReader(){
  const get=id=>document.getElementById(id),file=get('style-file'),status=get('style-status');
  const run=get('tool-run'),selection=get('f-selection'),mac=get('f-mac');
  if(!file||!run||run.disabled||!selection||!mac||!status)return;
  let revision=0;
  function cancel(){
    revision++;
    status.textContent='';
    run.disabled=false;
  }
  for(const field of [selection,mac])field.addEventListener('input',cancel);
  for(const id of ['tool-example','tool-clear-example'])get(id)?.addEventListener('click',cancel);
  file.addEventListener('change',async()=>{
    const input=file.files[0];
    if(!input)return;
    file.value='';
    selection.dispatchEvent(new Event('input',{bubbles:true}));
    const token=++revision;
    run.disabled=true;
    status.textContent='Reading local font flags…';
    try{
      const flags=await readStyleFields(input);
      if(revision!==token)return;
      selection.value=flags.selection;
      mac.value=flags.mac;
      mac.dispatchEvent(new Event('input',{bubbles:true}));
      status.textContent='Both fields loaded locally. Select Run to compare.';
    }catch(error){
      if(revision===token)status.textContent=(error instanceof DOMException?'Cannot read this file.':error.message)+' Previous fields kept. Choose another file or edit the fields before running.';
    }
  });
  file.disabled=false;
}
if(typeof module==='object'&&module.exports)module.exports=readStyleFields;
else attachStyleReader();
})();
