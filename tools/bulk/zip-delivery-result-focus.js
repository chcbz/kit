'use strict';
(() => {
  const main = document.querySelector('main[data-kit-id="zip-delivery-case-collision-review"]');
  if (!main) return;
  const form = main.querySelector('#tool-form');
  const run = main.querySelector('#tool-run');
  const report = main.querySelector('#tool-result');
  const output = main.querySelector('#tool-output');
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
  function refresh() {
    panel.open=false;
    view.replaceChildren();
    select.replaceChildren();
    findings=[];
    start=0;
    panel.hidden=report.hidden||!/^Findings: [1-9]/m.test(output.value);
  }
  function show(index) {
    const offset=Math.floor(index/pageSize)*pageSize;
    if(offset!==start||!select.options.length){
      start=offset;
      select.replaceChildren();
      findings.slice(start,start+pageSize).forEach(({pair,part},i)=>{
        const text=pair.map(([side,n])=>side+' '+n).join(' vs ')+(part?' · part '+part:'');
        select.add(new Option('#'+(start+i+1)+' · '+text));
      });
    }
    select.selectedIndex=index-start;
    number.value=String(index+1);
    inspect();
  }
  function jump(){
    if(!number.reportValidity())return;
    const n=number.valueAsNumber;
    if(Number.isInteger(n)&&n>=1&&n<=findings.length)show(n-1);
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
    }
    show(Math.max(0,start+select.selectedIndex));
  });
  select.addEventListener('change',()=>show(start+select.selectedIndex));
  function inspect() {
    view.replaceChildren();
    const finding = findings[start+select.selectedIndex];
    if (!panel.open || report.hidden || !finding) return;
    const why=document.createElement('p');
    why.textContent='Finding '+(start+select.selectedIndex+1)+': '+finding.reason+'.';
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
