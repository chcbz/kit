'use strict';
(() => {
  const page=document.querySelector('main[data-kit-id]');
  if(!page)return;
  const tool=globalThis.KitPack?.find(t=>t.id===page.dataset.kitId);
  const el=id=>document.getElementById(id);
  if(!tool){el('tool-status').textContent='This tool could not load. Refresh the page to try again.';return;}
  const form=el('tool-form'), fields=[...form.querySelectorAll('[data-field]')], result=el('tool-output');
  const exampleByField=new Map(tool.fields.map(([key,,value])=>[key,value]));
  const load=el('tool-example'), run=el('tool-run'), copy=el('tool-copy');
  const quick=el('tool-quick-example');
  const clearExample=el('tool-clear-example');
  const download=el('tool-download'), csvFile=el('tool-csv-file');
  const probeFile=el('tool-probe-file');
  const inputLimit=Number.isSafeInteger(tool.maxInputChars)&&tool.maxInputChars>=160000&&tool.maxInputChars<=1000000?tool.maxInputChars:160000;
  const inputLimitLabel=inputLimit.toLocaleString('en-US');
  const capacityLink=el('receipt-capacity-carry');
  const scopeOffer=el('receipt-scope-offer');
  const privatePayout=el('stripe-payout-private-tsv'), payoutStatus=el('stripe-payout-tsv-status');
  const findingPicker=el('catalog-finding-position');
  const citationPicker=el('citation-finding-position');
  let citationPositions=[],citationInputs;
  const localPicker=el('tool-local-position'),localLineJump=el('tool-select-local-line');
  const localCoordinate=el('tool-local-coordinate'),localCoordinateJump=el('tool-local-coordinate-jump');
  const localCopy=el('tool-copy-local-position'),localCopyFallback=el('tool-local-copy-fallback'),localCopyText=el('tool-local-copy-text');
  const localSummary=el('tool-local-summary'),localMap=el('tool-local-map');
  const countCsv=el('line-locator-count');
  const syntaxBox=el('line-locator-syntax'), syntaxInspect=el('line-locator-syntax-inspect'),
    syntaxStart=el('line-locator-syntax-start'), syntaxInfo=el('line-locator-syntax-info');
  let syntaxPosition=null;
  let countCsvOnly=false;
  let localPositions=[],localInputs;
  const catalogActions=el('catalog-next-actions');
  const catalogReferenceNext=el('catalog-reference-next');
  el('catalog-reference-focus')?.addEventListener('click',()=>el('catalog-reference-csv')?.focus());
  const catalogFollowup=el('catalog-followup'),catalogFollowupText=el('catalog-followup-text');
  const findingLookup=el('catalog-finding-lookup'), findingLine=el('catalog-finding-line');
  const findingReturns=findingPicker?[...document.querySelectorAll('[data-catalog-return]')]:[];
  let findingReturnFocus;
  let findingPositions=[], findingInputs, findingIndex;
  let capacityCounts=null;
  let revision=0, hasDraft=false;
  let fictionalAllDayFile=null;
  const pendingFiles=new Map(), failedFiles=new Map();
  const rawCsvInputs=new Map();
  const importedHeaderModes=tool.id==='csv-import-header-collision-review'?new Map():null;
  function headerMode(field,values){
    return field==='observed'&&values.observedDelimiter&&values.observedDelimiter!=='source'
      ?values.observedDelimiter:values.delimiter;
  }
  function staleHeaderMessage(values){
    if(!importedHeaderModes?.size)return '';
    const stale=[...importedHeaderModes].filter(([key,mode])=>mode!==headerMode(key,values));
    if(!stale.length)return '';
    const labels=stale.map(([key])=>key==='data'?'source file':'importer file').join(' and ');
    return 'Separator changed after opening a file. Reopen the '+labels+' or paste the header for the selected separator before running.';
  }
  function reviewedEntries(){
    // Validate the complete value, never a prefix clipped by native maxlength.
    const entries=fields.map(input=>{
      const value=input.value, limit=Number(input.dataset.kitTextLimit);
      if(limit>0&&value.length>limit){
        const max=Math.min(limit,inputLimit).toLocaleString('en-US');
        throw Error('Input exceeds '+max+' characters. Shorten it before running the check. No partial result was created.');
      }
      return [input.dataset.field,value];
    });
    if(importedHeaderModes?.size){
      const message=staleHeaderMessage(Object.fromEntries(entries));
      if(message)throw Error(message);
    }
    if(!tool.requiresRawCsv?.(Object.fromEntries(entries)))return entries;
    return entries.map(([key,value])=>{
      if(!tool.rawCsvFields.includes(key))return [key,value];
      const raw=rawCsvInputs.get(key);
      if(!raw||raw.preview!==value)throw Error(tool.rawCsvMissingMessage||
        'Exact line endings require both original files. Reopen each file without editing its preview.');
      return [key,raw.text];
    });
  }
  const editedFields=new Set();
  const examplePeerNotice=tool.examplePeerNotice||'The other fictional snapshot was cleared. Provide the matching snapshot for this charge.';
  function clear(){revision++;pendingFiles.clear();failedFiles.clear();run.disabled=false;result.value='';el('tool-result').hidden=true;el('tool-status').textContent='';capacityCounts=null;if(capacityLink)capacityLink.parentElement.hidden=true;if(privatePayout){privatePayout.disabled=true;payoutStatus.textContent='';}
    if(scopeOffer)scopeOffer.hidden=true;
    if(catalogActions)catalogActions.hidden=true;
    if(catalogReferenceNext)catalogReferenceNext.hidden=true;
    if(catalogFollowup){catalogFollowup.hidden=true;catalogFollowup.open=false;catalogFollowupText.value='';el('catalog-followup-status')?.replaceChildren();}
    if(syntaxBox){syntaxBox.hidden=true;syntaxInfo.textContent='';syntaxPosition=null;}
    if(citationPicker){citationPicker.parentElement.hidden=true;citationPicker.replaceChildren();citationPositions=[];citationInputs=undefined;}
    if(localPicker){localPicker.parentElement.hidden=true;localPicker.replaceChildren();localPositions=[];localInputs=undefined;updateLocalLineJump();if(localCoordinate)localCoordinate.value='';}
    if(findingPicker){findingPicker.parentElement.hidden=true;findingPicker.replaceChildren();findingPositions=[];findingInputs=undefined;
      findingLookup.hidden=true;findingLine.value='';el('catalog-finding-source').value='src';findingIndex=undefined;resetFindingReturn();}
  }
  function clearForChangedInput(target){
    const otherFailures=tool.holdFailedFileInputs?[...failedFiles].filter(([input])=>input!==target):[];
    if(tool.holdFailedFileInputs){
      for(const input of pendingFiles.keys())if(input!==target)
        otherFailures.push([input,'Input changed while the other file was loading; that file was not used.']);
    }
    clear();
    for(const [input,message] of otherFailures)failedFiles.set(input,message);
  }
  function showHeldFileErrors(){
    const labels=[...failedFiles.keys()].map(input=>tool.failedFileLabels?.[input.dataset.field]||
      (input.dataset.field==='reference'?'reference':
      tool.id==='csvw-positional-header-title-review'?'observed header':'capture')).join(' and ');
    el('tool-status').textContent=[...failedFiles.values()].join(' ')+' To run again, replace or edit the '+labels+' input'+(failedFiles.size>1?'s':'')+'.';
  }
  function showFindingPositions(inputs){
    const {preview,all,hasOverflow,actions=[],followup=''}=tool.findingPositionLists(inputs);
    if(catalogFollowup){catalogFollowupText.value=followup;catalogFollowup.hidden=!followup;}
    if(catalogActions){
      for(const item of catalogActions.querySelectorAll('[data-catalog-action]'))item.hidden=!actions.includes(item.dataset.catalogAction);
      catalogActions.hidden=!actions.length;
    }
    findingPositions=preview;
    if(!findingPositions.length)return;
    findingInputs=inputs;
    findingPicker.replaceChildren(...findingPositions.map(({key,start,end},index)=>
      new Option((key==='src'?'Capture':'Reference')+(start===end?' line '+start:' lines '+start+'–'+end),String(index))));
    findingPicker.parentElement.hidden=false;
    findingIndex=all;
    findingLookup.hidden=!hasOverflow;
    el('catalog-finding-source').options[1].hidden=!String(inputs.reference??'').trim();
  }
  el('catalog-followup-select')?.addEventListener('click',event=>{
    if(!canLocate(event)||catalogFollowup.hidden)return;
    catalogFollowupText.focus();catalogFollowupText.select();
  });
  el('catalog-followup-download')?.addEventListener('click',event=>{
    if(!canLocate(event)||catalogFollowup.hidden||!catalogFollowupText.value)return;
    const draft=catalogFollowupText.value;
    const url=URL.createObjectURL(new Blob([draft+'\n'],{type:'text/plain;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;
    link.download=draft.startsWith('FICTIONAL EXAMPLE — ')?'catalog-follow-up-example.txt':'catalog-follow-up.txt';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    el('catalog-followup-status').textContent='Position-only TXT download requested. Nothing was sent.';
  });
  function canLocate(event){
    if(!event.isTrusted||findingPicker.parentElement.hidden||pendingFiles.size||failedFiles.size)return false;
    if(fields.some(input=>input.value!==findingInputs[input.dataset.field])){clear();return false;}
    return true;
  }
  function resetFindingReturn(){
    findingReturnFocus=undefined;
    for(const button of findingReturns)button.hidden=true;
  }
  function selectFinding(item,returnFocus){
    const target=el('f-'+item.key),starts=[0];
    for(let i=0;i<target.value.length;i++)if(target.value[i]==='\n')starts.push(i+1);
    const from=starts[item.start-1],to=starts[item.end]===undefined?target.value.length:starts[item.end]-1;
    if(from===undefined||to<from)return;
    resetFindingReturn();
    findingReturnFocus=returnFocus;
    const back=findingReturns.find(button=>button.dataset.catalogReturn===item.key);
    if(back)back.hidden=false;
    target.focus();
    target.setSelectionRange(from,to);
    const side=item.key==='src'?'capture':'reference';
    const span=item.start===item.end?' line '+item.start:' lines '+item.start+'–'+item.end;
    el('tool-status').textContent='Selected '+side+span+' in the local input. No values were changed.';
  }
  for(const button of findingReturns)button.addEventListener('click',event=>{
    if(!findingReturnFocus||button.hidden||!canLocate(event))return;
    findingReturnFocus.focus();
    resetFindingReturn();
  });
  el('catalog-finding-select')?.addEventListener('click',event=>{
    if(canLocate(event))selectFinding(findingPositions[Number(findingPicker.value)],findingPicker);
  });
  function locateReportLine(event){
    if(!canLocate(event)||findingLookup.hidden)return;
    const line=findingLine.value.trim(),side=el('catalog-finding-source').value;
    const item=/^[1-9]\d{0,5}$/.test(line)&&findingIndex.get(side+':'+line);
    if(item)selectFinding(item,findingLine);
    else el('tool-status').textContent='No matching source record. Use the cited start line from the findings CSV and choose the same file side.';
  }
  el('catalog-finding-jump')?.addEventListener('click',locateReportLine);
  function showCitationPositions(inputs){
    citationPositions=tool.citationLocations(inputs);
    if(!citationPositions.length)return;
    citationInputs=inputs;
    citationPicker.replaceChildren(...citationPositions.map(({label},i)=>new Option(label,String(i))));
    citationPicker.parentElement.hidden=false;
  }
  function showLocalPositions(inputs,positions){
    if(!positions.length)return;
    localInputs=inputs;localPositions=positions;
    localPicker.replaceChildren(...positions.map(({label},i)=>new Option(label,String(i))));
    localPicker.parentElement.hidden=false;
    updateLocalLineJump();
  }
  function updateLocalLineJump(){
    if(!localLineJump)return;
    localLineJump.hidden=!localPositions[Number(localPicker.value)]?.citedLine;
    if(localCopyFallback){localCopyFallback.hidden=true;localCopyText.value='';}
  }
  localPicker?.addEventListener('change',updateLocalLineJump);
  function selectLocalSpan(event,lineOnly){
    if(!event.isTrusted||!localInputs||pendingFiles.size||failedFiles.size)return;
    if(fields.some(input=>input.value!==localInputs[input.dataset.field])){clear();return;}
    const row=localPositions[Number(localPicker.value)],target=el(row?.field?'f-'+row.field:'f-data');
    if(!row||!target||(lineOnly&&!row.citedLine))return;
    if(row.field){
      selectTextFinding(target,row);
      return;
    }
    const start=lineOnly?row.citedLine:row.start,end=lineOnly?row.citedLine:row.end;
    const span=selectCsvLines(target,start,end);
    if(!span)return;
    const {from,to}=span;
    el('tool-status').textContent=lineOnly?(from===to?'Moved to empty physical line ':'Selected physical line ')+start+'. No values were changed.':
      from===to?'Moved to the empty source line. No values were changed.':'Selected the matching record in your local CSV. No values were changed.';
  }
  function selectCsvLines(target,start,end){
    // A textarea normalizes CR and CRLF to LF. Physical line ordinals are unchanged.
    const value=target.value,starts=[0];
    for(let i=0;i<value.length&&starts.length<=end;i++)if(value[i]==='\n')starts.push(i+1);
    const from=starts[start-1],to=starts[end]===undefined?value.length:starts[end]-1;
    if(from===undefined||to<from)return;
    selectSpan(target,from,to,start);
    return {from,to};
  }
  for(const [button,key] of [[syntaxInspect,'inspectLine'],[syntaxStart,'startLine']])button?.addEventListener('click',event=>{
    if(!event.isTrusted||!syntaxPosition||pendingFiles.size||failedFiles.size)return;
    const line=syntaxPosition[key],target=el('f-data');
    if(selectCsvLines(target,line,line))
      el('tool-status').textContent='Opened physical line '+line+' in your local CSV. No values were changed.';
  });
  function selectSpan(target,from,to,line){
    target.focus({preventScroll:true});
    target.setSelectionRange(from,to);
    const lineHeight=Number.parseFloat(getComputedStyle(target).lineHeight);
    if(Number.isFinite(lineHeight))target.scrollTop=(line-1)*lineHeight;
    target.scrollLeft=0;
    target.scrollIntoView({block:'center'});
  }
  function selectTextFinding(target,row){
    if(!Number.isInteger(row.from)||!Number.isInteger(row.to)||row.from<0||row.to<row.from||
       (row.to===row.from&&!row.allowEmpty)||row.to>target.value.length)return;
    if(row.allowEmpty){const details=target.closest('details');if(details)details.open=true;}
    selectSpan(target,row.from,row.to,row.line);
    el('tool-status').textContent=row.label+(row.from===row.to?' Opened the empty field in your local text; nothing was changed.':' Selected in your local text; nothing was changed.');
  }
  function jumpToTextCoordinate(event){
    if(!event.isTrusted||!localInputs||pendingFiles.size||failedFiles.size)return;
    if(fields.some(input=>input.value!==localInputs[input.dataset.field])){clear();return;}
    const coordinate=/^([1-9]\d{0,5})\s*:\s*([1-9]\d{0,5})$/.exec(localCoordinate.value.trim());
    if(!coordinate){el('tool-status').textContent='Enter a line and code-point column, for example 3:18.';return;}
    const row=tool.locateTextPosition(localInputs,Number(coordinate[1]),Number(coordinate[2]));
    if(row)selectTextFinding(el('f-'+row.field),row);
    else el('tool-status').textContent='No reported character at that location. Use the line and code-point column from this TXT’s latest CSV.';
  }
  localCoordinateJump?.addEventListener('click',jumpToTextCoordinate);
  localCoordinate?.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();jumpToTextCoordinate(event);}});
  el('tool-select-local-position')?.addEventListener('click',event=>selectLocalSpan(event,false));
  localLineJump?.addEventListener('click',event=>selectLocalSpan(event,true));
  localCopy?.addEventListener('click',async event=>{
    if(!event.isTrusted||!localInputs||pendingFiles.size||failedFiles.size)return;
    if(fields.some(input=>input.value!==localInputs[input.dataset.field])){clear();return;}
    const index=localPicker.value,row=localPositions[Number(index)],version=revision;
    if(!row)return;
    try{
      await navigator.clipboard.writeText(row.label);
      if(version===revision&&index===localPicker.value){
        localCopyFallback.hidden=true;localCopyText.value='';
        el('tool-status').textContent='Copied the selected position only.';
      }
    }catch{
      if(version===revision&&index===localPicker.value){
        localCopyText.value=row.label;localCopyFallback.hidden=false;localCopyText.focus();localCopyText.select();
        el('tool-status').textContent='Clipboard access was unavailable. The position is selected for manual copying.';
      }
    }
  });
  el('citation-finding-select')?.addEventListener('click',event=>{
    if(!event.isTrusted||!citationInputs||pendingFiles.size||failedFiles.size)return;
    if(fields.some(input=>input.value!==citationInputs[input.dataset.field])){clear();return;}
    const item=citationPositions[Number(citationPicker.value)];
    if(!item)return;
    const target=el('f-'+item.key),token=tool.citationToken(target.value,item.path);
    if(!token)return;
    target.focus();
    target.setSelectionRange(token.from,token.to);
    el('tool-status').textContent='Selected the ID in the local '+(item.key==='draft'?'Pandoc AST':'CSL bibliography')+' JSON. No values were changed.';
  });
  findingLine?.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.isComposing){event.preventDefault();locateReportLine(event);}
  });
  capacityLink?.addEventListener('click',event=>{
    if(!event.isTrusted||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!capacityCounts)return;
    try{sessionStorage.setItem('kit-receipt-capacity-counts-v1',JSON.stringify({...capacityCounts,time:Date.now()}));}
    catch{ /* The ordinary offer page works without storage. */ }
  });
  function markDraft(){
    hasDraft=true;
    if(quick)quick.textContent='Open fictional example (new tab)';
    if(clearExample)clearExample.hidden=true;
  }
  function clearExamplePeers(target,value){
    if(typeof tool.clearExamplePeersWhen!=='function'||!target.dataset.field)return false;
    try{if(!tool.clearExamplePeersWhen(target.dataset.field,value))return false;}catch{return false;}
    let removed=false;
    fields.forEach(peer=>{
      if(peer===target||!peer.value||(tool.preserveEditedExamplePeers&&editedFields.has(peer)))return;
      const key=peer.dataset.field,sample=exampleByField.get(key);
      if(tool.examplePeerFields&&!tool.examplePeerFields.includes(key))return;
      try{
        const isExample=tool.isFictionalField?tool.isFictionalField(key,peer.value):
          tool.normalizeExample(key,peer.value)===tool.normalizeExample(key,sample);
        if(isExample){
          peer.value='';removed=true;
        }
      }catch{}
    });
    return removed;
  }
  function resetDependentFields(target){
    const keys=tool.resetDependentFields?.[target.dataset.field];
    if(!Array.isArray(keys))return false;
    const peers=fields.filter(peer=>peer!==target&&keys.includes(peer.dataset.field)&&peer.value);
    for(const peer of peers)peer.value='';
    return peers.length>0;
  }
  form.addEventListener('input',event=>{
    if(event.target.type==='file')return;
    fictionalAllDayFile=null;
    rawCsvInputs.delete(event.target.dataset.field);
    importedHeaderModes?.delete(event.target.dataset.field);
    if(event.target.dataset.field)editedFields.add(event.target);
    markDraft();clearForChangedInput(event.target);
    if(resetDependentFields(event.target))
      el('tool-status').textContent=tool.resetDependentMessage;
    else if(clearExamplePeers(event.target,event.target.value))
      el('tool-status').textContent=examplePeerNotice;
    if(tool.holdFailedFileInputs&&failedFiles.size)showHeldFileErrors();
    else if(importedHeaderModes?.size){
      const message=staleHeaderMessage(Object.fromEntries(fields.map(input=>[input.dataset.field,input.value])));
      if(message)el('tool-status').textContent=message;
    }
  });
  el('catalog-remove-reference')?.addEventListener('click',()=>{
    const input=el('f-reference');
    input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));
    if(!failedFiles.size)el('tool-status').textContent='Reference removed. Run to check the capture on its own.';
  });
  const flacRemoveAfter=el('flac-remove-after');
  if(flacRemoveAfter){
    flacRemoveAfter.disabled=false;
    flacRemoveAfter.addEventListener('click',()=>{
      const after=el('f-after');
      after.value='';after.dispatchEvent(new Event('input',{bubbles:true}));
      if(!failedFiles.size)el('tool-status').textContent='After removed. Select Run to check Before alone.';
    });
  }
  if(quick&&tool.id==='pdf-production-box-audit'){
    for(const id of ['pdfinfo-output','pdfinfo-minimum-mm'])
      el(id)?.addEventListener('input',markDraft);
  }
  const allDayFile=el('all-day-local-file');
  if(allDayFile&&typeof tool.readAllDayFile==='function'){
    const start=el('f-start'),end=el('f-end'),status=el('tool-status');
    allDayFile.addEventListener('change',async()=>{
      const file=allDayFile.files?.[0];
      if(!file)return;
      allDayFile.value='';fictionalAllDayFile=null;markDraft();clear();
      start.value='';end.value='';
      const chosen=revision;
      run.disabled=true;status.textContent='Reading dates locally…';
      try{
        const {dates,fictional}=await tool.readAllDayFile(file);
        if(chosen!==revision)return;
        start.value=dates.start;end.value=dates.end;
        if(fictional)fictionalAllDayFile=dates;
        status.textContent='Dates loaded locally. Select Run to check the last included day.';
      }catch(error){if(chosen===revision)status.textContent=error.message+' No dates were kept.';}
      finally{if(chosen===revision)run.disabled=false;}
    });
    allDayFile.disabled=false;
  }
  const gerberArchive=el('gerber-complete-zip');
  if(gerberArchive&&typeof tool.readJobArchive==='function'){
    const status=el('tool-status');
    gerberArchive.addEventListener('change',async()=>{
      const file=gerberArchive.files?.[0];
      if(!file)return;
      gerberArchive.value='';markDraft();clear();editedFields.clear();
      for(const field of fields)field.value='';
      const chosen=revision;
      run.disabled=true;status.textContent='Reading the directory and the Gerber Job locally…';
      try{
        const values=await tool.readJobArchive(file,()=>chosen!==revision);
        if(chosen!==revision)return;
        for(const field of fields){field.value=values[field.dataset.field];editedFields.add(field);}
        status.textContent='Job and ZIP names loaded locally. Select Run to compare them.';
      }catch(error){if(chosen===revision)status.textContent=error.message+' No previous inputs were kept.';}
      finally{if(chosen===revision)run.disabled=false;}
    });
    document.addEventListener('DOMContentLoaded',()=>{
      if(typeof globalThis.KitGerberJobZip==='function')gerberArchive.disabled=false;
    },{once:true});
  }
  const worldFile=el('tool-world-file');
  if(worldFile&&typeof tool.validateWorldFile==='function'){
    worldFile.addEventListener('change',async()=>{
      const file=worldFile.files?.[0];
      if(!file)return;
      worldFile.value='';markDraft();clear();
      const chosen=revision,status=el('tool-status'),target=el('f-coeff');
      try{
        if(file.size>4096)throw Error('Choose a world file no larger than 4 KiB.');
        run.disabled=true;
        status.textContent='Reading the world file locally…';
        let text;
        try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
        catch{throw Error('Could not read a UTF-8 world file.');}
        if(chosen!==revision)return;
        tool.validateWorldFile(text);
        target.value=text;
        status.textContent='World file loaded locally. Review the other field, then select Run.';
      }catch(error){if(chosen===revision)status.textContent=error.message+' Existing inputs were kept.';}
      finally{if(chosen===revision)run.disabled=false;}
    });
    worldFile.disabled=false;
  }
  if(probeFile){
    const target=el('f-observed'),limit=120000;
    probeFile.addEventListener('change',async()=>{
      const file=probeFile.files?.[0];
      if(!file)return;
      markDraft();probeFile.value='';clear();
      const validate=typeof tool.validateProbeFile==='function';
      if(validate)target.value='';
      const chosen=revision,status=el('tool-status');
      try{
        if(file.size>limit*4+3)throw Error('The JSON file is too large.');
        run.disabled=true;status.textContent='Reading FFprobe JSON locally…';
        let text;
        try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
        catch{throw Error('Could not read UTF-8 FFprobe JSON.');}
        if(chosen!==revision)return;
        if(text.length>limit)throw Error('FFprobe JSON exceeds 120,000 characters.');
        if(validate)tool.validateProbeFile(text);
        else{
          let data;
          try{data=JSON.parse(text);}catch{throw Error('Choose a valid FFprobe JSON file, not the media itself.');}
          if(!Array.isArray(data?.streams))throw Error('The FFprobe JSON needs a streams array.');
        }
        target.value=text;
        status.textContent='FFprobe JSON loaded locally. Review the streams, then select Run.';
      }catch(error){if(chosen===revision)status.textContent=error.message+(validate?' No readback is loaded; choose a valid report or paste its JSON.':target.value?' The existing input was kept.':'');}
      finally{if(chosen===revision)run.disabled=false;}
    });
    probeFile.disabled=false;
  }
  for(const picker of form.querySelectorAll('[data-kit-json-field],[data-kit-tsv-field],[data-kit-srt-field],[data-kit-vtt-field],[data-kit-csv-field],[data-kit-font-report],[data-kit-sitemap-urlset],[data-kit-sitemap-batch],[data-kit-lfs-artifact],[data-kit-zip-names],[data-kit-flac-streaminfo]')){
    const json=Object.hasOwn(picker.dataset,'kitJsonField'),srt=Object.hasOwn(picker.dataset,'kitSrtField');
    const vtt=Object.hasOwn(picker.dataset,'kitVttField'),csv=Object.hasOwn(picker.dataset,'kitCsvField');
    const csvHeader=csv&&typeof tool.readCsvHeader==='function';
    const font=Object.hasOwn(picker.dataset,'kitFontReport');
    const sitemap=Object.hasOwn(picker.dataset,'kitSitemapUrlset')&&typeof tool.readSitemapUrlset==='function';
    const batch=Object.hasOwn(picker.dataset,'kitSitemapBatch')&&typeof tool.readSitemapBatch==='function';
    const utmHar=Object.hasOwn(picker.dataset,'kitUtmHar')&&typeof tool.readUtmHar==='function';
    const artifact=Object.hasOwn(picker.dataset,'kitLfsArtifact')&&typeof tool.readLfsArtifact==='function';
    const zipNames=Object.hasOwn(picker.dataset,'kitZipNames')&&typeof tool.readZipNames==='function';
    const flac=Object.hasOwn(picker.dataset,'kitFlacStreaminfo')&&typeof tool.readFlacStreamInfo==='function';
    const kind=flac?'FLAC header':batch?'Child sitemap XML':zipNames?'ZIP entry list':artifact?'Release artifact':json?'JSON':srt?'SRT':vtt?'WebVTT':csv?(tool.id==='catalog-capture-product-link-review'?'CSV or TSV':'CSV'):font?'pdffonts report':sitemap?'Sitemap file':utmHar?'HAR':Object.hasOwn(picker.dataset,'kitTextFile')?'Text file':'TSV';
    const target=el('f-'+(flac?picker.dataset.kitFlacStreaminfo:batch?picker.dataset.kitSitemapBatch:zipNames?picker.dataset.kitZipNames:artifact?'observed':json?picker.dataset.kitJsonField:srt?picker.dataset.kitSrtField:vtt?picker.dataset.kitVttField:csv?picker.dataset.kitCsvField:font?'src':sitemap?(picker.dataset.kitSitemapUrlset||'urls'):picker.dataset.kitTsvField));
    if(!target)continue;
    picker.addEventListener('change',async()=>{
      const file=picker.files?.[0];
      if(!file)return;
      const files=batch?[...picker.files]:null;
      picker.value='';markDraft();
      const keepRaw=csv&&tool.rawCsvFields?.includes(target.dataset.field);
      if(keepRaw)rawCsvInputs.delete(target.dataset.field);
      if(!pendingFiles.size)clearForChangedInput(target);
      // Do not leave the previous file available on tools that require a fresh capture.
      if(tool.discardPriorOnFile||(privatePayout&&target.dataset.field==='report'))target.value='';
      const token={},status=el('tool-status');
      const current=()=>pendingFiles.get(target)===token;
      pendingFiles.set(target,token);
      failedFiles.delete(target);
      run.disabled=true;status.textContent='Reading '+kind+' locally…';
      try{
        if(!flac&&!artifact&&!zipNames&&(!file.size||(!csvHeader&&file.size>((utmHar||(batch&&tool.id==='sitemap-child-url-coverage-review'))?4194304:sitemap?2097152:inputLimit*4+3))))throw Error('Choose a nonempty '+kind+' file within the input limit.');
        let text, openedHeaderMode;
        let bytes=flac||batch||artifact||zipNames||csvHeader?null:await file.arrayBuffer();
        if(!current())return;
        if(sitemap){
          const signature=new Uint8Array(bytes,0,Math.min(bytes.byteLength,2));
          if(signature[0]===31&&signature[1]===139){
            if(!globalThis.DecompressionStream)throw Error('This browser cannot decompress gzip; decompress the file locally first.');
            const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
            const buffer=new Uint8Array(2097152);
            let total=0;
            try{
              for(;;){
                let next;
                try{next=await reader.read();}catch{throw Error('This gzip file could not be decompressed and verified.');}
                if(!current())return;
                if(next.done)break;
                if(total+next.value.length>buffer.length)throw Error('The decompressed XML exceeds 2 MiB. Open a smaller sitemap or paste a matching URL extract.');
                buffer.set(next.value,total);total+=next.value.length;
              }
            }finally{void reader.cancel().catch(()=>{});}
            bytes=buffer.subarray(0,total);
          }
        }
        if(flac)text=await tool.readFlacStreamInfo(file);
        else if(batch)text=await tool.readSitemapBatch(files,()=>!current());
        else if(zipNames)text=await tool.readZipNames(file,()=>!current());
        else if(artifact)text=await tool.readLfsArtifact(file);
        else if(csvHeader){
          const values=Object.fromEntries(fields.map(x=>[x.dataset.field,x.value]));
          if(importedHeaderModes)openedHeaderMode=headerMode(picker.dataset.kitCsvField,values);
          text=await tool.readCsvHeader(file,values,picker.dataset.kitCsvField);
        }
        else if(csv&&tool.decodeCsvFile)text=tool.decodeCsvFile(bytes);
        else if(Object.hasOwn(picker.dataset,'kitTextFile')&&typeof tool.decodeTextFile==='function')
          text=tool.decodeTextFile(bytes,target.dataset.field);
        else{
          try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:tool.preserveUtf8Bom===true}).decode(bytes);}
          catch{throw Error('Use UTF-8 text for this '+kind+' input.');}
        }
        if(!current())return;
        if(sitemap)text=tool.readSitemapUrlset(text);
        if(utmHar)text=tool.readUtmHar(text);
        if(text.length>inputLimit)throw Error('Limit each '+kind+' input to '+inputLimitLabel+' characters.');
        if(json){
          let data;
          try{data=JSON.parse(text);}catch{throw Error('Invalid JSON.'+(target.value?' The existing input was kept.':''));}
          if(!data||typeof data!=='object'||(!tool.acceptsJsonArray&&Array.isArray(data)))
            throw Error(tool.acceptsJsonArray?'Choose a JSON object or array document.':'Choose a JSON object document.');
          if(tool.validateJsonFile){
            try{tool.validateJsonFile(picker.dataset.kitJsonField,text);}
            catch(error){throw Error(error.message+(target.value?' The existing input was kept.':''));}
          }
        }else if(Object.hasOwn(picker.dataset,'kitTextFile')&&tool.acceptPlainTextControls===true){
          if(!text.length)throw Error('Choose a nonempty UTF-8 text file.');
        }else if((!text.trim()&&!(csvHeader&&tool.id==='csv-import-header-collision-review'&&text.includes('\t')))||text.includes('\u0000'))throw Error('Choose a nonempty '+(csv&&tool.decodeCsvFile?'text ':'UTF-8 ')+kind+', not a '+(srt?'media file':'spreadsheet or binary file')+'.');
        if(srt){
          try{tool.validateFile(picker.dataset.kitSrtField,text);}
          catch(error){throw Error(error.message+' The existing input was kept.');}
        }
        if(vtt)tool.validateVttFile(text,picker.dataset.kitVttField);
        if(Object.hasOwn(picker.dataset,'kitTextFile')){
          if(tool.validateTextFileForField)tool.validateTextFileForField(text,target.dataset.field);
          else if(tool.validateTextFile)tool.validateTextFile(text);
        }
        if(csv&&!csvHeader)tool.validateCsvFile(picker.dataset.kitCsvField,text);
        if(font){
          try{tool.run({src:text});}
          catch(error){throw Error(error.message+' The existing input was kept.');}
        }
        if(picker.dataset.kitTsvField&&tool.validateTsvFile){
          try{tool.validateTsvFile(picker.dataset.kitTsvField,text);}
          catch(error){throw Error(error.message+' The existing input was kept.');}
        }
        token.resetDependent=target.value!==text&&resetDependentFields(target);
        token.removedExamplePeer=(flac||artifact||zipNames||json||sitemap||batch||Boolean(picker.dataset.kitTsvField)||(csv&&tool.clearExamplePeersOnCsv))&&clearExamplePeers(target,text);
        target.value=text;
        if(openedHeaderMode!==undefined)importedHeaderModes.set(target.dataset.field,openedHeaderMode);
        if(keepRaw)rawCsvInputs.set(target.dataset.field,{text,preview:target.value});
        if(tool.preserveImportedExamplePeers)editedFields.add(target);
      }catch(error){if(current())failedFiles.set(target,error.message+
        ((font||vtt||csv||sitemap||utmHar)&&target.value&&!error.message.endsWith(' The existing input was kept.')?' The existing input was kept.':''));}
      finally{
        if(current()){
          pendingFiles.delete(target);
          run.disabled=pendingFiles.size>0;
          status.textContent=run.disabled?'Reading remaining files locally…':
            failedFiles.size?[...failedFiles.values()].join(' '):
              token.resetDependent?kind+' loaded locally. '+tool.resetDependentMessage:
              token.removedExamplePeer?kind+' loaded locally. '+examplePeerNotice:
              kind+' loaded locally. Review the inputs, then select Run.';
          if(!run.disabled&&tool.holdFailedFileInputs&&failedFiles.size)showHeldFileErrors();
        }
      }
    });
    picker.disabled=false;
  }
  for(const picker of form.querySelectorAll('[data-kit-basename-field]')){
    const target=fields.find(input=>input.dataset.field===picker.dataset.kitBasenameField);
    if(!target||typeof tool.basenameSelection!=='function')continue;
    picker.addEventListener('change',()=>{
      if(!picker.files?.length)return;
      markDraft();clearForChangedInput(target);
      const status=el('tool-status');
      try{
        // This adapter accepts names only. No File, Blob, size, path or bytes enter the tool.
        if(picker.files.length>tool.basenameSelectionLimit)throw Error('Select at most '+tool.basenameSelectionLimit.toLocaleString('en-US')+' attachments.');
        const names=Array.from(picker.files,file=>file.name);
        target.value=tool.basenameSelection(names);
        if(failedFiles.size)showHeldFileErrors();
        else status.textContent='Listed '+names.length+' attachment '+(names.length===1?'name':'names')+' locally. Select Run to check the worksheet.';
      }catch(error){
        target.value='';
        failedFiles.set(target,error.message);
        showHeldFileErrors();
      }finally{picker.value='';}
    });
    picker.disabled=false;
  }
  const prefixPicker=el('tool-epub-prefix-file');
  if(prefixPicker){
    const target=el('f-prefix');
    prefixPicker.addEventListener('change',async()=>{
      const file=prefixPicker.files?.[0];
      if(!file)return;
      prefixPicker.value='';target.value='';markDraft();clear();
      const chosen=revision,status=el('tool-status');
      run.disabled=true;
      try{
        const bytes=new Uint8Array(await file.slice(0,128).arrayBuffer());
        if(chosen!==revision)return;
        if(!bytes.length)throw Error('The selected file is empty. Open another EPUB or paste its prefix.');
        target.value=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
        status.textContent=bytes.length+' bytes read locally. Select Run to check the prefix.';
      }catch(error){if(chosen===revision)status.textContent=error.message;}
      finally{if(chosen===revision)run.disabled=false;}
    });
    prefixPicker.disabled=false;
  }
  const svgFile=el('tool-svg-file');
  if(svgFile){
    svgFile.addEventListener('change',async()=>{
      const file=svgFile.files?.[0];
      if(!file)return;
      svgFile.value='';markDraft();clear();
      const chosen=revision,status=el('tool-status'),limit=256*1024;
      run.disabled=true;status.textContent='Reading SVG dimensions locally…';
      try{
        if(!file.size||file.size>limit)throw Error('Choose a nonempty UTF-8 SVG of at most 256 KiB.');
        let text;
        try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
        catch{throw Error('Could not read UTF-8 SVG.');}
        if(chosen!==revision)return;
        // Parse only in a detached XML document; never render the SVG or insert
        // its nodes into the page. Refuse DTDs and external XML stylesheets.
        if(/<!DOCTYPE\b|<\?xml-stylesheet\b/i.test(text))throw Error('SVG documents with a doctype or XML stylesheet are not supported.');
        const doc=new DOMParser().parseFromString(text,'image/svg+xml'),root=doc.documentElement;
        if(root?.localName!=='svg'||root.namespaceURI!=='http://www.w3.org/2000/svg'||
           doc.getElementsByTagNameNS('*','parsererror').length)
          throw Error('Choose a valid standalone SVG document.');
        const width=(root.getAttribute('width')||'').trim(),height=(root.getAttribute('height')||'').trim();
        tool.validateDeclaredPair(width,height);
        el('f-svgWidth').value=width;el('f-svgHeight').value=height;
        status.textContent='Root dimensions loaded locally. Check the destination viewport before you run.';
      }catch(error){if(chosen===revision)status.textContent=error.message+' Existing fields were kept.';}
      finally{if(chosen===revision)run.disabled=false;}
    });
    svgFile.disabled=false;
  }
  const ttmlFile=el('tool-ttml-parameters-file');
  if(ttmlFile&&tool.id==='ttml-media-frame-multiplier-readback'){
    ttmlFile.addEventListener('change',async()=>{
      const file=ttmlFile.files?.[0];
      if(!file)return;
      const pairs=el('ttml-pairs')?.checked;
      ttmlFile.value='';markDraft();clear();
      const chosen=revision,status=el('tool-status');
      run.disabled=true;status.textContent='Reading TTML root parameters locally…';
      try{
        if(!file.size||file.size>256*1024)throw Error('Choose a nonempty UTF-8 TTML file of at most 256 KiB.');
        let text;
        try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
        catch{throw Error('Could not read UTF-8 TTML.');}
        if(chosen!==revision)return;
        if(/<!DOCTYPE\b|<!ENTITY\b|<\?xml-stylesheet\b/i.test(text))throw Error('TTML with a doctype, entity declaration or XML stylesheet is not supported.');
        const encoding=/^<\?xml\s+[^?]*?\bencoding\s*=\s*(["'])([^"']+)\1/i.exec(text)?.[2];
        if(encoding&&!/^utf-8$/i.test(encoding))throw Error('The XML declaration must identify UTF-8 when it supplies an encoding.');
        const doc=new DOMParser().parseFromString(text,'application/xml'),root=doc.documentElement;
        if(root?.localName!=='tt'||root.namespaceURI!=='http://www.w3.org/ns/ttml'||
           doc.getElementsByTagNameNS('*','parsererror').length)
          throw Error('Choose a valid TTML document with a namespaced tt root.');
        const ns='http://www.w3.org/ns/ttml#parameter';
        const parameters=Object.fromEntries(Object.entries({base:'timeBase',rate:'frameRate',multiplier:'frameRateMultiplier'})
          .map(([field,attr])=>[field,(root.getAttributeNS(ns,attr)||'').trim()]));
        if(Object.values(parameters).some(v=>!v))throw Error('The TTML root must explicitly declare timeBase, frameRate and frameRateMultiplier.');
        tool.validateTimingParameters(parameters);
        let spanSummary;
        if(pairs){
          const body=Array.from(root.children).filter(x=>x.namespaceURI===root.namespaceURI&&x.localName==='body');
          if(body.length!==1)throw Error('Expected one TTML body.');
          const paragraphs=body[0].getElementsByTagNameNS(root.namespaceURI,'p');
          if(!paragraphs.length||paragraphs.length>50)throw Error('Choose a file with 1 to 50 paragraphs or turn off pair import.');
          const lines=[];
          for(const p of paragraphs){
            for(const key of ['begin','end']){
              const value=(p.getAttribute(key)||'').trim();
              if(!value)throw Error('Paragraph '+(Math.floor(lines.length/2)+1)+' needs an explicit '+key+'.');
              lines.push(value);
            }
          }
          if(lines.some(value=>/[\r\n]/.test(value)))throw Error('Expected one frame expression per attribute.');
          parameters.times=lines.join('\n');
          // Apply nothing until every offset and frame index passes the calculator.
          spanSummary=tool.checkParagraphPairs(parameters);
        }
        for(const [field,value] of Object.entries(parameters))el('f-'+field).value=value;
        status.textContent=pairs?
          'Loaded '+parameters.times.split('\n').length/2+' paragraph pair(s) locally. '+spanSummary+' Select Run. Odd lines: begin; even lines: end.':
          'Root parameters loaded locally. No subtitle text or time expressions were copied.';
      }catch(error){if(chosen===revision)status.textContent=error.message+' Existing fields were kept.';}
      finally{if(chosen===revision)run.disabled=false;}
    });
    ttmlFile.disabled=false;
  }
  if(csvFile){
    const csvText=el('f-csv');
    csvFile.addEventListener('change',async()=>{
      const file=csvFile.files?.[0];
      if(!file)return;
      markDraft();
      csvFile.value='';
      clear();
      const chosen=revision;
      const status=el('tool-status');
      try{
        if(file.size===0)throw Error('The CSV file is empty.');
        if(file.size>inputLimit*4+3)throw Error('The CSV file is too large. Choose a smaller file.');
        run.disabled=true;status.textContent='Reading CSV locally…';
        let bytes;
        try{bytes=await file.arrayBuffer();}catch{throw Error('Could not read this file. Try again or paste the CSV text.');}
        if(chosen!==revision)return;
        let text;
        try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('Use UTF-8 CSV. Re-export as CSV UTF-8 or paste the CSV text.');}
        if(text.includes('\u0000'))throw Error('This file contains binary data. Re-export it as CSV UTF-8.');
        if(!text.trim())throw Error('The CSV file is empty.');
        if(text.length>inputLimit)throw Error('Limit each input to '+inputLimitLabel+' characters.');
        if(typeof tool.validateLocalCsv==='function')tool.validateLocalCsv(text);
        csvText.value=text;
        status.textContent='CSV loaded locally. Review it, then select Run.';
      }catch(error){if(chosen===revision)status.textContent=error.message+(csvText.value?' The existing input was kept.':'');}
      finally{if(chosen===revision)run.disabled=false;}
    });
    csvFile.disabled=false;
  }
  function loadExample(values={},rawDemo=false){
    fictionalAllDayFile=null;
    clear();
    rawCsvInputs.clear();
    importedHeaderModes?.clear();
    hasDraft=false;
    editedFields.clear();
    if(quick)quick.textContent='Run the fictional example';
    fields.forEach(input=>{input.value=values[input.dataset.field]??exampleByField.get(input.dataset.field);});
    for(const input of fields){
      const key=input.dataset.field,provided=Object.hasOwn(values,key);
      // Textareas normalize line endings. Only bundled, opted-in quick demos
      // may seed raw snapshots, just like the default bundled example.
      const text=provided ? (rawDemo&&tool.rawCsvQuickDemos&&tool.rawCsvFields?.includes(key)?values[key]:undefined)
        : tool.rawCsvExample?.[key];
      if(typeof text==='string')rawCsvInputs.set(key,{text,preview:input.value});
    }
    if(clearExample)clearExample.hidden=false;
    el('tool-status').textContent='Example loaded. Select Run to see the result.';
    page.dispatchEvent(new Event('kit:example-loaded'));
  }
  clearExample?.addEventListener('click',()=>{
    if(clearExample.hidden||hasDraft)return;
    for(const input of fields){
      input.value=input.dataset.clearValue??'';
      input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    el('tool-status').textContent='Example cleared. Enter your own data.';
    fields[0]?.focus();
  });
  function isExample(entries){
    if(tool.id==='ttml-media-frame-multiplier-readback'){
      const {base,rate,multiplier,times}=Object.fromEntries(entries);
      if(base==='media'&&rate==='24'&&multiplier==='1000 1001'&&times==='36f\n72f')return true;
    }
    if(tool.id==='concat-list-builder'){
      const list=String(Object.fromEntries(entries).src||'').trim().replace(/\r\n?/g,'\n');
      if(list==='SC12A_SHB_T04_CAMA.mov\nSC12A_SHB_T03_CAMA.mov'||list==='SC12A_SHB_T03_CAMA.mov\nSC12A_SHB_T04_CAMA.mov')return true;
    }
    if(fictionalAllDayFile&&entries.every(([key,value])=>fictionalAllDayFile[key]===value))return true;
    if(tool.isFictionalRun?.(Object.fromEntries(entries)))return true;
    const normalize=value=>String(value).replace(/\r\n?/g,'\n').trim();
    const exampleValue=(key,value)=>{
      if(tool.normalizeRawExample)return tool.normalizeRawExample(key,value);
      const normalized=normalize(value);
      if(tool.normalizeExample)return tool.normalizeExample(key,normalized);
      // pdfinfo may use padded decimals for the same fictional boxes.
      if(tool.id!=='pdf-production-box-audit')return normalized;
      return normalized.split(normalized.includes(',')?/\s*,\s*/:/\s+/).map(x=>Number(x)).join(',');
    };
    const numericFields=new Set(fields.filter(input=>input.type==='number').map(input=>input.dataset.field));
    const compare=(key,v,reference)=>tool.exampleIgnoreFields?.includes(key)||exampleValue(key,v)===exampleValue(key,reference)||
      (numericFields.has(key)&&v.trim()&&String(reference).trim()&&Number.isFinite(Number(v))&&Number(v)===Number(reference));
    return entries.every(([key,v])=>compare(key,v,exampleByField.get(key))) ||
      ['guideValue','alternateGuideValue'].some(key=>fields.every((input,i)=>Object.hasOwn(input.dataset,key) &&
        compare(...entries[i],input.dataset[key])));
  }
  load.addEventListener('click',()=>loadExample());
  if(tool.quickDemos){
    for(const button of page.querySelectorAll('[data-kit-demo]')){
      const key=button.dataset.kitDemo;
      if(!Object.hasOwn(tool.quickDemos,key))continue;
      button.disabled=false;
      button.addEventListener('click',()=>{
        const inputs=fields.map(input=>[input.dataset.field,input.value]);
        if((pendingFiles.size||(hasDraft&&inputs.some(([,value])=>value)&&!isExample(inputs)))&&
          !confirm(tool.demoReplacePrompt||'Replace your current inputs with a fictional sample?'))return;
        loadExample(tool.quickDemos[key],true);
        for(const picker of form.querySelectorAll('input[type=file]'))picker.value='';
        form.requestSubmit(run);
        if(!el('tool-result').hidden)result.focus();
      });
    }
  }
  if(countCsv){
    countCsv.disabled=false;
    countCsv.addEventListener('click',event=>{
      if(!event.isTrusted||run.disabled)return;
      countCsvOnly=true;
      try{form.requestSubmit(run);}
      finally{countCsvOnly=false;}
      if(!el('tool-result').hidden)result.focus();
    });
  }
  form.addEventListener('submit',event=>{
    event.preventDefault();if(run.disabled)return;
    if(tool.holdFailedFileInputs&&failedFiles.size){showHeldFileErrors();return;}
    clear();
    try{
      const entries=countCsvOnly?reviewedEntries().map(([key,value])=>[key,key==='where'?'':value]):reviewedEntries();
      if(entries.some(([,v])=>v.length>inputLimit))throw Error('Limit each input to '+inputLimitLabel+' characters.');
      const inputs=Object.fromEntries(entries);
      const scope=scopeOffer?tool.runWithOffer(inputs):null;
      const local=localPicker?tool.runWithLocalPositions(inputs):null;
      const text=scope?scope.text:local?local.text:tool.run(inputs);
      if(typeof text!=='string')throw Error('The tool did not return a text result.');
      if(text.length>500000)throw Error('Result is too large. Use a smaller input.');
      result.value=text;el('tool-result').hidden=false;
      if(catalogReferenceNext)catalogReferenceNext.hidden=Boolean(inputs.reference.trim());
      if(scopeOffer)scopeOffer.hidden=!event.isTrusted||!scope.showOffer;
      if(findingPicker)showFindingPositions(inputs);
      if(citationPicker)showCitationPositions(inputs);
      if(local){
        localSummary.textContent=local.summary;localSummary.hidden=!local.summary;
        if(localMap)localMap.hidden=local.countOnly;
        showLocalPositions(inputs,local.positions);
      }
      if(capacityLink&&event.isTrusted){
        capacityCounts=tool.pilotHandoff(inputs);
        capacityLink.parentElement.hidden=!capacityCounts;
      }
      if(privatePayout&&event.isTrusted){
        try{
          tool.privatePayoutTsv(inputs);
          privatePayout.disabled=false;
          payoutStatus.textContent='Selected amounts are ready for a separate bank tie-out. The TSV is private.';
        }catch(error){payoutStatus.textContent=error.message;}
      }
      el('tool-status').textContent=page.hasAttribute('data-ga4')?'Result ready. Your input stayed in this browser.':'Result ready. Nothing was sent.';
      if(tool.id==='caption-drift-two-anchor'&&entries.find(([key])=>key==='checkpoint')?.[1].trim())
        el('tool-status').textContent+=' Middle checkpoint passed.';
      if(page.hasAttribute('data-ga4') && event.isTrusted && !(scope?scope.fictional:isExample(entries)))page.dispatchEvent(new Event('kit:real-tool-run'));
    }catch(error){
      el('tool-status').textContent=error?.message || 'Could not process this input.';
      if(syntaxBox&&error?.csvSyntaxPosition){
        syntaxPosition=error.csvSyntaxPosition;
        const {startLine,inspectLine,detectedLine}=syntaxPosition;
        syntaxInfo.textContent='No record map was produced. The record being read starts at physical line '+startLine+'. '+
          (inspectLine!==detectedLine?'The unclosed field starts at physical line '+inspectLine+'; the parser reached the end at line '+detectedLine+'.':
           'Inspect physical line '+inspectLine+'.');
        syntaxInspect.textContent='Select physical line '+inspectLine;
        syntaxStart.textContent='Select record start (line '+startLine+')';
        syntaxStart.hidden=startLine===inspectLine;
        syntaxBox.hidden=false;
      }
    }
  });
  privatePayout?.addEventListener('click',event=>{
    if(!event.isTrusted||privatePayout.disabled||pendingFiles.size||failedFiles.size||el('tool-result').hidden)return;
    try{
      const entries=fields.map(input=>[input.dataset.field,input.value]);
      const data=tool.privatePayoutTsv(Object.fromEntries(entries));
      const url=URL.createObjectURL(new Blob([data],{type:'text/tab-separated-values;charset=utf-8'}));
      const link=document.createElement('a');
      link.href=url;link.download=isExample(entries)?'fictional-payout-private.tsv':'stripe-payout-private.tsv';
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      payoutStatus.textContent='Private TSV download requested. Enter the independently verified bank amount in the separate tie-out.';
    }catch(error){privatePayout.disabled=true;payoutStatus.textContent=error.message||'Could not export the private TSV.';}
  });
  copy.addEventListener('click',async()=>{
    const version=revision;
    try{await navigator.clipboard.writeText(result.value);if(version===revision)el('tool-status').textContent='Copied to your clipboard.';}
    catch{if(version===revision){result.focus();result.select();el('tool-status').textContent='Copy was unavailable. The result is selected for manual copying.';}}
  });
  const visibilityDraft=el('visibility-plan-draft');
  if(visibilityDraft&&typeof tool.planDraftCsv==='function'){
    const observed=el('f-observed'), status=el('tool-status');
    visibilityDraft.addEventListener('click',event=>{
      if(!event.isTrusted)return;
      if(pendingFiles.has(observed)||failedFiles.has(observed)){
        status.textContent='Wait for the export to load successfully or provide a valid export.';
        return;
      }
      if(!observed?.value.trim()){
        status.textContent='Open or paste your Shopify Product export before preparing a plan draft.';
        return;
      }
      let draft;
      try{draft=tool.planDraftCsv(observed.value);}
      catch(error){status.textContent=error.message;return;}
      try{
        const url=URL.createObjectURL(new Blob([draft.csv],{type:'text/csv;charset=utf-8'}));
        const link=document.createElement('a');
        link.href=url;link.download='shopify-handle-only-plan-draft.csv';
        document.body.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
        status.textContent='Draft downloaded: '+draft.count+' handles. Withheld handles: '+draft.withheldHandles+
          '; rows without a valid handle: '+draft.invalidRows+'. Both approval columns are blank.';
      }catch{status.textContent='Could not download the plan draft. Your inputs were kept.';}
    });
    visibilityDraft.disabled=false;
  }
  function downloadReview(details){
    const prepared=!details&&typeof tool.fileExport==='function',exporter=details?tool.detailCsv:prepared?tool.fileExport:tool.reviewCsv;
    if(el('tool-result').hidden||!result.value||typeof exporter!=='function')return;
    try{
      const entries=reviewedEntries();
      const data=exporter.call(tool,Object.fromEntries(entries));
      const tsv=prepared&&tool.fileExportFormat==='tsv', format=tsv?'TSV':'CSV';
      const url=URL.createObjectURL(new Blob([data],{type:(tsv?'text/tab-separated-values':'text/csv')+';charset=utf-8'}));
      const link=document.createElement('a');
      link.href=url;
      const detailSuffix=['positions','summary','tile-zoom'].includes(tool.detailExportSuffix)?tool.detailExportSuffix:'blockers';
      const detailLabel=detailSuffix==='positions'?'Positions':detailSuffix==='summary'?'Summary':detailSuffix==='tile-zoom'?'Tile zoom results':'Blocker';
      link.download=tool.id+(details?((isExample(entries)?'-example-':'-')+detailSuffix+'.csv'):
        prepared?(tsv?'-prepared.tsv':'-prepared.csv'):isExample(entries)?'-example-findings.csv':'-findings.csv');
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      el('tool-status').textContent=(details?detailLabel:prepared?'Prepared':'Findings')+' '+format+' download requested. Your data stayed on this device.';
    }catch{el('tool-status').textContent='Could not export the file. Run the check again.';}
  }
  el('tool-review-csv')?.addEventListener('click',()=>downloadReview(false));
  el('tool-detail-csv')?.addEventListener('click',()=>downloadReview(true));
  if(download)download.addEventListener('click',()=>{
    if(el('tool-result').hidden || !result.value)return;
    try {
      const drift=tool.id==='caption-drift-two-anchor';
      const normalizedSampleNames=['concat-list-builder','perfect-bind-cover-spine','purchase-order-receiving',
        'weighted-mat-borders','poster-tube-clearance','lyric-lrc-subtitles','label-pitch-drift','print-run-paper-mass'];
      const example=drift||tool.id==='podcast-feed-guid-continuity'||normalizedSampleNames.includes(tool.id)?isExample(fields.map(input=>[input.dataset.field,input.value])):
        fields.every(input=>input.value===exampleByField.get(input.dataset.field));
      const alignedVtt=tool.id==='hls-webvtt-align-to-presentation-anchor';
      const vtt=tool.id==='srt-webvtt-export'||alignedVtt;
      const srt=drift || page.dataset.exportFormat==='srt';
      const chapters=page.dataset.exportFormat==='ffmetadata';
      const labels=page.dataset.exportFormat==='audacity-labels';
      const concat=tool.id==='concat-list-builder' && page.dataset.exportFormat==='ffconcat';
      const link=document.createElement('a');
      const blob=new Blob([srt||vtt||chapters||labels||concat?result.value+'\n':result.value],{type:vtt?'text/vtt;charset=utf-8':'text/plain;charset=utf-8'});
      link.href=URL.createObjectURL(blob);
      link.download=drift?(example?'retimed-example.srt':'retimed.srt'):
        alignedVtt?(example?'aligned-hls-review-example.vtt':'aligned-hls-review.vtt'):
        vtt?(example?'captions-example.vtt':'captions.vtt'):
        srt?tool.id+(example?'-example.srt':'-result.srt'):
        chapters?(example?'chapters-example.ffmetadata':'chapters.ffmetadata'):
        concat?(example?'assembly-example.ffconcat':'assembly.ffconcat'):
        labels?(example?'audacity-labels-example.txt':'audacity-labels.txt'):
        tool.id==='sku-case-collision'?(example?'sku-audit-example.txt':'sku-audit-report.txt'):
        tool.id+(example?'-example.txt':'-result.txt');
      document.body.append(link);
      link.click();link.remove();
      const url=link.href;
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      el('tool-status').textContent=page.hasAttribute('data-ga4')?'Download requested. Your file stays on this device.':'Download requested. Nothing was sent.';
    }catch{
      el('tool-status').textContent='Could not start a download. You can still copy the result.';
    }
  });
  load.disabled=false;run.disabled=false;
  const alternateExamples={
    '#mixed-case-example':['supplier-case-order','Fictional mixed case sizes loaded. Select Run to see the report.'],
    '#repeat-lines-example':['pick-wave-totals','Fictional repeated order lines loaded. Select Run to review them.'],
    '#binder-width-example':['perfect-bind-cover-spine','Fictional binder width loaded. Select Run to compare it with the estimate.'],
    '#booklet-stock-example':['print-run-paper-mass','Fictional A4 booklet stock loaded. Select Run to see the net weight.'],
    '#minimum-copies-example':['print-quote-crossover','Fictional five-copy order and eight-copy minimum loaded. Select Run to compare availability.'],
    '#different-keys-example':['pandas-merge-null-key-preview','Fictional CSVs with different headings loaded. Select Run to count missing-key pairs.','merge-right-options'],
    '#qsv-example':['sku-leading-zero-match-review','Fictional qsv SKU columns loaded. Select Run to find two review groups.'],
    '#medusa-example':['catalog-capture-product-link-review','Fictional Medusa discussion files loaded. Select Run to compare the two snapshots.'],
    '#bagisto-example':['csv-saved-mapping-header-review','Fictional Bagisto headings and mapping loaded. Select Run to find the missing heading.'],
    '#kicad-csv-example':['pcb-placement-coordinate-readback','Two fictional KiCad placement CSVs loaded. Select Run to compare them.'],
    '#pdfcpu-bleed-example':['pdf-proof-final-trim-bleed-review','Fictional comparison and 9 pt minimum loaded. Select Run to see the short edge.'],
    '#miller-line-map':['csv-record-physical-line-locator','The quoted-newline CSV and two lookups are loaded. Select Run to compare their line positions.'],
    '#report-tsv-example':['csv-import-header-collision-review','Fictional TSV header loaded. Run with exact matching, then try trimming and ignoring ASCII case.'],
    '#akeneo-resolved-example':['catalog-category-remap','Fictional resolved Akeneo map loaded. Select Run to verify its one-destination coverage.'],
    '#form-null-readback':['json-pointer-exact-value-readback','Fictional form submission loaded. Select Run to find the exact value.'],
    '#report-dot-path':['json-pointer-exact-value-readback','Fictional report object and both pointers loaded. Select Run to compare the original values.'],
    '#square-pasp-example':['mp4-pasp-display-aspect-preview','Synthetic square-pixel case loaded. Select Run to see the display ratio.'],
    '#loqmetra-dispatch-example':['order-shipment-balance','Fictional four-line dispatch loaded. Select Run; receipt evidence is checked separately.'],
    '#ant-renamer-epub-example':['utf8-filename-component-budget-review','Fictional EPUB rename preview loaded. Select Run; only line 2 exceeds 255 bytes.'],
    '#handcheck-cadence-example':['mp4-stts-decode-duration-tieout','Synthetic HandCheck timing totals loaded. Select Run; duration agrees but sample count does not.'],
    '#wger-routine-example':['csv-field-source-span-locator','Fictional routine loaded. Select Run to locate field 4 even though the quoted record ends one line later.'],
    '#label-crop-example':['pdf-rotated-page-userunit-size','Fictional label CropBox loaded. Select Run for the rotated 29 × 46 mm size.'],
    '#airport-alias-example':['csvw-composite-primary-key-duplicates','Fictional airport rows loaded. Select Run to locate the repeated country and local code.'],
    '#speaker-overlap-example':['srt-webvtt-export','Fictional two-speaker SRT loaded. Select Run to compare the three cues.'],
    '#audiobook-position-example':['epub-overlay-duration-total-tieout','Fictional audiobook anchors loaded. Select Run to compare the total and both positions.'],
    '#task-migration-example':['ical-rrule-until-kind-review','Synthetic task rule loaded. Select Run to compare the UTC start with a date-only end.'],
  };
  function selectExample(hash){
    if(hash==='#example'||(hash==='#amount-spelling'&&tool.id==='bank-csv-payment-multiplicity-review'))return {};
    if(hash==='#variable-run-example'&&tool.id==='docx-template-variable-run-split-review')return {};
    const depot=tool.depotKeyExamples;
    if(depot&&Object.hasOwn(depot,hash))
      return {values:depot[hash],message:'Fictional depot edition loaded. Run with the local code, then add section as a second key column.'};
    const alternate=Object.hasOwn(alternateExamples,hash)?alternateExamples[hash]:undefined;
    const key=hash==='#report-dot-path'?'reportPathGuideValue':'alternateGuideValue';
    if(alternate?.[0]===tool.id&&fields.length&&fields.every(input=>Object.hasOwn(input.dataset,key)))
      return {key,message:alternate[1],details:alternate[2]};
    if(hash==='#worked-example'&&fields.length&&fields.every(input=>input.hasAttribute('data-guide-value')))
      return {key:'guideValue',message:tool.id==='asymmetric-bleed-artboard'
        ?'Fictional card example loaded. Select Run to see the result.'
        :'Fictional guide example loaded. Select Run to see the result.'};
  }
  function fillLinkedExample(example,interactive){
    // After initial render, also tell local import/export helpers to clear their state.
    if(interactive)load.click();else loadExample();
    if(example.key){
      fields.forEach(input=>{input.value=input.dataset[example.key];});
      el('tool-status').textContent=example.message;
      const details=example.details&&el(example.details);
      if(details?.tagName==='DETAILS')details.open=true;
    }
    if(example.values){
      fields.forEach(input=>{const key=input.dataset.field;if(Object.hasOwn(example.values,key))input.value=example.values[key];});
      el('tool-status').textContent=example.message;
    }
  }
  function showLinkedExample(hash,interactive){
    const example=selectExample(hash);
    if(!example)return;
    // A fragment is navigation, not consent to replace a draft, import or result.
    if(interactive&&(hasDraft||!el('tool-result').hidden))return;
    fillLinkedExample(example,interactive);
    if(interactive)run.focus();
  }
  quick?.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||hasDraft)return;
    const example=selectExample(quick.hash);
    if(!example)return;
    event.preventDefault();
    fillLinkedExample(example,true);
    // Deliberately untrusted: the shortcut exercises the same report helpers,
    // but cannot emit a real-tool-run event even if a preset is changed later.
    form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
    const panel=el('tool-result');
    if(!panel.hidden){
      panel.tabIndex=-1;panel.focus({preventScroll:true});panel.scrollIntoView({block:'start'});
    }else run.focus();
  });
  function followToolFragment(interactive){
    const fragment=location.hash;
    const target=el(fragment.slice(1));
    if(target?.tagName==='DETAILS')target.open=true;
    showLinkedExample(fragment,interactive);
  }
  followToolFragment(false);
  window.addEventListener('hashchange',()=>followToolFragment(true));
  // A second click on the same fragment never fires hashchange.
  page.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const link=event.target.closest?.('a[href]');
    if(!link||link.hasAttribute('download')||link.target&&link.target.toLowerCase()!=='_self')return;
    if(link.href===location.href&&selectExample(link.hash)){
      event.preventDefault();
      showLinkedExample(link.hash,true);
    }
  });
})();
