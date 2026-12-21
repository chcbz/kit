'use strict';
(()=>{
async function compareSmilRecording(entry,file,canceled){
 const delta=file.size-entry.size;
 const label='EPUB directory: '+entry.size+' bytes. Standalone: '+file.size+' bytes. ';
 if(delta!==0)return label+'The EPUB entry is '+Math.abs(delta)+' bytes '+(delta>0?'smaller':'larger')+'. Check the export and file selection. Size alone cannot establish missing playback time.';
 if(!file.size)return label+'Both sizes are zero. Check for an empty recording.';
 if(file.size>256*1024*1024)return label+'Sizes match. CRC comparison is limited to 256 MiB.';
 const table=new Uint32Array(256);
 for(let i=0;i<256;i++){
   let value=i;
   for(let n=0;n<8;n++)value=(value>>>1)^((value&1)?0xedb88320:0);
   table[i]=value;
 }
 let crc=-1;
 for(let i=0;i<file.size;i+=524288){
   if(canceled())return '';
   const end=Math.min(i+524288,file.size);
   const data=new Uint8Array(await file.slice(i,end).arrayBuffer());
   if(canceled())return '';
   if(data.length!==end-i)throw Error('Incomplete audio read.');
   for(let j=0;j<data.length;j++)crc=(crc>>>8)^table[(crc^data[j])&255];
 }
 return label+(((crc^-1)>>>0)===entry.crc?
   'Size and CRC-32 match the directory. This does not verify the embedded bytes or playback.':
   'Same size, different CRC-32. Check for a different export, tag change or stale ZIP metadata.');
}
  if(typeof module==='object'&&module.exports){module.exports=compareSmilRecording;return;}
  const el=id=>document.getElementById(id);
  const main=el('epub-smil-continuity-file')?.closest('main[data-kit-id]');
  const tool=globalThis.KitPack?.find(t=>t.id===main?.dataset.kitId);
  if(!tool)return;
  const fileInput=el('epub-smil-continuity-file'),status=el('epub-smil-continuity-status');
  const chooser=el('epub-smil-member'),choiceGroup=el('epub-smil-member-choice');
  const capture=el('f-capture'),run=el('tool-run');
  let source=0,operation=0,book;
  const summary=el('smil-summary'),revisit=el('smil-revisit');
  const batch=el('smil-batch'),stop=el('smil-stop');
  let running=false,stopping=false;
  const flagged=counts=>counts?.[0]===0||counts?.slice(2).some(n=>n>0);
  const filter=el('smil-filter'),matches=el('smil-matches');
  const findingIndex={gap:2,overlap:3,interval:4,boundary:5,end:6};
  function selected(counts){
    if(!counts)return false;
    if(filter.value==='all')return flagged(counts);
    if(filter.value==='empty')return counts[0]===0;
    return counts[findingIndex[filter.value]]>0;
  }
  filter.addEventListener('change',showProgress);
  const noTiming=new Map();
  const failed=new Set(),checked=new Map(),progress=el('smil-progress'),next=el('smil-next');
  summary.addEventListener('click',()=>{
    if(!book||(!checked.size&&!failed.size))return;
    const rows=['manifest_position,status,audio_clips,compared_pairs,gaps,overlaps,nonpositive_intervals,unverified_boundaries,omitted_clip_ends'];
    for(const [i,member] of book.choices.entries()){
      const counts=checked.get(String(i));
      rows.push(member.position+','+(counts?(noTiming.get(String(i))||'checked')+','+counts.join(','):failed.has(String(i))?'read_error,,,,,,,':'unchecked,,,,,,,'));
    }
    const url=URL.createObjectURL(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.download='smil-member-summary.csv';link.href=url;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  });
  function showProgress(){
    batch.disabled=running||!book||checked.size+failed.size>=book.choices.length;
    stop.hidden=!running;
    stop.disabled=stopping;
    filter.disabled=running||!book||!checked.size;
    if(!book)filter.value='all';
    matches.textContent='';
    if(running){next.disabled=revisit.disabled=summary.disabled=true;return;}
    summary.disabled=!book||(!checked.size&&!failed.size);
    const marked=[...checked].filter(([,counts])=>flagged(counts));
    const filtered=marked.filter(([,counts])=>selected(counts));
    revisit.disabled=!book||!filtered.some(([key])=>key!==chooser.value);
    if(book&&checked.size)matches.textContent='Matching members: '+filtered.length+
      (filtered.some(([key])=>key===chooser.value)?' (including current).':'.');
    if(!book){progress.textContent='';next.disabled=true;return;}
    const count=book.choices.length;
    // Same unique member rows as the CSV. Read errors are not zero findings.
    const totals=[0,0,0,0,0,0,0];
    for(const row of checked.values())row.forEach((n,i)=>{totals[i]+=n;});
    const [clips,pairs,gaps,overlaps,nonpositive,unresolved,omitted]=totals;
    const remaining=count-checked.size-failed.size;
    const coverage=remaining||failed.size||book.skipped?' Partial coverage.':'';
    const summaryText=checked.size?' Checked members only. Clips: '+clips+'; compared pairs: '+pairs+'; '+
      'gaps: '+gaps+'; overlaps: '+overlaps+'; nonpositive intervals: '+nonpositive+'; '+
      'unverified boundaries: '+unresolved+'; omitted ends: '+omitted+'.':' No reports yet.';
    progress.textContent=checked.size+' of '+count+' available members checked in this session.'+
      (failed.size?' Read errors: '+failed.size+'. Select an affected member to retry.':'')+
      ' Flagged: '+marked.length+' of '+checked.size+' checked (includes unverified boundaries and omitted clip ends).'+
      (noTiming.size?' No comparable audio clips: '+noTiming.size+'.':'')+
      (book.skipped?' '+book.skipped+' declaration(s) omitted.':'')+
      ' Unchecked: '+remaining+'.'+coverage+summaryText+
      ' Checked means a report was produced, not that playback passed.';
    next.disabled=checked.size+failed.size===count||
      (!failed.has(chooser.value)&&!checked.has(chooser.value));
  }
  // The shared form runner produces the report synchronously before bubbling.
  main.addEventListener('submit',event=>{
    if(event.target!==el('tool-form')||!book||!chooser.value||!capture.value||
       run.disabled||el('tool-result').hidden||!el('tool-output').value)return;
    record(chooser.value,capture.value);
    showProgress();
  });
  // Keep sample, batch and offline-lab navigation unchanged.
  if(el('smil-boundary-help'))main.addEventListener('submit',event=>{
    const panel=el('tool-result');
    if(!event.isTrusted||event.target!==el('tool-form')||(event.submitter&&event.submitter!==run)||
       run.disabled||panel.hidden||!el('tool-output').value)return;
    panel.tabIndex=-1;
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'start'});
  });
  function record(key,value){
    if(checked.has(key))return;
    const {positions,clips,checked:pairs,findings,unresolved,omittedEnds}=JSON.parse(value);
    const count=kind=>findings.filter(row=>row[2]===kind).length;
    if(!clips)noTiming.set(key,positions?'no_direct_audio':'no_par');
    checked.set(key,[clips,pairs,count('gap'),count('overlap'),count('nonpositive_interval'),unresolved,omittedEnds.length]);
    const item=chooser.options[Number(key)+1];
    item.textContent=(!clips?(positions?'No direct audio · ':'No par · '):flagged(checked.get(key))?'Checked · flagged · ':'Checked · ')+item.textContent;
  }
  function markFailed(key){
    if(!key||checked.has(key)||failed.has(key))return;
    failed.add(key);
    const item=chooser.options[Number(key)+1];
    item.textContent='Read error · '+item.textContent;
  }
  stop.addEventListener('click',()=>{stopping=true;stop.disabled=true;});
  batch.addEventListener('click',async event=>{
    if(!book||batch.disabled)return;
    const token=++operation,queue=[];
    for(let i=0;i<book.choices.length&&queue.length<10;i++){
      if(!checked.has(String(i))&&!failed.has(String(i)))queue.push(i);
    }
    running=true;stopping=false;chooser.disabled=true;chooser.value='';
    clearCapture();showProgress();
    let attempted=0,errors=0,reported=false;
    for(const index of queue){
      if(stopping)break;
      status.textContent='Checking '+(attempted+1)+' of '+queue.length+' locally…';
      const key=String(index);
      try{
        const value=await book.read(index);
        if(token!==operation)return;
        tool.run({capture:value});
        record(key,value);
        // One trusted batch action, never one event per chapter or a sample run.
        if(!reported&&event.isTrusted&&main.hasAttribute('data-ga4')&&!tool.isFictionalRun({capture:value})){
          reported=true;
          main.dispatchEvent(new Event('kit:real-tool-run'));
        }
      }catch{
        if(token!==operation)return;
        markFailed(key);errors++;
      }
      attempted++;
      await new Promise(resolve=>setTimeout(resolve,0));
      if(token!==operation)return;
    }
    running=false;chooser.disabled=false;showProgress();
    status.textContent=(stopping&&attempted<queue.length?'Stopped. ':'Batch complete. ')+
      (attempted-errors)+' reports added; '+errors+' read errors. Select a member and Run for clip positions.';
  });
  function move(toFlagged){
    if(!book||(toFlagged?revisit:next).disabled)return;
    const count=book.choices.length;
    const start=chooser.value===''?-1:Number(chooser.value);
    for(let step=1;step<=count;step++){
      const value=String((start+step)%count);
      if(value===chooser.value||(toFlagged?!selected(checked.get(value)):checked.has(value)||failed.has(value)))continue;
      chooser.value=value;
      chooser.dispatchEvent(new Event('change'));
      chooser.focus();
      return;
    }
  }
  next.addEventListener('click',()=>move(false));
  revisit.addEventListener('click',()=>move(true));
  function clearCapture(){
    capture.value='';
    capture.dispatchEvent(new Event('input',{bubbles:true}));
    run.disabled=true;next.disabled=true;revisit.disabled=true;filter.disabled=true;matches.textContent="";
  }
  const track=el('smil-audio-member'),original=el('smil-audio-original');
  const compare=el('smil-compare-audio'),audioStatus=el('smil-audio-status');
  let audioVersion=0;
  function resetAudio(){
    ++audioVersion;original.value='';original.disabled=compare.disabled=track.disabled=true;
    track.replaceChildren();audioStatus.textContent='Open an EPUB with declared audio to compare recordings.';
  }
  resetAudio();
  function showAudio(){
    if(!book.audio.length){audioStatus.textContent='No supported local audio entries found in this manifest.';return;}
    track.add(new Option('Choose a recording',''));
    for(const [i,entry] of book.audio.entries()){
      const option=new Option('Manifest '+entry.position+' · '+entry.path,String(i));
      track.add(option);
    }
    track.disabled=false;audioStatus.textContent='';
  }
  track.addEventListener('change',()=>{
    ++audioVersion;original.value='';original.disabled=track.value==='';compare.disabled=true;audioStatus.textContent='';
  });
  original.addEventListener('change',()=>{
    ++audioVersion;compare.disabled=!original.files.length;audioStatus.textContent='';
  });
  compare.addEventListener('click',async()=>{
    const file=original.files[0],entry=book?.audio[track.value];
    if(!file||!entry||compare.disabled)return;
    const token=++audioVersion;
    compare.disabled=true;audioStatus.textContent='Comparing locally…';
    try{
      const report=await compareSmilRecording(entry,file,()=>token!==audioVersion);
      if(token===audioVersion)audioStatus.textContent=report;
    }catch{
      if(token===audioVersion)audioStatus.textContent='Cannot read the standalone file. Select it again.';
    }finally{if(token===audioVersion)compare.disabled=false;}
  });
  function clearBook(){
    resetAudio();
    ++source;++operation;running=false;stopping=false;book=null;checked.clear();failed.clear();noTiming.clear();showProgress();
    chooser.replaceChildren();chooser.disabled=true;choiceGroup.hidden=true;
  }
  main.addEventListener('kit:example-loaded',()=>{clearBook();status.textContent='';run.disabled=false;});
  async function read(load,label){
    const token=++operation;
    clearCapture();batch.disabled=true;status.textContent='Reading '+label+' locally…';
    try{
      const value=await load();
      if(token!==operation)return;
      if(book&&failed.delete(chooser.value)){
        const option=chooser.selectedOptions[0];
        option.textContent=option.textContent.replace(/^Read error · /,'');
      }
      capture.value=value;run.disabled=false;showProgress();
      status.textContent='Local SMIL loaded. Select Run to review this member.';
    }catch(error){
      if(token!==operation)return;
      if(book)markFailed(chooser.value);
      status.textContent=error.message;
      showProgress();
    }
  }
  fileInput.addEventListener('change',async()=>{
    const file=fileInput.files?.[0];
    if(!file)return;
    fileInput.value='';clearBook();clearCapture();
    const token=source;
    status.textContent='Checking the local file…';
    try{
      const h=new Uint8Array(await file.slice(0,4).arrayBuffer());
      if(token!==source)return;
      if(!/\.epub$/i.test(file.name)&&!(h[0]===80&&h[1]===75&&h[2]===3&&h[3]===4)){
        await read(()=>tool.readLocal(file),'the extracted SMIL');return;
      }
      const result=await tool.selectSmilMembers(file,()=>source!==token);
      if(token!==source)return;
      book=result;showAudio();
      chooser.add(new Option('Choose one declared SMIL member',''));
      for(const [index,{position,path}] of result.choices.entries()){
        const label='Manifest '+position+' · '+(path.length>72?'…'+path.slice(-71):path);
        const option=new Option(label,String(index));option.title=path;chooser.add(option);
      }
      choiceGroup.hidden=false;chooser.disabled=false;showProgress();
      status.textContent=result.choices.length+' distinct declared SMIL member(s) available. Choose one.'+
        (result.skipped?' '+result.skipped+' missing, duplicate or unsupported declaration(s) were omitted.':'');
    }catch(error){if(token===source)status.textContent=error.message;}
  });
  chooser.addEventListener('change',()=>{
    if(!book||running)return;
    if(chooser.value===''){
      ++operation;clearCapture();showProgress();status.textContent='Choose one declared SMIL member.';return;
    }
    const selected=book,index=Number(chooser.value);
    void read(()=>selected.read(index),'the selected SMIL');
  });
  fileInput.disabled=false;
})();
