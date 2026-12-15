'use strict';
(()=>{
  async function readLoca(file,id){
    if(!file)throw Error('Choose a local TrueType font first.');
    if(!/^\d{1,5}$/.test(id))throw Error('Enter a decimal glyph ID, not a character or Unicode code point.');
    const gid=Number(id);
    async function view(start,length){
      if(start+length>file.size)throw Error('Truncated TrueType file.');
      const bytes=await file.slice(start,start+length).arrayBuffer();
      if(bytes.byteLength!==length)throw Error('Incomplete local read.');
      return new DataView(bytes);
    }
    const header=await view(0,12),count=header.getUint16(4);
    if(![0x00010000,0x74727565].includes(header.getUint32(0)))
      throw Error('Use a standalone TrueType font, not CFF, WOFF or a collection.');
    if(count<4||count>4095)throw Error('Invalid table count.');
    const directory=await view(12,count*16),tables=new Map();
    for(let i=0;i<count*16;i+=16){
      const tag=String.fromCharCode(...new Uint8Array(directory.buffer,i,4));
      const offset=directory.getUint32(i+8),size=directory.getUint32(i+12);
      if(tables.has(tag))throw Error('Duplicate table tag.');
      if(offset+size>file.size||(size&&offset<12+count*16))throw Error('Invalid table bounds.');
      tables.set(tag,{offset,size});
    }
    let end=12+count*16;
    for(const table of [...tables.values()].filter(t=>t.size).sort((a,b)=>a.offset-b.offset)){
      if(table.offset<end)throw Error('Overlapping tables.');
      end=table.offset+table.size;
    }
    function requireTable(tag,min){
      const t=tables.get(tag);
      if(!t||t.size<min)throw Error('Missing or truncated '+tag+' table.');
      return t;
    }
    const head=requireTable('head',54),maxp=requireTable('maxp',6),glyf=requireTable('glyf',0);
    const format=(await view(head.offset+50,2)).getInt16(0);
    if(format!==0&&format!==1)throw Error('Invalid head.indexToLocFormat.');
    const glyphs=(await view(maxp.offset+4,2)).getUint16(0);
    if(!glyphs)throw Error('No glyphs declared.');
    if(gid>=glyphs)throw Error('Glyph ID must be between 0 and '+(glyphs-1)+'.');
    const width=format?4:2,loca=requireTable('loca',(glyphs+1)*width);
    const pair=await view(loca.offset+gid*width,width*2);
    const lo=format?pair.getUint32(0):pair.getUint16(0);
    const hi=format?pair.getUint32(width):pair.getUint16(width);
    const scale=format?1:2;
    if(lo>hi||hi*scale>glyf.size)throw Error('This loca pair is reversed or extends beyond glyf.');
    const result={format,lo,hi,size:glyf.size,start:glyf.offset+lo*scale,end:glyf.offset+hi*scale};
    // Horizontal metrics are optional for this range check. A missing metric is
    // not a zero advance. Tail glyphs reuse only the last long metric's width.
    const hhea=tables.get('hhea'),hmtx=tables.get('hmtx');
    if(hhea?.size>=36&&hmtx){
      const n=(await view(hhea.offset+34,2)).getUint16(0);
      if(n>0&&n<=glyphs&&hmtx.size>=4*n+2*(glyphs-n)){
        const advanceGlyph=Math.min(gid,n-1);
        const metric=await view(hmtx.offset+4*advanceGlyph,gid<n?4:2);
        const bearing=gid<n?metric.getInt16(2):
          (await view(hmtx.offset+4*n+2*(gid-n),2)).getInt16(0);
        result.metric={advance:metric.getUint16(0),bearing,advanceGlyph};
      }
    }
    return result;
  }
  if(typeof module!=='undefined'){module.exports=readLoca;return;}
  const el=id=>document.getElementById(id);
  const file=el('loca-file'),gid=el('loca-id'),read=el('loca-read'),status=el('loca-status'),run=el('tool-run');
  if(!file||!run||run.disabled)return;
  const fields=['format','lo','hi','size'];
  let revision=0,updating=false;
  function reset(){
    revision++;
    status.textContent='';
    run.disabled=false;
  }
  function fill(values){
    updating=true;
    try{
      for(const key of fields)el('f-'+key).value=values[key]??'';
      el('f-format').dispatchEvent(new Event('input',{bubbles:true}));
    }finally{updating=false;}
  }
  function invalidate(){
    reset();
    fill({});
  }
  file.addEventListener('change',invalidate);
  gid.addEventListener('input',invalidate);
  gid.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();read.click();}
  });
  for(const key of fields)el('f-'+key).addEventListener('input',()=>{
    if(!updating){reset();file.value='';}
  });
  for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',()=>{
    reset();file.value='';gid.value='';
  });
  read.addEventListener('click',async()=>{
    invalidate();
    const token=revision;
    run.disabled=true;
    status.textContent='Reading the selected pair locally…';
    try{
      const values=await readLoca(file.files[0],gid.value.trim());
      if(token!==revision)return;
      fill(values);
      const m=values.metric;
      const details=m?'Stored advance: '+m.advance+' font units; left side bearing: '+m.bearing+
        ' font units.'+(m.advanceGlyph<Number(gid.value)?' Width reused from glyph '+m.advanceGlyph+'.':''):
        'Horizontal metrics unavailable.';
      status.textContent='Glyph '+gid.value.trim()+': file bytes ['+values.start+', '+values.end+
        '). '+(values.end-values.start)+' bytes in glyf. '+details+' Select Run for the range relative to glyf.';
    }catch(error){
      if(token===revision)status.textContent=error.message;
    }finally{if(token===revision)run.disabled=false;}
  });
  file.disabled=gid.disabled=read.disabled=false;
})();
