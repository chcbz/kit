'use strict';
(() => {
  const el=id=>document.getElementById(id), max=2*1024*1024, shown=80;
  let generation=0, report=[],offset=0, active=null, revisionInput=null, revisionFindings=[];
  const scopeLink=el('revision-review-link');
  const setScopeCounts=window.KitReviewCounts(el('revision-review-counts'),{inquiryLink:scopeLink});
  const filesSelected=()=>['baseline','revision'].some(id=>el(id).files.length);
  const singleCandidate=r=>r.before.length>1&&r.after.length===1;
  const newConflict=r=>r.after.length<2||r.before.length>1?null:(r.before.length===1?'existing':'fresh');
  const predicates={removed:r=>r.kind==='Removed',changed:r=>r.kind==='Target changed',multiple:r=>r.after.length>1,
    'new-conflicts':r=>Boolean(newConflict(r)),narrowed:singleCandidate};
  const selectedRows=type=>Object.hasOwn(predicates,type)?report.filter(predicates[type]):report;
  function renderCoverage(coverage){
    el('approved-coverage').hidden=!coverage;
    el('approved-coverage-counts').textContent='';
    el('approved-coverage-save').hidden=!coverage?.details.length;
    if(!coverage)return;
    const {counts,required,pathsOnly}=coverage;
    el('approved-coverage-title').textContent=pathsOnly?'Old path coverage only':'Coverage against the independently approved list';
    if(pathsOnly){
      el('approved-coverage-counts').textContent=counts.matched+' of '+required+' distinct old paths have one revised destination. '+
        'Absent from both maps: '+counts.absent_both+'; dropped in revision: '+counts.dropped+
        '; several revised destinations: '+counts.conflict+'. Destination correctness was not checked.';
      return;
    }
    el('approved-coverage-counts').textContent=counts.matched+' of '+required+' required paths match the approved destination. '+
      'Absent from both maps: '+counts.absent_both+'; dropped in revision: '+counts.dropped+
      '; different destination: '+counts.different+'; several revised destinations: '+counts.conflict+'.';
  }
  function clearRevisionCheck(){
    revisionFindings=[];
    el('revision-preflight-status').textContent='';
    el('revision-preflight-save').hidden=true;
    el('revision-review-offer').hidden=true;
    el('revision-review-scope').textContent='';
    scopeLink.href='/inquire/?tool=redirect-desk';
    setScopeCounts();
  }
  function clear() {
    const version=++generation;
    revisionInput=null;
    clearRevisionCheck();
    renderCoverage(null);
    el('revision-preflight').hidden=true;
    el('revision-preflight-jump').hidden=true;
    el('revision-only-fallback').hidden=true;
    report=[];offset=0;active=null;el('review-filter').value='all';for(const id of ['narrowed','introduced']){el(id).hidden=true;el(id).textContent='';}el('results').hidden=true;el('rows').replaceChildren();
    el('error').textContent='';el('status').textContent='';
    el('save-filtered').hidden=true;
    return version;
  }
  async function read(file,label) {
    if(file.size>max)throw Error(label+': choose a CSV of 2 MiB or less.');
    const bytes=await file.arrayBuffer();
    try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
    catch{throw Error(label+': save the original file as UTF-8 CSV and try again.');}
  }
  const normalize=text=>text.replace(/\r\n?/g,'\n').trim();
  const {conflictSamples}=RedirectQA;
  // Exact contents of the two downloadable rug maps in the merchant handoff.
  const rugRevised='Redirect from,Redirect to\n/old-rug,/products/rug';
  const rugOriginal=rugRevised+'\n/old-rug,/collections/rugs';
  const firstImport='Redirect from,Redirect to\n/older-guide,/help/setup\n/old-faq,/help/faq';
  const appendImport=firstImport+'\n/older-guide,/help/setup';
  const examples=[[RedirectQA.sample,RedirectQA.reviewedSample],conflictSamples,[rugOriginal,rugRevised],[firstImport,appendImport]]
    .map(pair=>pair.map(normalize));
  function isExamplePair(before,after){
    const a=normalize(before), b=normalize(after);
    return examples.some(([original,revised])=>(a===original&&b===revised)||(a===revised&&b===original));
  }
  function isFictionalRevision(after){
    return RedirectQA.isExample(after)||examples.some(pair=>pair.includes(normalize(after)));
  }
  function render(before,after,example=false,initialFilter='all',reversed=false,coverage=null) {
    const {baseline,revision,rows,repeats}=RedirectQA.compare(...(reversed?[after,before]:[before,after]),true,true);
    active={before,after,example,reversed,coverage,repeats};offset=0;
    const repeatPanel=el('repeat-counts');
    repeatPanel.hidden=!repeats.length;
    const first=repeats[0];
    const more=repeats.filter(r=>r.revised.length>r.original.length).length;
    el('repeat-summary').textContent=first?
      'Shared pairs with more copies: '+more+'; fewer copies: '+(repeats.length-more)+'. '+
      'First change: baseline '+first.original.length+' → revision '+first.revised.length+
      '. See the record numbers before removing any row.':'';
    revisionInput=after;
    clearRevisionCheck();
    el('revision-preflight').hidden=reversed;
    el('revision-preflight-jump').hidden=reversed;
    renderCoverage(reversed?null:coverage);
    report=rows;
    el('status').textContent=(example?'Fictional example · ':'')+baseline+' baseline paths → '+revision+' revised paths.';
    el('summary').textContent=rows.length ? rows.length+' path'+(rows.length===1?'':'s')+' to review.' : 'No path or target differences in these file checks.';
    el('retained-files').hidden=!(example&&filesSelected());
    const count=rows.filter(singleCandidate).length, note=el('narrowed');
    note.hidden=!count;
    note.textContent=count?'Multiple baseline targets → one revised candidate: '+count+' path'+(count===1?'':'s')+'. This is a file change, not merchant approval.':'';
    const counts={existing:0,fresh:0};
    for(const row of rows){const type=newConflict(row);if(type)counts[type]++;}
    const introduced=el('introduced');
    introduced.hidden=counts.existing+counts.fresh===0;
    introduced.textContent=introduced.hidden?'':'New conflicts in this revision: previously single-target paths: '+counts.existing+'; newly added paths with multiple targets: '+counts.fresh+'. Existing conflicts are excluded.';
    el('review-filter').value=initialFilter;
    el('reverse-comparison').textContent=reversed?'Restore original comparison direction':'Reverse comparison direction';
    el('comparison-direction').textContent=reversed?'Reversed: the revised file is treated as the baseline for these results and downloads. The selected files above did not change.':'Original direction: baseline file → revised file.';
    renderPage();
    el('save').hidden=!rows.length;
    el('results').hidden=false;
  }
  el('reverse-comparison').addEventListener('click',()=>{
    if(!active)return;
    const {before,after,example,reversed,coverage}=active;
    render(before,after,example,el('review-filter').value,!reversed,coverage);
  });
  function renderPage(){
    const filter=el('review-filter').value;
    const selected=selectedRows(filter);
    const total=selected.length,end=Math.min(offset+shown,total);
    el('save-filtered').hidden=!Object.hasOwn(predicates,filter)||!total;
    el('save-source-records').hidden=!total;
    el('filter-status').textContent=total?'Showing '+(offset+1)+'–'+end+' of '+total+' matching paths ('+report.length+' total).':(report.length?'No paths match this filter ('+report.length+' total).':'No paths to display.');
    el('review-pages').hidden=total<=shown;
    el('prev-page').disabled=offset===0;el('next-page').disabled=end>=total;
    el('rows').replaceChildren();el('rows').start=offset+1;
    const targets=list=>list.length ? list.slice(0,6).join(' | ')+(list.length>6?' (more in the report)':'') : 'None';
    for(const row of selected.slice(offset,end)) {
      const li=document.createElement('li'), title=document.createElement('strong');
      title.textContent=row.kind+': '+row.source;
      li.append(title,document.createElement('br'),document.createTextNode('Baseline: '+targets(row.before)),
        document.createElement('br'),document.createTextNode('Revision: '+targets(row.after)));
      if(singleCandidate(row)){
        const detail=row.before.includes(row.after[0])?'One of the baseline candidates remains.':'The sole revised candidate was not in the baseline list.';
        li.append(document.createElement('br'),document.createTextNode(detail));
      }
      const conflict=newConflict(row);
      if(conflict)li.append(document.createElement('br'),document.createTextNode(conflict==='existing'?'New conflict: this path previously had one target.':'New conflict: this added path has multiple targets.'));
      el('rows').append(li);
    }
  }
  el('review-filter').addEventListener('change',()=>{offset=0;renderPage()});
  el('prev-page').addEventListener('click',()=>{if(!el('prev-page').disabled){offset-=shown;renderPage()}});
  el('next-page').addEventListener('click',()=>{if(!el('next-page').disabled){offset+=shown;renderPage()}});
  for(const id of ['baseline','revision','approved-inventory'])el(id).addEventListener('change',clear);
  el('compare').addEventListener('submit',async e=>{
    e.preventDefault();
    const version=clear(),a=el('baseline').files[0],b=el('revision').files[0];
    if(!a || !b)return;
    const third=el('approved-inventory').files?.[0];
    el('status').textContent='Reading the selected files locally…';
    try{
      const reads=await Promise.allSettled([read(a,'Baseline'),read(b,'Revised map'),third?read(third,'Inventory'):null]);
      if(version===generation){
        if(reads[1].status==='fulfilled')revisionInput=reads[1].value;
        const unread=reads.find(result=>result.status==='rejected');
        if(unread)throw unread.reason;
        const inputs=reads.map(result=>result.value);
        const fictional=isExamplePair(...inputs);
        const coverage=third?RedirectQA.requiredCoverage(inputs[2],inputs[0],inputs[1]):null;
        render(inputs[0],inputs[1],fictional,'all',false,coverage);
        const page=el('redirect-compare-page');
        if(e.isTrusted&&!fictional&&page){
          page.dispatchEvent(new Event('kit:real-tool-run'));
        }
      }
    }catch(error){
      if(version!==generation)return;
      el('status').textContent='';el('error').textContent=error.message;
      if(revisionInput!==null){
        el('revision-preflight').hidden=false;
        el('revision-only-fallback').hidden=false;
      }
    }
  });
  function showExample(conflicts, interactive=false){
    clear();
    render(...(conflicts?conflictSamples:[RedirectQA.sample,RedirectQA.reviewedSample]),true,conflicts?'new-conflicts':'all');
    if(interactive)el('result-title').focus({preventScroll:true});
    if(interactive||location.hash==='#results')el('results').scrollIntoView();
    else if(location.hash==='#revision-preflight')el('revision-preflight').scrollIntoView();
  }
  el('demo').addEventListener('click',()=>showExample(false,true));
  el('demo-conflicts').addEventListener('click',()=>showExample(true,true));
  function download(rows,name,makeCsv=RedirectQA.compareReport){
    if(!rows.length)return;
    const url=URL.createObjectURL(new Blob([makeCsv(rows)],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=active?.reversed?name.replace(/\.csv$/,'-reversed.csv'):name;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  el('save-repeats').addEventListener('click',()=>{
    if(!active)return;
    download(active.repeats,'redirect-pair-counts.csv',pairs=>RedirectQA.asCsv([
      ['baseline copies','revised copies','baseline CSV records','revised CSV records'],
      ...pairs.map(({original,revised})=>[original.length,revised.length,original.join(' '),revised.join(' ')])
    ]));
  });
  el('save').addEventListener('click',()=>download(report,'redirect-map-revision-review.csv'));
  el('approved-coverage-save').addEventListener('click',()=>{
    if(!active?.coverage||active.reversed)return;
    const {details,pathsOnly}=active.coverage;
    download(details,pathsOnly?'old-path-coverage.csv':'approved-redirect-coverage.csv',rows=>RedirectQA.coverageReport(rows,pathsOnly));
  });
  el('revision-preflight-run').addEventListener('click',()=>{
    if(revisionInput===null||active?.reversed||el('revision-preflight').hidden)return;
    clearRevisionCheck();
    const fictional=active?.example||isFictionalRevision(revisionInput),notice=el('revision-preflight-status');
    let checked;
    try{checked=RedirectQA.check(revisionInput);}
    catch(error){notice.textContent='Could not check the revised file: '+error.message;return;}
    const {count,issues}=checked,{affected,incomplete,pilotFits,reasons}=RedirectQA.reviewScope(count,issues);
    const records=n=>n===1?' record':' records';
    notice.textContent=(fictional?'Fictional revised map: ':'Revised map: ')+
      count+records(count)+'; '+affected+' flagged'+records(affected)+'. '+
      (!count?'There are no rows to import. ':!affected?'No flags from these file checks. ':'')+
      'Live URLs were not tested. This is not a launch sign-off.';
    revisionFindings=issues;
    el('revision-preflight-save').hidden=!issues.length;
    if(fictional||affected===0)return;
    el('revision-review-offer').hidden=false;
    el('revision-review-scope').textContent=pilotFits
      ?'This revised map fits the US$19 pilot CSV completeness and count limits.'
      :'Outside the US$19 pilot: '+reasons.join('; ')+'.';
    scopeLink.textContent=pilotFits?'Ask about a $19 review of this revised file':'Ask for a custom quote for this revised file';
    scopeLink.href='/inquire/?tool=redirect-desk'+(pilotFits?'':'&purpose=custom-quote');
    setScopeCounts(count,affected,!pilotFits,incomplete>0);
  });
  el('revision-preflight-save').addEventListener('click',()=>{
    if(revisionInput!==null&&!active?.reversed&&!el('revision-preflight').hidden)
      download(revisionFindings,'revised-redirect-findings.csv',RedirectQA.report);
  });
  el('save-source-records').addEventListener('click',()=>{
    download(selectedRows(el('review-filter').value),'redirect-comparison-source-records.csv',RedirectQA.compareSourceReport);
  });
  el('save-filtered').addEventListener('click',()=>{
    const type=el('review-filter').value;
    if(Object.hasOwn(predicates,type))download(selectedRows(type),'redirect-review-'+type+'.csv');
  });
  if(location.search==='?example=reviewed')showExample(false);
  if(location.search==='?example=new-conflicts')showExample(true);
  if(location.search==='?example=repeat-import'){
    render(firstImport,appendImport,true);
    if(location.hash==='#results')el('results').scrollIntoView();
  }
})();
