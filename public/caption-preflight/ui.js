'use strict';
(() => {
const el=id=>document.getElementById(id);
const startup=el('caption-startup-status');
if(typeof CaptionPreflight==='undefined'){
  if(startup)startup.textContent='The local checker could not load. Reload the page to try again.';
  return;
}
let last=null, current=null, turn=0;
let findingPage=0;
let blockPreviewTrigger;
const findingsPerPage=80;
const limitInputs=['chars','speed','gap','max-lines','require-plain-utf8','video-end','min-duration','max-duration'].map(el);
const startingLimits=el('limits-status').textContent;
let profileTurn=0;
const profileInputs={chars:'chars',speed:'speed',minGap:'gap',maxLines:'max-lines',minDuration:'min-duration',maxDuration:'max-duration',requirePlainUtf8:'require-plain-utf8'};
const profileStatus=el('profile-status');
function showActiveRules(){
  const note=el('active-rule-note');
  if(!note)return;
  const changed=limitInputs.some(f=>f.type==='checkbox'?f.checked!==f.defaultChecked:f.value!==f.defaultValue);
  if(!changed){note.textContent='Defaults: 42 characters per line and 20 characters per second.';return;}
  const limits=[el('chars').value+' characters/line',el('speed').value+' CPS'];
  for(const [id,unit] of [['gap',' ms gap'],['min-duration',' ms minimum'],['max-duration',' ms maximum'],['max-lines',' lines/cue']])
    if(el(id).valueAsNumber>0)limits.push(el(id).value+unit);
  if(el('require-plain-utf8').checked)limits.push('UTF-8 without BOM');
  if(el('video-end').value)limits.push('video end set');
  note.textContent='Custom limits also apply to your next check: '+limits.join(', ')+'.';
}
function cancelProfile(){
  ++profileTurn;profileStatus.textContent='';
}
const portrait=el('portrait-preview'),blockNo=el('portrait-index');
function measurePortrait(){
  const caption=el('portrait-caption'),frame=el('portrait-frame');
  if(!portrait.open||!current||!caption.textContent)return;
  const pct=id=>el('portrait-'+id).value+'%';
  caption.style.bottom=pct('lift');
  const bottom=el('portrait-bottom'),side=el('portrait-side');
  bottom.style.height=pct('foot');side.style.width=pct('rail');
  bottom.hidden=pct('foot')==='0%';side.hidden=pct('rail')==='0%';
  const rect=caption.getBoundingClientRect(),edges=[];
  if(rect.top<frame.getBoundingClientRect().top-0.1)edges.push('above the frame');
  if(!bottom.hidden&&rect.bottom>bottom.getBoundingClientRect().top+0.1)edges.push('in the bottom strip');
  if(!side.hidden&&rect.right>side.getBoundingClientRect().left+0.1)edges.push('in the right strip');
  el('portrait-verdict').textContent=edges.length?'Caption box extends '+edges.join(' and ')+'.':'Caption box clears the marked areas in this mockup.';
}
function resetPortrait(){
  el('portrait-caption').textContent='';
  el('portrait-verdict').textContent='';
  el('portrait-time').textContent='';
  el('portrait-count').textContent='';
}
function showPortrait(){
  resetPortrait();
  if(!portrait.open||!current||!last)return;
  blockNo.max=current.count;
  el('portrait-count').textContent='of '+current.count;
  const block=CaptionPreflight.inspectBlockSpan(last.source,blockNo.valueAsNumber);
  if(!block){el('portrait-verdict').textContent='Choose a block from 1 to '+current.count+'.';return;}
  const [,time,...lines]=block.text.split('\n');
  el('portrait-time').textContent=time;
  const text=lines.join('\n').replace(/<\/?(?:i|b|u)>/gi,'');
  if(!text.trim()||text.length>2000){
    el('portrait-verdict').textContent='Preview requires visible text up to 2,000 characters.';return;
  }
  el('portrait-caption').textContent=text;
  measurePortrait();
}
if(portrait){
  portrait.ontoggle=showPortrait;
  blockNo.oninput=showPortrait;
  for(const field of portrait.querySelectorAll('input[type=range]')){
    field.oninput=()=>{
      field.previousElementSibling.textContent=field.value+'%';
      field.setAttribute('aria-valuetext',field.value+' percent');
      measurePortrait();
    };
    field.oninput();
  }
  if(typeof ResizeObserver==='function'){
    const observer=new ResizeObserver(measurePortrait);
    observer.observe(el('portrait-frame'));observer.observe(el('portrait-caption'));
  }
}
const previewBlock=el('block-portrait'), returnToFinding=el('portrait-return');
if(returnToFinding)returnToFinding.onclick=()=>{
  portrait.open=false;
  hideBlockPreview(true);
};
function showOverlapPair(row){
  const section=el('overlap-pair');
  if(!section)return;
  const other=row?.partnerBlock && last && CaptionPreflight.inspectBlockSpan(last.source,row.partnerBlock);
  section.hidden=!other;
  el('overlap-text').textContent=other?other.text:'';
  el('overlap-source').textContent=other?'Block '+row.partnerBlock+' · physical '+CaptionPreflight.lineRange(other):'';
  el('overlap-window').textContent=other?'Blocks '+row.partnerBlock+' and '+row.block+': '+row.at+' to '+row.pairUntil+
    ' ('+row.pairMs+' ms).'+(row.priorActive>1?' All '+(row.priorActive+1)+' active blocks share '+row.sharedMs+' ms.':''):'';
}
function hideBlockPreview(returnFocus=false){
  showOverlapPair(null);
  if(returnToFinding)returnToFinding.hidden=true;
  if(previewBlock)previewBlock.onclick=null;
  const trigger=blockPreviewTrigger;
  blockPreviewTrigger=undefined;
  el('block-preview').hidden=true;
  el('block-preview-text').textContent='';
  el('block-preview-lines').textContent='';
  el('reading-budget').hidden=true;
  el('reading-budget').textContent='';
  if(returnFocus&&trigger?.isConnected)trigger.focus();
}
el('block-preview-close').onclick=()=>hideBlockPreview(true);
function clear(){current=null;
  if(portrait){portrait.open=false;blockNo.value='1';resetPortrait();}
  el('results').hidden=true;el('error').textContent='';el('rows').replaceChildren();
  if(el('overlap-jump')){el('overlap-jump').hidden=true;el('overlap-first').textContent='';}
  hideBlockPreview();el('block-preview-help').hidden=true;
  el('title').textContent='Results';el('grid').hidden=true;
  findingPage=0;el('finding-filter').replaceChildren();el('finding-controls').hidden=true;el('finding-pages').hidden=true;el('download-filtered').hidden=true;
  for(const id of ['summary','encoding','cap','clear-status'])el(id).textContent='';
  el('encoding-help').hidden=true;
  el('separator-help').hidden=true;
  el('webvtt-help').hidden=true;
  el('copy-status').textContent='';el('handoff-fallback').hidden=true;el('handoff-text').value='';}
function matchingRows(rows,rule){
  if(!rule)return rows;
  if(rule==='duration-zero')return rows.filter(row=>row.durationMs===0);
  if(rule==='duration-reversed')return rows.filter(row=>row.durationMs<0);
  if(rule==='stacked-overlap')return rows.filter(row=>row.priorActive>1);
  if(rule==='gap-positive')return rows.filter(row=>row.gapMs>0);
  if(rule==='gap-touching')return rows.filter(row=>row.gapMs===0);
  return rows.filter(row=>row.rule===rule);
}
function setupFindings(rows){
  const counts=new Map();
  for(const {rule} of rows)counts.set(rule,(counts.get(rule)||0)+1);
  const options=[new Option('All findings ('+rows.length+')','')];
  for(const [rule,count] of counts)options.push(new Option(rule+' ('+count+')',rule));
  if(counts.has('Nonpositive duration')){
    const zero=matchingRows(rows,'duration-zero').length,reversed=matchingRows(rows,'duration-reversed').length;
    if(zero&&reversed)options.push(new Option('Equal times only ('+zero+')','duration-zero'),
      new Option('End before start only ('+reversed+')','duration-reversed'));
  }
  const gaps=counts.get('Short cue gap')||0;
  const touching=gaps?matchingRows(rows,'gap-touching').length:0;
  if(touching && gaps>touching){
    options.push(new Option('Positive gaps only ('+(gaps-touching)+')','gap-positive'),
      new Option('Touching only: 0 ms ('+touching+')','gap-touching'));
  }
  const stacked=matchingRows(rows,'stacked-overlap').length;
  if(stacked)options.push(new Option('2+ prior cues still active ('+stacked+')','stacked-overlap'));
  const first=rows.find(row=>row.rule==='Time overlap');
  if(first && el('overlap-jump')){
    el('overlap-first').textContent='First overlap: block '+first.block+' at '+first.at+'. '+first.note;
    el('inspect-overlap').textContent=counts.get('Time overlap')===1?'Review overlap':'Review overlaps ('+counts.get('Time overlap')+')';
    el('overlap-jump').hidden=false;
  }
  el('finding-filter').replaceChildren(...options);
  el('finding-controls').hidden=options.length<3;
  renderFindings();
}
function renderFindings(){
  if(!current)return;
  hideBlockPreview();
  const {rows}=current, rule=el('finding-filter').value;
  const filtered=matchingRows(rows,rule);
  const start=findingPage*findingsPerPage, slice=filtered.slice(start,start+findingsPerPage);
  const frag=document.createDocumentFragment();
  for(const v of slice){
    const tr=document.createElement('tr');
    const position=document.createElement('td'), button=document.createElement('button');
    button.type='button';button.textContent=v.block+' / '+v.id;
    button.setAttribute('aria-label','View block '+v.block+' for '+v.rule);
    button.onclick=event=>{
      if(!event.isTrusted||!current||!last)return;
      const block=CaptionPreflight.inspectBlockSpan(last.source,v.block);
      if(!block)return;
      blockPreviewTrigger=button;
      if(previewBlock&&returnToFinding&&portrait){
        returnToFinding.hidden=true;
        previewBlock.hidden=false;
        previewBlock.onclick=()=>{
          // Repeated SRT cue numbers are not unique: use the physical block.
          blockNo.value=v.block;
          portrait.open=true;
          showPortrait();
          returnToFinding.hidden=false;
          returnToFinding.focus({preventScroll:true});
          returnToFinding.scrollIntoView({block:'start'});
        };
      }
      el('block-preview-title').textContent='Local SRT block '+v.block;
      el('block-preview-text').textContent=block.text;
      showOverlapPair(v);
      el('block-preview-lines').textContent='Physical '+CaptionPreflight.lineRange(block)+(last.fileEncoding?' in the selected file.':' in the checked text.');
      const reading=v.reading||current.rows.find(item=>item.block===v.block&&item.reading)?.reading;
      const budget=el('reading-budget');
      budget.hidden=!reading;
      budget.textContent='';
      if(reading){
        const {characters,durationMs,capacity,requiredMs,extraMs}=reading;
        const rounded=(characters*1000/durationMs).toFixed(2);
        const rate=Number(rounded)===current.speed?'just over '+current.speed:rounded;
        const excess=characters-capacity;
        const maxConflict=current.maxDuration&&requiredMs>current.maxDuration;
        budget.textContent='Reading speed: '+rate+' CPS (limit '+current.speed+'). '+
          'Keep timing: at most '+capacity+' counted '+(capacity===1?'character':'characters')+
          ' ('+excess+' fewer). Keep text: at least '+requiredMs+' ms ('+extraMs+' ms more) for speed alone. '+
          (maxConflict?'That exceeds the maximum cue duration. ':'')+
          'Check sync and cue limits before editing.';
        const {nextBlock,gapAfterMs,videoRoomMs}=reading;
        if(nextBlock){
          const boundary='block '+nextBlock;
          budget.textContent+=' Keeping the start fixed, the CPS end would '+
            (gapAfterMs<0?'fall '+(-gapAfterMs)+' ms after the start of '+boundary:
              'leave '+gapAfterMs+' ms before '+boundary)+'.';
          if(current.minGap && gapAfterMs<current.minGap)
            budget.textContent+=' Short by '+(current.minGap-gapAfterMs)+' ms for the '+current.minGap+' ms gap.';
        }
        if(videoRoomMs!==undefined)budget.textContent+=' The CPS end would be '+
          (videoRoomMs<0?(-videoRoomMs)+' ms past the video end':videoRoomMs+' ms before the video end')+'.';
      }
      el('block-preview').hidden=false;
      el('block-preview-title').focus();
    };
    position.append(button);tr.append(position);
    for(const text of [v.at,v.rule,v.note]){
      const cell=document.createElement('td');cell.textContent=text;tr.append(cell);
    }
    frag.append(tr);
  }
  el('rows').replaceChildren(frag);
  el('grid').hidden=!slice.length;
  el('block-preview-help').hidden=!slice.length;
  el('finding-pages').hidden=filtered.length<=findingsPerPage;
  el('finding-prev').disabled=start===0;
  el('finding-next').disabled=start+slice.length>=filtered.length;
  el('download-filtered').hidden=!rule||!filtered.length;
  el('cap').textContent=rows.length
    ? 'Showing '+(start+1)+'–'+(start+slice.length)+' of '+filtered.length+(rule?' matching findings ('+rows.length+' total)':' findings')+'. '+(rule?'The selected-type CSV includes every matching finding, not just this page. The QA CSV includes all findings.':'The QA CSV includes all findings and your selected limits.')
    : (current.utf8Gate?'No cue findings. See the separate file-encoding result above.':'No findings in the checks performed.')+' Content and sync were not reviewed.';
}
if(el('inspect-overlap'))el('inspect-overlap').onclick=()=>{
  if(!current||el('overlap-jump').hidden)return;
  el('finding-filter').value=el('finding-controls').hidden?'':'Time overlap';
  findingPage=0;
  renderFindings();
  el('rows').querySelector('button')?.focus();
};
el('finding-filter').onchange=()=>{findingPage=0;renderFindings();};
for(const [id,delta] of [['finding-prev',-1],['finding-next',1]])el(id).onclick=()=>{
  if(!current||el(id).disabled)return;
  findingPage+=delta;renderFindings();
};
function run(source, label, countUse=false, fileEncoding='', trusted=false){
  clear();last={source,label,fileEncoding};
  try{
    const result=CaptionPreflight.check(source,Number(el('chars').value),Number(el('speed').value),fileEncoding,el('gap').valueAsNumber,el('max-lines').valueAsNumber,el('require-plain-utf8').checked,el('video-end').value,el('min-duration').valueAsNumber,el('max-duration').valueAsNumber);current=result;
    const example=CaptionPreflight.isExample(source);
    if(countUse && example)last.label='Fictional example results';
    el('title').textContent=last.label;
    el('summary').textContent=result.count+' cues checked · '+result.rows.length+' findings · '+result.chars+' characters/line · '+result.speed+' CPS · '+(result.minGap?'min. '+result.minGap+' ms gap':'gap check off')+' · '+(result.maxLines?'max. '+result.maxLines+' lines/cue':'lines-per-cue check off');
    if(result.videoEnd)el('summary').textContent+=' · entered video end '+result.videoEnd;
    if(result.maxDuration)el('summary').textContent+=' · max. '+result.maxDuration+' ms cue duration';
    if(result.minDuration)el('summary').textContent+=' · min. '+result.minDuration+' ms cue duration';
    el('encoding').textContent=fileEncoding ? 'Source bytes: '+fileEncoding+'. '+(fileEncoding.startsWith('UTF-16')?'Read locally for QA only. This does not convert your SRT to UTF-8. Confirm your delivery encoding.':'') : 'Text input: original file encoding is not inspected.';
    if(result.utf8Gate)el('encoding').textContent+=' Required UTF-8 without BOM: '+result.utf8Gate+'.';
    if(CaptionPreflight.canCheckClusters===false)el('summary').textContent+=' · Split character check unavailable in this browser.';
    setupFindings(result.rows);
    if(el('example-next'))el('example-next').hidden=!example;
    if(example&&el('example-rules')){
      showActiveRules();
      el('example-rules').textContent=el('active-rule-note').textContent;
    }
    el('results').hidden=false;
    if(countUse && trusted && !example)document.querySelector('main[data-kit-id="caption-preflight"]').dispatchEvent(new Event('kit:real-tool-run'));
  }catch(e){clear();el('error').textContent=e.message;el('separator-help').hidden=e.code!=='TIMECODE_IN_BLOCK';el('webvtt-help').hidden=e.code!=='WEBVTT_HEADER';}
}
el('clear-input').onclick=()=>{
  cancelProfile();
  ++turn;last=null;el('file').value='';el('paste').value='';updatePasteBudget();el('video-end').value='';showActiveRules();clear();
  el('clear-status').textContent='Cleared the input and results from this page. Video duration cleared; other delivery limits are unchanged. Clipboard and downloaded copies are not cleared.';
};
el('demo').onclick=()=>{turn++;run(CaptionPreflight.sample,'Example results');};
el('run').onclick=event=>{turn++;run(el('paste').value,'Pasted SRT',true,'',event.isTrusted);};
const pasteHint=el('paste-size')?.textContent;
function updatePasteBudget(){
  const meter=el('paste-size');
  if(!meter)return;
  const text=el('paste').value,limit=CaptionPreflight.MAX_BYTES;
  if(!text){meter.textContent=pasteHint;return;}
  // Avoid allocating another full copy for a paste that cannot fit even as ASCII.
  const bytes=text.length>limit?null:new TextEncoder().encode(text).byteLength;
  meter.textContent=bytes===null||bytes>limit
    ?'Over 512 KiB in UTF-8. Split between complete cues before checking. No partial check will run.'
    :bytes.toLocaleString('en-US')+' / 524,288 UTF-8 bytes of pasted text.';
}
el('paste').oninput=()=>{turn++;last=null;clear();updatePasteBudget();};
for(const field of limitInputs)field.oninput=()=>{
  cancelProfile();
  el('limits-status').textContent=startingLimits;
  showActiveRules();if(last)run(last.source,last.label,false,last.fileEncoding);
};
el('reset-limits').onclick=()=>{
  cancelProfile();
  for(const field of limitInputs)if(field.type==='checkbox')field.checked=field.defaultChecked;else field.value=field.defaultValue;
  showActiveRules();if(last)run(last.source,last.label,false,last.fileEncoding);
  el('limits-status').textContent='Starting limits restored. Confirm the requirements for your next delivery.';
};
el('save-limits').onclick=()=>{
  try{
    const values=Object.fromEntries(Object.entries(profileInputs).map(([key,id])=>{
      const field=el(id);
      return [key,field.type==='checkbox'?field.checked:field.valueAsNumber];
    }));
    localDownload(CaptionPreflight.encodeProfile(values),'application/json','caption-preflight-limits.json');
    profileStatus.textContent='Downloaded '+(values.maxDuration?'seven':'six')+' limits, with no subtitle content or video duration.';
  }catch(err){profileStatus.textContent=err.message;}
};
el('load-limits').onchange=async event=>{
  const input=event.target,file=input.files[0];
  if(!file)return;
  const attempt=++profileTurn;
  input.value='';
  try{
    if(file.size>CaptionPreflight.PROFILE_MAX_BYTES)throw Error('Choose a limits JSON file up to 2 KiB.');
    let text;
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
    catch{throw Error('Could not read this file as UTF-8 limits JSON.');}
    if(attempt!==profileTurn)return;
    const limits=CaptionPreflight.decodeProfile(text);
    const changes=[];
    const labels={chars:'Characters/line',speed:'CPS',minGap:'Minimum gap (ms)',maxLines:'Lines/cue',
      minDuration:'Minimum duration (ms)',maxDuration:'Maximum duration (ms)',requirePlainUtf8:'UTF-8 without BOM'};
    const display=value=>typeof value==='boolean'?(value?'on':'off'):
      !Number.isFinite(value)?'unset':value===0?'off':String(value);
    for(const [key,id] of Object.entries(profileInputs)){
      const field=el(id),toggle=field.type==='checkbox',before=toggle?field.checked:field.valueAsNumber;
      const after=limits[key]??0;
      if(before!==after)changes.push(labels[key]+': '+display(before)+' → '+display(after));
      if(toggle)field.checked=after;
      else field.value=after;
    }
    showActiveRules();if(last)run(last.source,last.label,false,last.fileEncoding);
    el('limits-status').textContent='Reusable rule settings loaded. Confirm the current brief before delivery.';
    profileStatus.textContent='Loaded '+(limits.maxDuration!==undefined?'seven':'six')+' limits locally. '+
      (changes.length?'Changes: '+changes.join('; ')+'.':'No rule changes.')+
      ' Existing subtitle input and video duration are unchanged.';
  }catch(err){if(attempt===profileTurn)profileStatus.textContent=err.message+' Settings unchanged.';}
};
if(el('own-paste'))el('own-paste').onclick=()=>{
  el('srt-paste').open=true;
  el('paste').focus({preventScroll:true});
  el('paste').scrollIntoView({block:'center'});
};
if(el('own-file'))el('own-file').onclick=event=>{
  if(!event.isTrusted)return;
  el('own-file').focus({preventScroll:true});
  el('file').click();
};
el('file').onchange=e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';
  checkLocalFile(file,e.isTrusted,document.activeElement===el('own-file'));
};
const dropZone=el('srt-drop');
if(dropZone){
  const hasFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
  dropZone.addEventListener('dragover',e=>{
    if(!hasFiles(e))return;
    e.preventDefault();
    e.dataTransfer.dropEffect='copy';
    dropZone.classList.add('dragging');
  });
  dropZone.addEventListener('dragleave',e=>{
    if(!dropZone.contains(e.relatedTarget))dropZone.classList.remove('dragging');
  });
  dropZone.addEventListener('drop',e=>{
    dropZone.classList.remove('dragging');
    if(!hasFiles(e))return;
    e.preventDefault();
    const files=e.dataTransfer.files;
    if(files.length!==1||!/[.]srt$/i.test(files[0].name)){
      ++turn;last=null;clear();
      el('error').textContent='Drop one .srt file at a time. For plain text, use the paste box.';
      return;
    }
    checkLocalFile(files[0],e.isTrusted,false);
  });
}
async function checkLocalFile(file,trusted,fromExample){
  const id=++turn;last=null;clear();
  try{
    if(file.size>CaptionPreflight.MAX_BYTES) throw Error('File is too large. Split it into batches of up to 512 KiB.');
    const bytes=await file.arrayBuffer();if(id!==turn)return;
    const {text,encoding}=CaptionPreflight.readFileBytes(bytes);
    run(text,'File: '+file.name,true,encoding,trusted);
  }catch(err){if(id===turn){clear();el('error').textContent=err.message;el('encoding-help').hidden=err.code!=='INVALID_UTF8';}}
  if(fromExample&&id===turn){
    const target=el(current?'title':'error');
    target.tabIndex=-1;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  }
}
function localDownload(text,type,filename){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function downloadReport(report,filename){localDownload(CaptionPreflight.report(report),'text/csv;charset=utf-8',filename);}
el('download').onclick=()=>{if(current)downloadReport(current,'caption-preflight-qa.csv');};
el('download-filtered').onclick=()=>{
  const rule=el('finding-filter').value;
  if(!current||!rule)return;
  const rows=matchingRows(current.rows,rule);
  if(rows.length)downloadReport({...current,rows},'caption-preflight-selected-findings.csv');
};
el('copy-handoff').onclick=async()=>{
  const result=current;
  if(!result)return;
  const plain=CaptionPreflight.handoff(result);
  try{
    await navigator.clipboard.writeText(plain);
    if(current===result){el('handoff-fallback').hidden=true;el('copy-status').textContent='Summary copied. Nothing was sent.';}
  }catch{
    if(current!==result)return;
    el('handoff-fallback').hidden=false;const field=el('handoff-text');field.value=plain;field.focus();field.select();
    el('copy-status').textContent='Clipboard unavailable. Copy the selected text manually.';
  }
};
if(location.search==='?example=qa-handoff')run(CaptionPreflight.sample,'Example results');
const briefExample=new URLSearchParams(location.search).get('example');
if(location.search==='?example=srt-overlap' || location.search==='?example=srt-touching'){
  const touching=briefExample==='srt-touching';
  run(touching?CaptionPreflight.touchingSample:CaptionPreflight.overlapSample,
    touching?'Fictional SRT — cues touch without overlap':'Fictional SRT — 250 ms overlap');
}
if(location.search==='?example=srt-blink-gap'){
  el('gap').value=41;
  el('limits-status').textContent='Example only: 41 ms minimum to reveal a 40 ms gap. Restore starting limits before checking your own file.';
  run(CaptionPreflight.blinkGapSample,'Fictional SRT — 40 ms gap');
}
if(location.search==='?example=srt-stacked-overlap')run(CaptionPreflight.stackedSample,'Fictional SRT — three cues active');
if(location.search==='?example=srt-nested-overlap')run(CaptionPreflight.nestedOverlapSample,'Fictional SRT — overlap with an earlier cue');
if(briefExample==='repeated-block')run(CaptionPreflight.repeatedBlockSample,'Fictional repeated cue number — find block 2');
if(briefExample==='delivery-encoding'){
  el('chars').value=30;el('speed').value=16;el('gap').value=150;
  el('require-plain-utf8').checked=true;
  el('limits-status').textContent='Fictional classroom limits loaded. Select the original .srt file to check its bytes.';
  el('encoding-exercise').hidden=false;
}
if(location.search==='?example=duration-errors'){
  run(CaptionPreflight.mixedDurationSample,'Fictional SRT — equal and reversed times');
}
if(location.search==='?example=long-cue'){
  el('max-duration').value=7000;
  el('limits-status').textContent='Example only: 7,000 ms maximum. Restore starting limits before checking your own file.';
  run(CaptionPreflight.ceilingSample,'Fictional SRT — 7,000 vs 7,001 ms');
}
if(briefExample==='short-cue'){
  el('min-duration').value=700;
  run(CaptionPreflight.checklistSample,'Fictional minimum duration — file check only');
}
if(briefExample==='delivery-gap' || briefExample==='delivery-recheck' || briefExample==='delivery-shortened'){
  el('chars').value=30;el('speed').value=16;el('gap').value=150;
  if(briefExample==='delivery-shortened')el('video-end').value='00:00:11,900';
  if(briefExample==='delivery-gap')run(CaptionPreflight.checklistSample,'Fictional delivery brief example');
  else run(CaptionPreflight.checklistRevised,briefExample==='delivery-shortened'?'Fictional shortened cut — file check only':'Revised fictional brief — file check only');
}
if(briefExample==='line-count' || briefExample==='line-count-recheck'){
  el('max-lines').value=2;
  if(briefExample==='line-count')run(CaptionPreflight.lineCountSample,'Fictional lines-per-cue example');
  else run(CaptionPreflight.lineCountRevised,'Revised fictional cue — written lines only');
}
if(location.search==='?example=emoji-split'||location.search==='?example=emoji-joined'){
  const split=location.search==='?example=emoji-split';
  run(split?CaptionPreflight.emojiSplit:CaptionPreflight.emojiJoined,
    split?'Fictional SRT — split emoji':'Fictional SRT — intact emoji');
}
if(briefExample==='japanese-line' || briefExample==='japanese-wrap'){
  el('chars').value=30;el('speed').value=18;el('max-lines').value=2;
  const wrapped=briefExample==='japanese-wrap';
  run(wrapped?CaptionPreflight.japaneseWrapped:CaptionPreflight.japaneseLine,
    wrapped?'Wrapped Japanese sample — same timestamps':'Unwrapped Japanese sample — synthetic SRT');
}
for(const id of ['file','demo','clear-input','run','load-limits','save-limits','reset-limits'])el(id).disabled=false;
showActiveRules();
function openSavedLimits(){
  if(location.hash==='#reusable-limits')el('reusable-limits').open=true;
}
openSavedLimits();
window.addEventListener('hashchange',openSavedLimits);
if(startup)startup.textContent=dropZone&&matchMedia('(pointer:fine)').matches
  ?'Drop one .srt file here or choose a file (up to 512 KiB).'
  :'Ready to check an SRT on this device (up to 512 KiB).';
})();
