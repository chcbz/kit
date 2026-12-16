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
  let findings = [];
  function refresh() {
    panel.open = false;
    view.replaceChildren();
    select.replaceChildren();
    findings = report.hidden ? [] : Array.from(output.value.matchAll(
      /^(archive|destination|expected) line (\d+)(?: path part (\d+))?(?: vs (archive|destination|expected) line (\d+))?:/gm
    ), ([,a,i,part,b,j])=>({
      pair:b?[[a,Number(i)],[b,Number(j)]]:[[a,Number(i)]],
      part:Number(part||0)
    }));
    panel.hidden = !findings.length;
    // Multiple findings on the same coordinates need only one option.
    const unique = new Map();
    for (const finding of findings) {
      const {pair,part}=finding;
      const label=pair.map(([side,n])=>side+' '+n).join(' vs ')+(part?' · part '+part:'');
      unique.set(label,finding);
    }
    findings = [...unique.values()];
    for (const label of unique.keys()) select.add(new Option(label));
  }
  function inspect() {
    view.replaceChildren();
    const finding = findings[select.selectedIndex];
    if (!panel.open || report.hidden || !finding) return;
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
  panel.addEventListener('toggle',inspect);
  select.addEventListener('change',inspect);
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
