'use strict';
(()=>{
  // Read one nominal Unicode mapping, not a shaped glyph run. Prefer a
  // full-repertoire map and never silently fall back to glyph zero.
  function unicodeGlyph(map,cp){
    function check(ok){if(!ok)throw Error('Malformed Unicode cmap table.');}
    const u16=i=>map.getUint16(i),u32=i=>map.getUint32(i);
    const count=u16(2),header=4+8*count;
    check(u16(0)===0&&header<=map.byteLength);
    let best=0,base=0,format=0;
    for(let i=4;i<header;i+=8){
      const platform=u16(i),encoding=u16(i+2),start=u32(i+4);
      if(!(platform===0&&encoding<=4||platform===3&&(encoding===1||encoding===10)))continue;
      check(start>=header&&start+2<=map.byteLength);
      const kind=u16(start);
      if(kind!==12&&(kind!==4||cp>0xffff))continue;
      if(platform===3&&encoding!==(kind===12?10:1))continue;
      const rank=(kind===12?4:1)+(platform===3?1:0);
      if(rank>best){best=rank;base=start;format=kind;}
    }
    if(!best)throw Error('No supported Unicode cmap for this code point. Try a decimal glyph ID.');
    let previous=-1,glyph=0;
    if(format===12){
      check(base+16<=map.byteLength);
      const groups=u32(base+12),length=u32(base+4);
      check(u16(base+2)===0&&16+12*groups===length&&base+length<=map.byteLength);
      for(let i=base+16;i<base+length;i+=12){
        const start=u32(i),end=u32(i+4);
        check(previous<start&&start<=end&&end<=0x10ffff);
        if(start<=cp&&cp<=end)glyph=u32(i+8)+(cp-start);
        previous=end;
      }
    }else{
      check(base+16<=map.byteLength);
      const length=u16(base+2),n=u16(base+6)/2;
      check(n>0&&Number.isInteger(n)&&16+8*n<=length&&base+length<=map.byteLength);
      for(let j=0;j<n;j++){
        const pos=base+14+2*j,end=u16(pos),start=u16(pos+2+2*n);
        check(previous<start&&start<=end);
        previous=end;
        if(cp<start||cp>end)continue;
        const delta=u16(pos+2+4*n),pointer=pos+2+6*n,offset=u16(pointer);
        if(!offset)glyph=(cp+delta)&65535;
        else{
          const address=pointer+offset+2*(cp-start);
          check(offset%2===0&&address>=base+16+8*n&&address+2<=base+length);
          const raw=u16(address);
          glyph=raw?(raw+delta)&65535:0;
        }
      }
      check(previous===65535);
    }
    if(!glyph)throw Error('No nonzero glyph mapping for this code point. Try a different code point.');
    return glyph;
  }
  async function readLoca(file,id,clip=false){
    if(!file)throw Error('Choose a local TrueType font first.');
    const unicode=/^U\+([0-9a-f]{4,6})$/i.exec(id);
    if(!unicode&&!/^\d{1,5}$/.test(id))throw Error('Enter a decimal glyph ID or a Unicode value such as U+0020.');
    let gid=Number(id);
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
    if(unicode){
      const cp=parseInt(unicode[1],16);
      if(cp>0x10ffff||(cp>=0xd800&&cp<=0xdfff))throw Error('Enter a Unicode scalar value.');
      const cmap=requireTable('cmap',4);
      if(cmap.size>4*1024*1024)throw Error('For cmap tables over 4 MiB use a decimal glyph ID.');
      gid=unicodeGlyph(await view(cmap.offset,cmap.size),cp);
    }
    if(gid>=glyphs)throw Error('Glyph ID must be between 0 and '+(glyphs-1)+'.');
    const width=format?4:2,loca=requireTable('loca',(glyphs+1)*width);
    const pair=await view(loca.offset+gid*width,width*2);
    const lo=format?pair.getUint32(0):pair.getUint16(0);
    const hi=format?pair.getUint32(width):pair.getUint16(width);
    const scale=format?1:2;
    if(lo>hi||hi*scale>glyf.size)throw Error('This loca pair is reversed or extends beyond glyf.');
    const result={format,lo,hi,size:glyf.size,start:glyf.offset+lo*scale,end:glyf.offset+hi*scale};
    if(unicode)result.glyph=gid;
    if(clip){
      // OS/2 uses unsigned positive extents. The glyf header uses signed
      // coordinates and can be absent entirely (e.g. a space).
      if(lo===hi)throw Error('Empty glyph: no stored outline bounds. Try a different glyph.');
      if(result.end-result.start<10)throw Error('Truncated glyph header.');
      const os=requireTable('OS/2',78);
      const win=await view(os.offset+74,4),box=await view(result.start,10);
      if(box.getInt16(0)===0)throw Error('Zero contours: no outline to compare.');
      const min=box.getInt16(4),max=box.getInt16(8);
      if(min>max)throw Error('Stored glyph yMin exceeds yMax.');
      return {glyph:gid,ascent:win.getUint16(0),descent:win.getUint16(2),min,max};
    }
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
  const clip=file.hasAttribute('data-clip');
  const fields=clip?['ascent','descent','min','max']:['format','lo','hi','size'];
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
      el('f-'+fields[0]).dispatchEvent(new Event('input',{bubbles:true}));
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
      const values=await readLoca(file.files[0],gid.value.trim(),clip);
      if(token!==revision)return;
      fill(values);
      if(clip){
        status.textContent='Glyph '+values.glyph+': stored OS/2 and glyf bounds loaded. Select Run to compare both edges.';
        return;
      }
      const m=values.metric;
      const details=m?'Stored advance: '+m.advance+' font units; left side bearing: '+m.bearing+
        ' font units.'+(m.advanceGlyph<(values.glyph??Number(gid.value))?' Width reused from glyph '+m.advanceGlyph+'.':''):
        'Horizontal metrics unavailable.';
      const label=values.glyph?gid.value.trim().toUpperCase()+' → glyph '+values.glyph:'Glyph '+gid.value.trim();
      status.textContent=label+': file bytes ['+values.start+', '+values.end+
        '). '+(values.end-values.start)+' bytes in glyf. '+details+' Select Run for the range relative to glyf.';
    }catch(error){
      if(token===revision)status.textContent=error.message;
    }finally{if(token===revision)run.disabled=false;}
  });
  file.disabled=gid.disabled=read.disabled=false;
})();
