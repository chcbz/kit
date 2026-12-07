'use strict';
const SignoffVerify = ((qa) => {
  const headers=['old path','candidate destinations','source csv records','approved target','merchant notes'];
  const labels={
    match:'Matches worksheet', blank:'No target approved', missing:'Approved path missing',
    mismatch:'Different target', conflict:'Multiple revised targets'
  };
  const actions={
    match:'Check the live result separately.',
    blank:'Ask the merchant to confirm the final destination.',
    missing:'Find why the approved old path is absent from the revised map.',
    mismatch:'Check which destination is agreed before changing the revised map.',
    conflict:'Review the competing rows and leave one confirmed target in the revised map.'
  };
  const nextHopActions={
    self:'The approved path redirects to itself in this file. Review the rule before import.',
    loop:'Following exact paths in this file reaches a redirect loop. Review those rules before import.',
    conflict:'Following exact paths in this file reaches competing destinations. Confirm a single target before import.',
    another:'The approved target is itself a redirect source in this file. Check the intended final URL and rule before import.'
  };
  // Follow only unique, literal store-relative edges. Memoize each path once;
  // a long chain should not get slower just because more rows were signed off.
  function pathOutcomes(map){
    const done=new Map();
    for(const start of map.keys()){
      if(done.has(start))continue;
      const pending=new Set();
      let current=start, outcome='end';
      while(map.has(current)){
        if(done.has(current)){outcome=done.get(current);break;}
        if(pending.has(current)){outcome='loop';break;}
        pending.add(current);
        const targets=map.get(current);
        if(targets.size>1){outcome='conflict';break;}
        const [target]=targets;
        if(!target||!qa.comparableSource(target))break;
        current=target;
      }
      for(const path of pending)done.set(path,outcome);
    }
    return done;
  }
  function review(sheet, revised) {
    const [header=[],...body]=qa.records(sheet);
    const names=header.map(c=>c.trim().toLowerCase());
    if(names.length!==headers.length || !headers.every(name=>names.includes(name)))
      throw Error('Choose the completed Redirect Desk sign-off worksheet as the first file. Keep its five column headings.');
    const positions=new Map(names.map((name,i)=>[name,i])), map=qa.collectTargets(revised,'Revised map');
    const rows=[], seen=new Set();
    body.forEach((cells,i)=>{
      if(cells.length===1 && !cells[0].trim())return;
      const row=i+2, source=cells[positions.get('old path')], approved=cells[positions.get('approved target')];
      if(cells.length!==header.length || !source || !qa.comparableSource(source))
        throw Error('Sign-off worksheet record '+row+' needs a literal old path and all five cells.');
      if(seen.has(source))throw Error('Sign-off worksheet has more than one decision for the same old path (record '+row+').');
      seen.add(source);
      if(approved.trim() && /[\x00-\x1f\x7f]/u.test(approved))
        throw Error('Sign-off worksheet record '+row+' has control characters in the approved target.');
      const targets=[...(map.get(source)||[])];
      const kind=!approved.trim()?'blank':!targets.length?'missing':targets.length>1?'conflict':targets[0]!==approved?'mismatch':'match';
      rows.push({kind,source,approved:approved.trim()?approved:'',targets,record:row});
    });
    if(!rows.length)throw Error('The sign-off worksheet has no decision rows.');
    const outsideRows=[...map].filter(([path])=>!seen.has(path))
      .map(([source,targets])=>({source,targets:[...targets]}));
    const followups=new Map(), outcomes=pathOutcomes(map);
    for(const row of rows){
      if(row.kind==='match'&&qa.comparableSource(row.approved)&&map.has(row.approved))
        followups.set(row.source,row.source===row.approved?'self':outcomes.get(row.source)==='end'?'another':outcomes.get(row.source));
    }
    return {rows,outside:outsideRows.length,outsideRows,followups};
  }
  function exceptions(rows){return rows.filter(row=>row.kind!=='match');}
  const reviewHeaders=['Result','Old path','Approved target','Revised targets','Worksheet record','Next action'];
  function csv(rows,followups){
    return qa.asCsv([reviewHeaders,
      ...rows.map(row=>[labels[row.kind],row.source,row.approved,row.targets.join('\n'),row.record,
        nextHopActions[followups?.get(row.source)]??actions[row.kind]])]);
  }
  function openChecksCsv(rows,followups){
    return csv(rows.filter(row=>row.kind!=='match'||followups.has(row.source)),followups);
  }
  function outsideCsv(rows){
    return qa.asCsv([reviewHeaders,...rows.map(row=>['Outside worksheet',row.source,'',row.targets.join('\n'),'','Confirm whether this revised path belongs in the migration. It was not checked against a worksheet decision.'])]);
  }
  function canPrepareLiveCheck(row){
    if(row.kind!=='match')return false;
    const target=row.approved;
    if(/[\s\\\x00-\x1f\x7f-\x9f]/u.test(target)||/%(?![\da-f]{2})/iu.test(target))return false;
    if(target.startsWith('/')&&!target.startsWith('//'))return true;
    if(!/^https?:\/\/[^/]/i.test(target))return false;
    try{
      const url=new URL(target);
      return !url.username&&!url.password;
    }catch{return false;}
  }
  function storeOrigin(raw,label){
    const value=raw.trim();
    if(!value)return '';
    function invalid(){throw Error(label+': enter just an HTTP(S) origin, without a path, query, fragment or sign-in details.');}
    if(!/^https?:\/\/[^/\\\s?#@%]+\/?$/iu.test(value))invalid();
    let parsed;
    try{parsed=new URL(value);}catch{invalid();}
    if(!parsed.hostname||parsed.username||parsed.password)invalid();
    return parsed.origin;
  }
  function addOrigin(origin,path){
    if(!origin||/%(?![\da-f]{2})/iu.test(path))return '';
    const full=origin+path;
    try{return new URL(full).href===full?full:'';}catch{return '';}
  }
  function launchRows(rows,followups,scope='all'){
    if(!['all','warning','no-warning'].includes(scope))throw Error('Choose a launch checklist scope.');
    return rows.filter(row=>canPrepareLiveCheck(row)&&(scope==='all'||Boolean(followups?.has(row.source))===(scope==='warning')));
  }
  function launchWorksheet(rows,origins){
    const old=storeOrigin(origins?.old??'','Old store origin'), next=storeOrigin(origins?.next??'','New store origin');
    const prefill=Boolean(old||next);
    return qa.asCsv([
      ['old_path_from_file','approved_target_from_file','source_url','approved_destination_url',
        'observed_first_status_or_behavior','observed_final_url','result','checked_at_utc','next_action'],
      ...launchRows(rows,origins?.followups,origins?.scope).map(row=>[row.source,row.approved,
        addOrigin(old,row.source),!prefill?'':row.approved.startsWith('/')?addOrigin(next,row.approved):row.approved,
        '','','','',nextHopActions[origins?.followups?.get(row.source)]??''])
    ]);
  }
  const sampleSheet=qa.asCsv([
    headers,
    ['/old-rug','/products/rug\n/collections/rugs','2, 3','/products/rug',''],
    ['/old-lamp','/sale\n/lighting','4, 5','',''],
    ['/old-mug','/cups\n/kitchen','6, 7','/cups',''],
    ['/old-vase','/sale\n/vases','8, 9','/vases',''],
    ['/old-chair','/chairs\n/seating','10, 11','/chairs','']
  ]);
  const sampleRevised='Redirect from,Redirect to\n/old-rug,/products/rug\n/old-lamp,/lighting\n/old-vase,/sale\n/old-chair,/chairs\n/old-chair,/seating\n/not-in-sheet,/collections/all';
  const rugSheet=qa.asCsv([headers,
    ['/old-rug','/products/rug\n/collections/rugs','2, 3','/products/rug','Fictional approval: the original product is still sold.']
  ]);
  const rugRevised='Redirect from,Redirect to\n/old-rug,/products/rug';
  const rugOriginal=rugRevised+'\n/old-rug,/collections/rugs';
  const rugSecondHop=rugRevised+'\n/products/rug,/collections/rugs';
  const rugLoop=rugSecondHop+'\n/collections/rugs,/products/rug';
  const launchSampleSheet=qa.asCsv([headers,
    ['/old-rug','/products/rug','2','/products/rug',''],
    ['/old-light','/products/light','3','/products/light',''],
    ['/old-cup','/collections/cups','4','/collections/cups','']
  ]);
  const launchSampleRevision=rugLoop+'\n/old-light,/products/light';
  return {review,exceptions,csv,openChecksCsv,outsideCsv,canPrepareLiveCheck,launchRows,launchWorksheet,labels,actions,nextHopActions,sampleSheet,sampleRevised,rugSheet,rugRevised,rugOriginal,rugSecondHop,rugLoop,launchSampleSheet,launchSampleRevision};
})(typeof module!=='undefined' ? require('./preflight.js') : RedirectQA);
if(typeof module!=='undefined')module.exports=SignoffVerify;

if(typeof document!=='undefined')(() => {
  const el=id=>document.getElementById(id), pageSize=60;
  const rugScenarios={
    'rug-original':'No match: the original source still has two destinations.',
    'rug-revised':'One match: the revised source points only to the approved destination.',
    'rug-second-hop':'One match in the file, but the approved destination is itself a redirect source.',
    'rug-loop':'One match in the file, but the following redirects lead back to an earlier path.'
  };
  const rugButtons=[...el('rug-scenarios').querySelectorAll('[data-rug]')];
  let generation=0, rows=[], issues=[],outsideRows=[],followups=new Map(),offset=0,isExample=false;
  const launchScope=el('launch-scope'),launchCount=el('launch-row-count'),launchDownload=el('download-launch');
  function showLaunchScope(){
    const selected=SignoffVerify.launchRows(rows,followups,launchScope.value).length;
    const eligible=SignoffVerify.launchRows(rows,followups).length;
    launchCount.textContent=selected+' of '+eligible+' eligible worksheet rows will be downloaded. This is not a live verification.';
    launchDownload.disabled=!selected;
  }
  function clear(){
    rows=[];issues=[];outsideRows=[];offset=0;isExample=false;el('results').hidden=true;el('download-issues').hidden=true;el('download-outside').hidden=true;el('launch-export').hidden=true;el('rows').replaceChildren();
    el('filter').value='issues';el('status').textContent='';el('error').textContent='';
    launchScope.value='all';launchCount.textContent='';launchDownload.disabled=true;
    followups=new Map();
    el('launch-old-origin').value='';el('launch-new-origin').value='';el('launch-origin-error').textContent='';
    el('launch-next-hop').hidden=true;el('launch-next-hop').textContent='';
    el('download-open-checks').hidden=true;
    el('rug-scenarios').hidden=true;el('rug-outcome').textContent='';
    return ++generation;
  }
  async function read(file,label){
    if(file.size>2*1024*1024)throw Error(label+': use a CSV of 2 MiB or less.');
    const bytes=await file.arrayBuffer();
    try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
    catch{throw Error(label+': re-export as UTF-8 CSV.');}
  }
  function renderPage(){
    const filter=el('filter').value;
    const selected=filter==='all'?rows:filter==='paths'?rows.filter(row=>followups.has(row.source)):issues;
    const end=Math.min(offset+pageSize,selected.length);
    el('page-status').textContent=selected.length?'Showing '+(offset+1)+'–'+end+' of '+selected.length+' rows.':filter==='paths'?'No matched rows with another rule to check.':'No exceptions to show. Use All worksheet rows to see matches.';
    el('pages').hidden=selected.length<=pageSize;el('previous').disabled=offset===0;el('next').disabled=end===selected.length;
    el('rows').start=offset+1;
    el('rows').replaceChildren(...selected.slice(offset,end).map(row=>{
      const li=document.createElement('li'), title=document.createElement('strong');
      title.textContent=SignoffVerify.labels[row.kind]+': '+row.source;
      const preview=row.targets.slice(0,6).join(' | ')+(row.targets.length>6?' (more in the CSV)':'');
      li.append(title,document.createElement('br'),document.createTextNode('Approved: '+(row.approved||'Not chosen')),
        document.createElement('br'),document.createTextNode('Revised map: '+(preview||'No row')),
        document.createElement('br'),document.createTextNode('Worksheet record '+row.record+' · '+SignoffVerify.actions[row.kind]));
      if(followups.has(row.source))li.append(document.createElement('br'),document.createTextNode(SignoffVerify.nextHopActions[followups.get(row.source)]));
      return li;
    }));
  }
  function show(sheet,revised,exampleLabel=''){
    const result=SignoffVerify.review(sheet,revised);
    rows=result.rows;
    issues=SignoffVerify.exceptions(rows);
    outsideRows=result.outsideRows;
    followups=result.followups;
    if(followups.size){
      el('launch-next-hop').textContent=followups.size+' matching '+(followups.size===1?'decision needs':'decisions need')+' a second check: the approved path is also a redirect source in the revised file. Choose Matched rows with another rule to check, or download the launch checklist. This is not a live result.';
      el('launch-next-hop').hidden=false;
    }
    isExample=Boolean(exampleLabel);
    el('status').textContent=(isExample?exampleLabel+' · ':'')+(rows.length-issues.length)+' of '+rows.length+' worksheet rows match. '+issues.length+' need review.';
    el('outside').textContent=result.outside+' other revised paths are outside this worksheet and were not checked against merchant decisions.';
    const eligible=rows.filter(SignoffVerify.canPrepareLiveCheck).length;
    const excludedMatches=rows.length-issues.length-eligible;
    el('download-issues').hidden=!issues.length;
    el('download-open-checks').hidden=!followups.size;
    el('download-outside').hidden=!outsideRows.length;
    el('launch-export').hidden=!eligible;
    if(eligible)showLaunchScope();
    const notice=el('launch-excluded');
    if(notice){
      notice.hidden=!excludedMatches;
      notice.textContent=excludedMatches?excludedMatches+(excludedMatches===1?' text match was':' text matches were')+
        ' left out of the live checklist because the destination is not a plain store-relative path or a usable HTTP(S) URL. Review the destination in the full comparison.':'';
    }
    renderPage();el('results').hidden=false;
  }
  for(const id of ['sheet','revised'])el(id).addEventListener('change',clear);
  el('audit').addEventListener('submit',async event=>{
    event.preventDefault();
    const version=clear(), sheet=el('sheet').files[0], revised=el('revised').files[0];
    if(!sheet||!revised)return;
    el('status').textContent='Reading both files locally…';
    try{
      const inputs=await Promise.all([read(sheet,'Sign-off worksheet'),read(revised,'Revised map')]);
      if(version===generation)show(...inputs);
    }catch(error){if(version===generation){el('status').textContent='';el('error').textContent=error.message;}}
  });
  function example(kind){
    clear();el('sheet').value='';el('revised').value='';
    if(kind==='launch-scope'){
      el('filter').value='all';
      show(SignoffVerify.launchSampleSheet,SignoffVerify.launchSampleRevision,'Fictional launch handoff · one loop, one other match and one approved path missing from the revision');
      launchScope.value='warning';showLaunchScope();
    }else if(Object.hasOwn(rugScenarios,kind)){
      const loop=kind==='rug-loop', second=kind==='rug-second-hop', revised=kind==='rug-revised';
      el('filter').value=loop||second?'paths':'all';
      show(SignoffVerify.rugSheet,loop?SignoffVerify.rugLoop:second?SignoffVerify.rugSecondHop:revised?SignoffVerify.rugRevised:SignoffVerify.rugOriginal,
        loop?'Fictional rug · approved path leads to a loop':second?'Fictional rug · approved target redirects again':revised?'Fictional rug · revised map':'Fictional rug · original two-target map');
      for(const button of rugButtons)button.setAttribute('aria-pressed',String(button.dataset.rug===kind));
      el('rug-scenarios').hidden=false;el('rug-outcome').textContent=rugScenarios[kind];
    }else{
      show(SignoffVerify.sampleSheet,SignoffVerify.sampleRevised,'Fictional example');
    }
  }
  for(const button of rugButtons)button.addEventListener('click',()=>{
    if(el('sheet').files.length||el('revised').files.length)return;
    example(button.dataset.rug);
    history.replaceState(null,'','?example='+button.dataset.rug+location.hash);
    button.focus({preventScroll:true});
  });
  el('example').addEventListener('click',event=>{
    if(el('sheet').files.length||el('revised').files.length||
      event.button!==0||event.ctrlKey||event.shiftKey||event.metaKey||event.altKey)return;
    event.preventDefault();example('merchant');el('results-title').focus();
  });
  el('filter').addEventListener('change',()=>{offset=0;renderPage()});
  el('previous').addEventListener('click',()=>{if(!el('previous').disabled){offset-=pageSize;renderPage();}});
  el('next').addEventListener('click',()=>{if(!el('next').disabled){offset+=pageSize;renderPage();}});
  function download(csv,name){
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  el('download').addEventListener('click',()=>{if(rows.length)download(SignoffVerify.csv(rows,followups),(isExample?'example-':'')+'redirect-signoff-comparison-review.csv');});
  el('download-issues').addEventListener('click',()=>{if(issues.length)download(SignoffVerify.csv(issues),(isExample?'example-':'')+'redirect-signoff-exceptions.csv');});
  el('download-open-checks').addEventListener('click',()=>{
    if(followups.size)download(SignoffVerify.openChecksCsv(rows,followups),(isExample?'example-':'')+'redirect-signoff-open-checks.csv');
  });
  el('download-outside').addEventListener('click',()=>{
    if(outsideRows.length)download(SignoffVerify.outsideCsv(outsideRows),(isExample?'example-':'')+'redirect-paths-outside-worksheet.csv');
  });
  launchScope.addEventListener('change',showLaunchScope);
  launchDownload.addEventListener('click',()=>{
    const scope=launchScope.value;
    if(!SignoffVerify.launchRows(rows,followups,scope).length)return;
    const elError=el('launch-origin-error');
    elError.textContent='';
    try{
      const options={old:el('launch-old-origin').value,next:el('launch-new-origin').value,followups,scope};
      download(SignoffVerify.launchWorksheet(rows,options),(isExample?'example-':'')+'redirect-launch-checklist'+(scope==='all'?'':'-'+scope)+'.csv');
    }catch(error){elError.textContent=error.message;}
  });
  for(const id of ['launch-old-origin','launch-new-origin'])el(id).addEventListener('input',()=>{el('launch-origin-error').textContent='';});
  const preset={'?example=merchant':'merchant','?example=rug-revised':'rug-revised','?example=rug-original':'rug-original','?example=rug-second-hop':'rug-second-hop','?example=rug-loop':'rug-loop',
    '?example=launch-scope':'launch-scope','?example=launch-scope&via=kit-field-notes':'launch-scope','?example=launch-scope&via=kit-invitations':'launch-scope'}[location.search];
  if(preset){
    example(preset);
    if(preset==='launch-scope'&&location.hash==='#launch-export')requestAnimationFrame(()=>el('launch-export').scrollIntoView());
  }
})();
