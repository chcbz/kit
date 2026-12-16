'use strict';
// DisplayWindow reference cases: ../../docs/exr-coverage.md
// Try the same checks locally: https://kit.chcbz.net/tools/openexr-display-data-window-check/#exr-trace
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
  // Calculate coverage within each file, independent of changes vs the first.
  function coverage(row){
    if(!row)return null;
    const a=row.display.split(',').map(Number),b=row.data.split(',').map(Number);
    // Each inclusive span fits a Number exactly; the product may reach 2^64.
    const span=(lo,hi)=>BigInt(Math.max(0,hi-lo+1));
    const area=r=>span(r[0],r[2])*span(r[1],r[3]);
    const shared=span(Math.max(a[0],b[0]),Math.min(a[2],b[2]))*
      span(Math.max(a[1],b[1]),Math.min(a[3],b[3]));
    return [shared,area(a)-shared,area(b)-shared];
  }
  function compare(rows){
    const first=rows[0];
    if(!first)throw Error('The reference header is unreadable. Select a readable file first.');
    const flags=rows.map((row,i)=>{
      if(!row)return ['unreadable','unknown','unknown','unknown'];
      const change=k=>row[k]===first[k]?'same':'changed';
      return [i?'read':'reference',change('display'),change('data'),
        first.aspect==null||row.aspect==null?'unknown':change('aspect')];
    });
    const count=key=>flags.filter(row=>row[key]==='changed').length;
    const csv='position,status,display_window,data_window,pixel_aspect\r\n'+
      flags.map((row,i)=>[i+1,...row].join(',')+'\r\n').join('');
    const summary=rows.length+' files vs file 1. Display changes: '+count(1)+
      '. Data changes: '+count(2)+'. Aspect changes: '+count(3)+'. Unreadable: '+
      flags.filter(row=>row[0]==='unreadable').length+'. Aspect comparisons unavailable: '+
      flags.filter(row=>row[3]==='unknown').length+'.';
    const pixels=rows.map(coverage);
    const coverageCsv='position,status,shared_pixels,display_outside_data,data_outside_display\r\n'+
      pixels.map((counts,i)=>[i+1,...(counts?['read',...counts]:['unreadable','','',''])].join(',')+'\r\n').join('');
    const countFiles=predicate=>pixels.filter(p=>p&&predicate(...p)).length;
    const totals=' Files with uncovered display pixels: '+countFiles((_,missing)=>missing>0n)+
      '. With data beyond display: '+countFiles((_,m,extra)=>extra>0n)+
      '. With no overlap: '+countFiles(shared=>shared===0n)+'.';
    return {flags,csv,coverageCsv,summary:summary+totals};
  }
  windows.compare=compare;
  if(typeof module!=='undefined'&&module.exports){module.exports=windows;return;}
  const el=id=>document.getElementById(id),file=el('exr-file'),status=el('exr-read'),run=el('tool-run');
  const fields=['display','data'].map(key=>el('f-'+key));
  if(!file||!run||run.disabled||fields.some(x=>!x))return;
  const group=el('exr-group'),position=el('exr-position');
  let revision=0,rows=[],csv='',coverageCsv='',internal=false;
  const cancel=()=>{
    if(internal)return;
    revision++;run.disabled=false;status.textContent='';
    rows=[];csv='';coverageCsv='';position.replaceChildren();group.hidden=true;
  };
  function inspect(i){
    const result=rows[i];
    internal=true;
    try{
      for(const field of fields){
        field.value=result[field.dataset.field];
        field.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }finally{internal=false;}
    const ratio=result.aspect;
    const aspect=ratio===undefined?'pixelAspectRatio not found; no ratio assumed.':
      ratio===null?'Invalid or duplicate pixelAspectRatio; ratio unknown.':
      'Pixel width / height: '+ratio+' ('+(ratio===1?'square':ratio>1?'wider than tall':'taller than wide')+').';
    status.textContent=(rows.length>1?'File '+(i+1)+'. ':'')+'Both windows loaded. '+aspect+' Select Run to compare them.';
  }
  position.addEventListener('change',()=>{if(rows[position.selectedIndex])inspect(position.selectedIndex);});
  function download(text,name){
    if(!text)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
    a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  }
  el('exr-csv').addEventListener('click',()=>download(csv,'exr-window-changes.csv'));
  el('exr-coverage').addEventListener('click',()=>download(coverageCsv,'exr-pixel-coverage.csv'));
  for(const field of fields)field.addEventListener('input',cancel);
  for(const button of el('exr-import').querySelectorAll('[data-kit-demo]'))
    button.addEventListener('click',cancel,true);
  for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',cancel);
  file.addEventListener('change',async()=>{
    const files=Array.from(file.files);
    if(!files.length)return;
    file.value='';
    for(const field of fields){field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));}
    const ticket=++revision;
    status.textContent='Reading the header locally…';run.disabled=true;
    try{
      if(files.length>100)throw Error('Choose at most 100 EXR files.');
      const loaded=[];
      for(const pick of files){
        try{
          const bytes=await pick.slice(0,limit).arrayBuffer();
          if(ticket!==revision)return;
          loaded.push(windows(new Uint8Array(bytes)));
        }catch(error){
          if(ticket!==revision)return;
          if(!loaded.length)throw Error((files.length>1?'File 1: ':'')+(error instanceof DOMException?'Could not read local file.':error.message));
          loaded.push(null);
        }
      }
      rows=loaded;
      const report=compare(rows);
      const single=rows.length===1;
      position.hidden=single;
      for(const label of position.labels)label.hidden=single;
      el('exr-csv').hidden=single;
      if(single){
        coverageCsv=report.coverageCsv;
        const [shared,missing,extra]=coverage(rows[0]);
        el('exr-summary').textContent='Shared pixels: '+shared+'. Display outside data: '+missing+'. Data outside display: '+extra+'.';
      }else{
        csv=report.csv;coverageCsv=report.coverageCsv;
        el('exr-summary').textContent=report.summary;
        report.flags.forEach((row,i)=>{
          const labels=['display','data','aspect'].filter((_,k)=>row[k+1]==='changed');
          if(row[3]==='unknown')labels.push('aspect unknown');
          const note=i===0?'reference':!rows[i]?'unreadable':labels.join(', ')||'same';
          const opt=new Option((i+1)+' · '+note+' · '+files[i].name,String(i));
          opt.disabled=!rows[i];position.add(opt);
        });
      }
      group.hidden=false;
      inspect(0);
    }catch(e){if(ticket===revision)status.textContent=e.message;}
    finally{if(ticket===revision)run.disabled=false;}
  });
  file.disabled=false;
})();
