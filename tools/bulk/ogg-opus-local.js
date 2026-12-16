'use strict';
(()=>{
  const limit=32*1024*1024;
  // Ogg uses the non-reflected polynomial, initial state zero, no final XOR.
  const table=Uint32Array.from({length:256},(_,i)=>{
    let v=i<<24;
    for(let j=0;j<8;j++)v=(v<<1)^(v<0?0x04c11db7:0);
    return v;
  });
  function crc(bytes,start,end){
    let v=0;
    for(let i=start;i<end;i++){
      const b=i>=start+22&&i<start+26?0:bytes[i];
      v=(v<<8)^table[(v>>>24)^b];
    }
    return v>>>0;
  }
  function parse(bytes){
    if(bytes.length>limit)throw Error('Choose an Ogg Opus file up to 32 MiB.');
    const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const match=(at,text)=>[...text].every((c,i)=>bytes[at+i]===c.charCodeAt(0));
    let serial,skip,phase=0,continued=false,seq=0;
    for(let p=0;p<bytes.length;seq++){
      if(p+27>bytes.length||!match(p,'OggS')||bytes[p+4]!==0)throw Error('Expected a complete version 0 Ogg page.');
      const flags=bytes[p+5],count=bytes[p+26],body=p+27+count;
      if(!count||body>bytes.length)throw Error('Expected a nonempty complete segment table.');
      let end=body;
      for(let i=p+27;i<body;i++)end+=bytes[i];
      if(end>bytes.length)throw Error('Truncated Ogg page.');
      if(d.getUint32(p+22,true)!==crc(bytes,p,end))throw Error('Page '+seq+' failed its Ogg checksum.');
      const stream=d.getUint32(p+14,true);
      if(!seq)serial=stream;
      if(serial!==stream||d.getUint32(p+18,true)!==seq||Boolean(flags&2)!==(!seq)||flags>7)
        throw Error('Use one complete, sequential logical stream without multiplexing.');
      if(Boolean(flags&1)!==continued)throw Error('Broken packet continuation.');
      continued=bytes[body-1]===255;
      const position=d.getBigInt64(p+6,true);
      if(phase===0){
        if(flags!==2||position!==0n||count!==1||end-body<19||!match(body,'OpusHead')||bytes[body+8]!==1)
          throw Error('Expected a standalone version 1 OpusHead packet.');
        const channels=bytes[body+9];
        if(!channels||channels>2||bytes[body+18]!==0||end-body!==19)
          throw Error('File mode supports mono or stereo mapping family 0. Use manual fields for other layouts.');
        skip=d.getUint16(body+10,true);
        phase=1;
      }else if(phase<3){
        if(phase===1&&(end-body<16||!match(body,'OpusTags')))throw Error('Missing OpusTags header.');
        for(let i=p+27;i<body-1;i++)if(bytes[i]!==255)throw Error('Expected a separate OpusTags packet.');
        phase=continued?2:3;
        if(flags&4)throw Error('No audio after OpusTags.');
      }else if(bytes.subarray(p+27,body).every(n=>n===255)&&position!==-1n){
        throw Error('Page '+seq+' completes no audio packet. Expected granule -1, found '+position+'.');
      }else if(!(flags&4)&&position<0n&&bytes.subarray(p+27,body).some(n=>n<255)){
        throw Error('Page '+seq+' completes an audio packet. Expected a nonnegative granule.');
      }else if(flags&4){
        if(end!==bytes.length)throw Error('Chained streams or trailing bytes are not supported.');
        if(continued||end===body||position<BigInt(skip))throw Error('No usable final audio granule.');
        return {granule:String(position),skip:String(skip),pages:seq+1};
      }
      p=end;
    }
    throw Error('Missing final audio page with the end-of-stream flag.');
  }
  // Keep the decimal offset exact even when the clock exceeds Number.MAX_SAFE_INTEGER.
  function compareEnd(g,s,time){
    g=g.trim();s=s.trim();
    if(!/^\d{1,19}$/.test(g)||!/^\d{1,5}$/.test(s)||BigInt(g)>9223372036854775807n||
       BigInt(s)>65535n||BigInt(g)<BigInt(s))throw Error('Check the granule and pre-skip fields above.');
    const m=/^(\d{1,15})(?:\.(\d{1,9}))?(ms|s)?$/.exec(time.trim());
    if(!m)throw Error('Enter seconds or ms, such as 1.001s or 1001ms, with up to nine decimal places.');
    const digits=(m[2]||'').length+(m[3]==='ms'?3:0);
    const scale=10n**BigInt(digits);
    const diff=BigInt(m[1]+(m[2]||''))*48000n-(BigInt(g)-BigInt(s))*scale;
    if(diff===0n)return 'Exact match on the 48 kHz clock.';
    const abs=diff<0n?-diff:diff;
    const fraction=String(abs%scale).padStart(digits,'0').replace(/0+$/,'');
    const amount=String(abs/scale)+(fraction?'.'+fraction:'');
    return 'Clip end is '+amount+(abs===scale?' sample':' samples')+' per channel '+
      (diff>0n?'after':'before')+' the supplied page position.';
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={parse,crc,compareEnd};return;}
  const el=id=>document.getElementById(id),file=el('opus-file'),status=el('opus-read'),run=el('tool-run');
  const fields=['granule','skip'].map(key=>el('f-'+key));
  if(!file||!run||run.disabled||fields.some(x=>!x))return;
  let revision=0;
  const cancel=()=>{revision++;run.disabled=false;status.textContent='';};
  for(const field of fields)field.addEventListener('input',cancel);
  file.addEventListener('change',async()=>{
    const pick=file.files[0];
    if(!pick)return;
    file.value='';
    for(const field of fields){field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));}
    const ticket=++revision;
    status.textContent='Reading pages locally…';run.disabled=true;
    try{
      if(pick.size>limit)throw Error('Choose a file up to 32 MiB.');
      const bytes=await pick.arrayBuffer();
      if(ticket!==revision)return;
      const result=parse(new Uint8Array(bytes));
      for(const field of fields)field.value=result[field.dataset.field];
      status.textContent=result.pages+' pages checked. Final granule and pre-skip loaded. Select Run.';
    }catch(e){if(ticket===revision)status.textContent=e.message;}
    finally{if(ticket===revision)run.disabled=false;}
  });
  file.disabled=false;
  const end=el('opus-end'),compare=el('opus-compare'),note=el('opus-delta');
  if(!end||!compare||!note)return;
  const clear=()=>{note.textContent='';};
  for(const field of [...fields,end])field.addEventListener('input',clear);
  for(const id of ['tool-example','tool-clear-example','tool-quick-example']){
    el(id)?.addEventListener('click',()=>{cancel();clear();end.value='';});
  }
  compare.disabled=false;
  compare.addEventListener('click',()=>{
    try{note.textContent=compareEnd(fields[0].value,fields[1].value,end.value);}
    catch(e){note.textContent=e.message;}
  });
})();
