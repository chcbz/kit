(() => {
  'use strict';
  // A bounded central-directory read, not an extractor or a local-header consistency check.
  function check(ok,reason='Incomplete or inconsistent ZIP directory.'){
    if(!ok)throw new Error(reason);
  }
  async function paths(file){
    const size=file.size;
    async function read(start,length){
      check(start>=0&&start+length<=size);
      const data=await file.slice(start,start+length).arrayBuffer();
      check(data.byteLength===length);
      return new DataView(data);
    }
    const base=Math.max(0,size-65557),tail=await read(base,size-base);
    let end=-1;
    for(let i=tail.byteLength-22;i>=0;i--){
      if(tail.getUint32(i,true)===0x06054b50&&i+22+tail.getUint16(i+20,true)===tail.byteLength){
        check(end===-1,'Ambiguous ZIP end records.');end=i;
      }
    }
    check(end!==-1,'No ordinary ZIP end record found.');
    const count=tail.getUint16(end+10,true),length=tail.getUint32(end+12,true),start=tail.getUint32(end+16,true);
    check(tail.getUint32(end+4,true)===0&&tail.getUint16(end+8,true)===count&&
      count<=1000&&length<=1048576&&start!==0xffffffff&&start+length===base+end,
      'Use an ordinary single-disk ZIP with up to 1,000 entries and 1 MiB of directory data.');
    const dir=await read(start,length),rows=[];
    let at=0;
    for(let index=1;index<=count;index++){
      check(at+46<=length&&dir.getUint32(at,true)===0x02014b50);
      check(!dir.getUint16(at+34,true)&&[20,24,42].every(k=>dir.getUint32(at+k,true)!==0xffffffff),
        'Split and ZIP64 entries are not supported.');
      const name=at+46,n=dir.getUint16(at+28,true),stop=name+n+dir.getUint16(at+30,true);
      const next=stop+dir.getUint16(at+32,true);
      check(n>0&&next<=length);
      let body;
      for(let pos=name+n;pos<stop;){
        check(pos+4<=stop);
        const tag=dir.getUint16(pos,true),bytes=dir.getUint16(pos+2,true);
        pos+=4;check(pos+bytes<=stop);
        if(tag===0x7075){
          check(!body,'Duplicate Unicode Path fields in entry '+index+'.');
          check(bytes>=6,'Incomplete Unicode Path field in entry '+index+'.');
          body=new Uint8Array(dir.buffer,pos,bytes);
        }
        pos+=bytes;
      }
      if(body)rows.push({index,utf8:Boolean(dir.getUint16(at+8,true)&0x800),
        name:new Uint8Array(dir.buffer,name,n),body});
      at=next;
    }
    check(at===length);
    return rows;
  }
  if(typeof document==='undefined'){module.exports=paths;return;}
  const el=id=>document.getElementById(id),file=el('zip-path-file'),select=el('zip-path-entry');
  if(!file||!select||!Blob.prototype.arrayBuffer)return;
  const status=el('zip-path-status'),legacy=el('f-legacy'),dump=el('f-dump');
  let rows=[],revision=0,writing=false;
  function clear(){
    if(writing)return;
    revision++;rows=[];select.replaceChildren();select.parentElement.hidden=true;status.textContent='';
  }
  function fill(a,b){
    writing=true;
    try{
      legacy.value=a;dump.value=b;
      for(const field of [legacy,dump])field.dispatchEvent(new Event('input',{bubbles:true}));
    }finally{writing=false;}
  }
  const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  function choose(){
    const row=rows[select.selectedIndex];
    if(!row)return;
    fill(hex(row.name),hex(row.body));
    status.textContent='Entry '+row.index+' loaded. Central UTF-8 flag '+(row.utf8?'set':'clear')+'. Select Run to compare the checksums.';
  }
  select.addEventListener('change',choose);
  for(const field of [legacy,dump])field.addEventListener('input',clear);
  document.addEventListener('kit:example-loaded',clear,true);
  file.addEventListener('change',async()=>{
    const picked=file.files[0];
    if(!picked)return;
    file.value='';clear();fill('','');
    const token=revision;
    status.textContent='Reading the central directory locally…';
    try{
      const found=await paths(picked);
      if(token!==revision)return;
      if(!found.length){
        status.textContent='No 0x7075 field in the central directory. The local headers were not checked.';
        return;
      }
      rows=found;
      select.replaceChildren(...rows.map(r=>new Option('Entry '+r.index)));
      select.parentElement.hidden=rows.length===1;
      choose();
    }catch(error){
      if(token===revision)status.textContent=error instanceof DOMException?'Could not read this file locally.':error.message;
    }
  });
  file.disabled=false;
})();
