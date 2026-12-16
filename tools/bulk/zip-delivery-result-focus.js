'use strict';
(() => {
  const main = document.querySelector('main[data-kit-id="zip-delivery-case-collision-review"]');
  if (!main) return;
  const form = main.querySelector('#tool-form');
  const run = main.querySelector('#tool-run');
  const report = main.querySelector('#tool-result');
  const output = main.querySelector('#tool-output');
  report.setAttribute('aria-label','ZIP filename findings');
  // Compare only the two coordinates the reader explicitly opens. No names
  // enter report text, option labels, URLs, storage, or analytics events.
  const panel = document.createElement('details');
  panel.id = 'zip-local-pair';
  const summary = document.createElement('summary');
  summary.textContent = 'Inspect two paths locally (shows filenames)';
  const select = document.createElement('select');
  select.setAttribute('aria-label','Reported pair');
  select.style.maxWidth = '100%';
  const view = document.createElement('div');
  view.setAttribute('aria-live','polite');
  panel.append(summary,select,view);
  output.after(panel);
  const fields = {archive:'entries',destination:'target',expected:'expectedPaths'};
  let pairs = [];
  function refresh() {
    panel.open = false;
    view.replaceChildren();
    select.replaceChildren();
    pairs = report.hidden ? [] : Array.from(output.value.matchAll(
      /^(archive|destination|expected) line (\d+) vs (archive|destination|expected) line (\d+):/gm
    ), ([,a,i,b,j])=>[[a,Number(i)],[b,Number(j)]]);
    panel.hidden = !pairs.length;
    for (const pair of pairs) select.add(new Option(pair.map(([side,n])=>side+' '+n).join(' vs ')));
  }
  function inspect() {
    view.replaceChildren();
    const pair = pairs[select.selectedIndex];
    if (!panel.open || report.hidden || !pair) return;
    const paths = pair.map(([side,n])=>main.querySelector('#f-'+fields[side]).value.split('\n')[n-1]);
    if (paths.some(path=>!path)) return;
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
