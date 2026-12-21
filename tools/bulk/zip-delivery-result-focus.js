'use strict';
(() => {
  const main = document.querySelector('main[data-kit-id="zip-delivery-case-collision-review"]');
  if (!main) return;
  const form = main.querySelector('#tool-form');
  const run = main.querySelector('#tool-run');
  const report = main.querySelector('#tool-result');
  const output = main.querySelector('#tool-output');
  const folder=main.querySelector('#zip-local-folder');
  if(folder && 'webkitdirectory' in folder){
    const target=main.querySelector('#f-target');
    const notice=main.querySelector('#zip-folder-status');
    folder.closest('[hidden]').hidden=false;
    folder.disabled=false;
    // Use only relative paths. Never read file bodies or retain File references.
    folder.addEventListener('change',()=>{
      const files=folder.files;
      if(!files.length)return;
      try{
        if(run.disabled)throw Error('Wait for the ZIP to finish loading.');
        if(files.length>2000)throw Error('Choose a folder with at most 2,000 files.');
        let root, length=0;
        const paths=[];
        for(const file of files){
          const raw=file.webkitRelativePath;
          if(!raw||/[\x00-\x1f\x7f]/.test(raw))throw Error('Cannot represent these paths one per line.');
          const [first,...parts]=raw.split('/');
          if(!first||!parts.length||parts.some(x=>!x||x==='.'||x==='..')||(root && root!==first))
            throw Error('Select a single folder with relative file paths.');
          root=first;
          const path=parts.join('/');
          length+=path.length+(paths.length?1:0);
          if(length>140000)throw Error('Destination paths exceed 140,000 characters.');
          paths.push(path);
        }
        target.value=paths.sort().join('\n');
        target.dispatchEvent(new Event('input',{bubbles:true}));
        notice.textContent='Loaded '+paths.length+' destination file path(s), sorted by name. Review the list and select Run.';
      }catch(error){
        notice.textContent=error.message+' Folder not loaded. Previous destination kept.';
      }finally{folder.value='';}
    });
    form.addEventListener('input',()=>{notice.textContent='';});
    form.addEventListener('change',event=>{if(event.target!==folder)notice.textContent='';});
    main.querySelector('#tool-example').addEventListener('click',()=>{notice.textContent='';});
  }
  report.setAttribute('aria-label','ZIP filename findings');
  // Reveal only the coordinates the reader explicitly opens. No names
  // enter report text, option labels, URLs, storage, or analytics events.
  const panel = document.createElement('details');
  panel.id = 'zip-local-pair';
  const summary = document.createElement('summary');
  summary.textContent = 'Inspect a finding locally (shows filenames)';
  const select = document.createElement('select');
  select.setAttribute('aria-label','Reported finding');
  select.style.maxWidth = '100%';
  const view = document.createElement('div');
  view.setAttribute('aria-live','polite');
  panel.append(summary,select,view);
  output.after(panel);
  const fields = {archive:'entries',destination:'target',expected:'expectedPaths'};
  main.querySelector('a[href="#zip-collision-delivery-names"]')?.addEventListener("click",event=>{
    event.preventDefault();
    main.querySelector("#zip-collision-delivery-names").open=true;
    main.querySelector("#f-entries").focus();
  });
  const tool=globalThis.KitPack.find(t=>t.id===main.dataset.kitId);
  const nav=document.createElement('div');
  const number=document.createElement('input');
  number.id='zip-finding-number';
  number.type='number';
  number.min='1';
  number.inputMode='numeric';
  number.style.maxWidth='8em';
  const label=document.createElement('label');
  label.htmlFor=number.id;
  const go=document.createElement('button');
  go.type='button';
  go.textContent='Show finding';
  const hint=document.createElement('p');
  hint.textContent='Use the original CSV order. Finding 1 is the first data row, not the header.';
  nav.append(label,number,go,hint);
  panel.insertBefore(nav,select);
  let findings=[],start=0;
  const pageSize=80;
  select.id='zip-finding-row';
  const filter=document.createElement('select');
  filter.id='zip-finding-type';
  const typeLabel=document.createElement('label');
  typeLabel.htmlFor=filter.id;
  typeLabel.textContent='Finding type';
  const stepper=document.createElement('div');
  const prev=document.createElement('button'),next=document.createElement('button');
  prev.type=next.type='button';
  prev.textContent='Previous match';
  next.textContent='Next match';
  const status=document.createElement('p');
  status.setAttribute('aria-live','polite');
  stepper.append(prev,next,status);
  panel.insertBefore(typeLabel,select);
  panel.insertBefore(filter,select);
  panel.insertBefore(stepper,select);
  let groups=[],matches=[],position=0;
  function useGroup(group,index=0){
    filter.selectedIndex=group;
    matches=groups[group];
    start=-1;
    show(index);
  }
  filter.addEventListener('change',()=>useGroup(filter.selectedIndex));
  prev.addEventListener('click',()=>show(position-1));
  next.addEventListener('click',()=>show(position+1));
  function refresh() {
    panel.open=false;
    view.replaceChildren();
    select.replaceChildren();
    findings=[];groups=[];matches=[];position=0;filter.replaceChildren();status.textContent="";
    start=0;
    panel.hidden=report.hidden||!/^Findings: [1-9]/m.test(output.value);
  }
  function show(index) {
    if(index<0||index>=matches.length)return;
    position=index;
    const offset=Math.floor(index/pageSize)*pageSize;
    if(offset!==start||!select.options.length){
      start=offset;
      select.replaceChildren();
      matches.slice(start,start+pageSize).forEach(i=>{
        const {pair,part}=findings[i];
        const text=pair.map(([side,n])=>side+' '+n).join(' vs ')+(part?' · part '+part:'');
        select.add(new Option('#'+(i+1)+' · '+text));
      });
    }
    select.selectedIndex=index-start;
    number.value=String(matches[index]+1);
    status.textContent='Match '+(index+1)+' of '+matches.length+' · Original finding '+number.value;
    prev.disabled=index===0;
    next.disabled=index===matches.length-1;
    inspect();
  }
  function jump(){
    if(!number.reportValidity())return;
    const n=number.valueAsNumber;
    if(Number.isInteger(n)&&n>=1&&n<=findings.length){
      const index=matches.indexOf(n-1);
      if(index<0)useGroup(0,n-1);
      else show(index);
    }
  }
  go.addEventListener('click',jump);
  number.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();jump();}
  });
  panel.addEventListener('toggle',()=>{
    if(!panel.open||report.hidden){view.replaceChildren();return;}
    if(!findings.length){
      const input=Object.fromEntries(Object.values(fields).map(key=>[key,main.querySelector('#f-'+key).value]));
      findings=tool.inspectionRows(input);
      nav.hidden=findings.length<=pageSize;
      number.max=String(findings.length);
      label.textContent='Finding number (1–'+findings.length+')';
      const byReason=new Map();
      findings.forEach(({reason},i)=>{
        if(!byReason.has(reason))byReason.set(reason,[]);
        byReason.get(reason).push(i);
      });
      groups=[findings.map((_,i)=>i),...byReason.values()];
      filter.add(new Option('All types ('+findings.length+')'));
      for(const [reason,ids] of byReason)filter.add(new Option(ids.length+' · '+reason));
      filter.hidden=typeLabel.hidden=byReason.size<=1;
      stepper.hidden=findings.length<=1;
      useGroup(0);
      return;

    }
    show(position);
  });
  select.addEventListener('change',()=>show(start+select.selectedIndex));
  function inspect() {
    view.replaceChildren();
    const finding = findings[matches[position]];
    if (!panel.open || report.hidden || !finding) return;
    const why=document.createElement('p');
    why.textContent='Finding '+(matches[position]+1)+': '+finding.reason+'.';
    view.append(why);
    const {pair,part} = finding;
    const paths = pair.map(([side,n])=>main.querySelector('#f-'+fields[side]).value.split('\n')[n-1]);
    if (paths.some(path=>!path)) return;
    if (pair.length===1) {
      const path = document.createElement('bdi');
      path.style.overflowWrap = 'anywhere';
      path.style.whiteSpace = 'pre-wrap';
      paths[0].split('/').forEach((segment,index)=>{
        if (index) path.append('/');
        if (part===index+1) {
          const mark=document.createElement('mark');
          mark.textContent=segment;
          path.append(mark);
        } else path.append(segment);
      });
      view.append(pair[0].join(' ')+': ',path);
      return;
    }
    const [a,b] = paths.map(path=>Array.from(path));
    let i = 0;
    while (i<a.length && a[i]===b[i]) i++;
    const code = c=>c===undefined?'end of path':'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');
    const note = document.createElement('p');
    note.textContent = i===a.length && i===b.length ? 'Identical path spelling.' :
      'First difference at Unicode position '+(i+1)+': '+code(a[i])+' vs '+code(b[i])+'.';
    view.append(note);
    for (const [k,chars] of [a,b].entries()) {
      const row = document.createElement('p');
      const path = document.createElement('bdi');
      path.style.overflowWrap = 'anywhere';
      path.style.whiteSpace = 'pre-wrap';
      path.append(chars.slice(0,i).join(''));
      if (i<chars.length) {
        const mark = document.createElement('mark');
        mark.textContent = chars[i];
        path.append(mark,chars.slice(i+1).join(''));
      }
      row.append(pair[k].join(' ') + ': ',path);
      view.append(row);
    }
  }
  new MutationObserver(refresh).observe(report,{attributes:true,attributeFilter:['hidden']});
  refresh();
  // Bubble after the runner has committed the report. Do not move focus on
  // invalid input, automatic examples or while a local file is being read.
  main.addEventListener('submit', event => {
    if (event.target !== form || !event.isTrusted || run.disabled || report.hidden || !output.value) return;
    report.tabIndex = -1;
    report.focus({preventScroll:true});
    report.scrollIntoView({block:'start'});
  });
})();
