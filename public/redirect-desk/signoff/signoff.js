'use strict';

const RedirectSignoff = (() => {
  const sample = [
    'Redirect from,Redirect to',
    '/old-rug,/products/rug',
    '/old-rug,/collections/rugs',
  ].join('\r\n');
  function group(findings) {
    const sources = new Map();
    for (const item of findings) {
      if (item.rule !== 'Conflicting targets') continue;
      if (!sources.has(item.from)) sources.set(item.from, { from: item.from, byTarget: new Map(), records: new Set() });
      const row = sources.get(item.from);
      if (!row.byTarget.has(item.to)) row.byTarget.set(item.to, new Set());
      row.byTarget.get(item.to).add(item.record);
      row.records.add(item.record);
    }
    const sorted = set => [...set].sort((a,b) => a-b);
    return Array.from(sources.values(), ({from, byTarget, records}) => ({
      from, targets: [...byTarget.keys()], records: sorted(records),
      options: Array.from(byTarget, ([target, refs]) => ({target,records:sorted(refs)}))
    }));
  }
  function quote(value) {
    const text = String(value);
    const safe = /^[\s\uFEFF]*[=+@＝＋＠−－-]|^[\t\r\n]/u.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  }
  function exportCsv(rows) {
    const table = [['Old path','Candidate destinations','Source CSV records','Approved target','Merchant notes']];
    for (const row of rows) table.push([row.from, row.targets.join('\n'), row.records.join(', '), '', '']);
    return '\uFEFF' + table.map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
  }
  function exportSourceRecords(rows) {
    const items = rows.flatMap(row => row.options.flatMap(({target,records}) =>
      records.map(record => [record,row.from,target])));
    items.sort((a,b) => a[0]-b[0]);
    const table = [['Source CSV record','Old path','Proposed destination'], ...items];
    return '\uFEFF' + table.map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
  }
  function otherFindings(issues, includePositions=false) {
    const byRule = new Map(), records = new Set();
    let count = 0;
    for (const {rule,record} of issues) {
      if (rule === 'Conflicting targets') continue;
      count++;
      records.add(record);
      if (!byRule.has(rule)) byRule.set(rule,new Set());
      byRule.get(rule).add(record);
    }
    const groups = [...byRule].map(([rule,ids]) => ({
      rule, records:ids.size,
      ...(includePositions ? {positions:[...ids].sort((a,b)=>a-b)} : {})
    }));
    return {records:records.size,groups,count};
  }
  function exportOtherPositions(groups) {
    // Use checker-assigned rule names and record numbers only, never the detail or URL columns.
    const pairs = groups.flatMap(({rule,positions})=>positions.map(n=>[n,rule]));
    pairs.sort((a,b)=>a[0]-b[0]);
    const table = [['Source CSV record','Check outside merchant decisions'],...pairs];
    return '\uFEFF' + table.map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
  }
  function draftQuestions(rows, first = 0, example = false) {
    // Keep each displayed field on one line, even when pasted CSV contains line breaks.
    const oneLine = s => s.replace(/[\r\n\t\u2028\u2029]+/gu, ' ');
    const shown = rows.slice(first,first+20).map((row,i) => {
      const options = row.targets.map((t,j) => '   ' + (j+1) + ') ' + oneLine(t));
      return [(first+i+1) + '. ' + oneLine(row.from) + ' (CSV records ' + row.records.join(', ') + ')', ...options].join('\n');
    });
    return [...(example ? ['Fictional example — not a decision request.'] : []),
      'Please choose one final destination for each old path:',
      ...shown, ...(rows.length > 20 ? ['More decisions are listed in the accompanying CSV.'] : [])
    ].join('\n\n');
  }
  function worksheetName(sourceName, example=false) {
    if (example) return 'fictional-redirect-merchant-signoff.csv';
    const basename=String(sourceName??'').split(/[\\/]/).pop().replace(/\.(?:csv|tsv)$/i,'');
    const cleaned=basename.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}._ -]/gu,'_').replace(/^[ ._-]+/,'');
    const stem=Array.from(cleaned).slice(0,64).join('').replace(/[ ._-]+$/,'');
    return (stem?stem+'-':'')+'redirect-merchant-signoff.csv';
  }
  function pasteMap(text,format='csv') {
    if (format === 'csv') return text;
    if(!['tabs','semi'].includes(format))throw Error('Choose a paste format.');
    const separator = format === 'tabs' ? '\t' : ';';
    if (!text.split(/[\r\n]/u, 1)[0].includes(separator))
      throw Error('Cannot split the header. Check the paste format and include both redirect columns.');
    const cells = RedirectQA.records(text, separator);
    if (!cells.length || cells[0].length < 2)
      throw Error('Cannot split the header. Check the paste format and include both redirect columns.');
    // Lossless internal CSV only. Export sanitization would change source values.
    const quote = value => /[",\r\n]/u.test(value) ? '"' + value.replace(/"/gu, '""') + '"' : value;
    return cells.map((row,i) => {
      if (row.length !== cells[0].length && !(row.length === 1 && row[0] === ''))
        throw Error('Pasted record '+(i+1)+' has '+row.length+' fields; expected '+cells[0].length+'. Check the selection and separator.');
      return row.map(quote).join(',');
    }).join('\n');
  }
  return { pasteMap, group, exportCsv, exportSourceRecords, otherFindings, exportOtherPositions, draftQuestions, sample, worksheetName };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = RedirectSignoff;
if (typeof document !== 'undefined' && document.getElementById('choices')) {
  const el = id => document.getElementById(id);
  const setReviewCounts = window.KitReviewCounts(el('review-counts'),{inquiryLink:el('review-link')});
  const pageSize = 20;
  let rows = [], latest = 0, copyRevision = 0, realInput = false, fromPaste = false, previewPage = 0, downloadName = '';
  function clearCopy() {
    copyRevision++;
    el('copy-status').textContent = '';
    el('manual-copy').hidden = true;
    el('merchant-questions').value = '';
  }
  let otherGroups = [];
  const retry = el('retry-separator');
  function clear() {
    if (retry) { retry.hidden = true; retry.onclick = null; }
    rows = [];
    otherGroups = [];
    realInput = fromPaste = false;
    downloadName = '';
    el('output').hidden = true;
    el('example-next').hidden = true;
    el('download-handoff').hidden = true;
    el('choices').replaceChildren();
    previewPage = 0;
    el('preview-range').textContent = '';
    el('preview-pages').hidden = true;
    clearCopy();
    el('review-offer').hidden = true;
    setReviewCounts();
    el('full-check-followup').hidden = true;
    el('other-findings').textContent = '';
    el('other-finding-types').replaceChildren();
    el('live-check-followup').hidden = true;
    el('delimiter-help').hidden = true;
  }
  function renderPreview() {
    const first = previewPage * pageSize, end = Math.min(first + pageSize, rows.length);
    const list = el('choices');
    list.replaceChildren();
    const range = first + 1 === end ? 'decision ' + end : 'decisions ' + (first + 1) + '–' + end;
    el('preview-range').textContent = rows.length > pageSize ? 'Showing ' + range + ' of ' + rows.length + '.' : '';
    el('copy').textContent = rows.length > pageSize ? 'Copy ' + range + ' for the merchant' : 'Copy questions for the merchant';
    el('preview-pages').hidden = rows.length <= pageSize;
    el('preview-prev').disabled = first === 0;
    el('preview-next').disabled = end === rows.length;
    for (const row of rows.slice(first,end)) {
      const li = document.createElement('li');
      const source = document.createElement('strong'), options = document.createElement('ul');
      source.textContent = row.from;
      for (const {target,records} of row.options.slice(0,20)) {
        const option = document.createElement('li'), value = document.createElement('code');
        value.textContent = target;
        const refs = records.slice(0,20).join(', ');
        option.append(value, ' · CSV '+(records.length===1?'record ':'records ')+refs+
          (records.length>20?' (+'+(records.length-20)+' more for this target)':''));
        options.append(option);
      }
      if (row.options.length>20) {
        const more = document.createElement('li');
        more.textContent = (row.options.length-20)+' more destinations; use the CSV for the full candidate list.';
        options.append(more);
      }
      li.append(source, options);
      list.append(li);
    }
  }
  function turnPreview(step) {
    const next = previewPage + step;
    if (next < 0 || next * pageSize >= rows.length) return;
    previewPage = next;
    clearCopy();
    renderPreview();
    el('preview-title').focus();
  }
  el('preview-prev').addEventListener('click', () => turnPreview(-1));
  el('preview-next').addEventListener('click', () => turnPreview(1));
  function inputError(error) {
    el('status').textContent = error.message;
    el('delimiter-help').hidden = !['REDIRECT_SEMICOLON_HEADER','REDIRECT_TAB_HEADER'].includes(error.code);
  }
  function offerRetry(error, text, version, fileName = null) {
    const sep = {REDIRECT_TAB_HEADER:'tabs', REDIRECT_SEMICOLON_HEADER:'semi'}[error.code];
    if (!retry || !sep) return;
    const isPaste = fileName === null;
    const label = sep === 'tabs' ? 'tabs' : 'semicolons';
    if (!isPaste) el('status').textContent = 'The headers use '+label+'. Check locally without changing your file. Use a comma CSV for Shopify import.';
    retry.textContent = 'Check with '+label;
    retry.hidden = false;
    retry.onclick = event => {
      if (latest !== version || retry.hidden) return;
      if (isPaste && pasted.value !== text) { clear(); return; }
      ++latest;
      clear();
      if (isPaste) el('paste-format').value = sep;
      try {
        const map = RedirectSignoff.pasteMap(text, sep);
        const example = RedirectQA.isExample(map, RedirectSignoff.sample);
        run(map, example, fileName || '');
        recordInput(example, event.isTrusted);
      } catch (err) {
        if (!isPaste) err.message = err.message.replace(/^Pasted record /,'File record ');
        inputError(err);
      }
      fromPaste = isPaste;
      (rows.length ? el('preview-title') : el('status')).focus();
    };
  }
  function recordInput(example, trusted) {
    realInput = !example;
    if (!realInput || !trusted) return;
    window.kitUsed?.('redirect-signoff');
    document.querySelector('main[data-kit-id="redirect-signoff"]')?.dispatchEvent(new Event('kit:real-tool-run'));
  }
  function run(text, example = false, sourceName = '') {
    clear();
    const checked = RedirectQA.check(text);
    rows = RedirectSignoff.group(checked.issues);
    downloadName = RedirectSignoff.worksheetName(sourceName, example);
    const summary = rows.length
      ? 'Paths needing a destination decision: ' + rows.length + '.'
      : 'No conflicting targets found in ' + checked.count + (checked.count === 1 ? ' record' : ' records') + ' by this check.';
    el('status').textContent = (example ? 'Fictional example. ' : '') + summary;
    const other = RedirectSignoff.otherFindings(checked.issues,true);
    el('live-check-followup').hidden = example || !checked.count || checked.issues.length > 0;
    if (other.count) {
      const count = other.count === 1 ? 'one other finding' : other.count + ' other findings';
      el('other-findings').textContent = 'The CSV has '+count+' across '+other.records+(other.records===1?' record.':' records.');
      otherGroups = other.groups;
      for (const {rule,records,positions} of otherGroups) {
        const item = document.createElement('li');
        item.textContent = rule+': '+records+(records===1?' record':' records')+
          ' (No. '+positions.slice(0,12).join(', ')+(records>12?' … see CSV for all':'')+').';
        el('other-finding-types').append(item);
      }
      el('full-check-followup').hidden = false;
    }
    renderPreview();
    el('output').hidden = rows.length === 0;
    el('example-next').hidden = !example || other.count > 0 || rows.length === 0;
    const {affected, incomplete, pilotFits, reasons} = RedirectQA.reviewScope(checked.count, checked.issues);
    if (!example && affected) {
      const link = el('review-link');
      const inquiryPath = '/inquire/?tool=redirect-desk' + (pilotFits ? '' : '&purpose=custom-quote');
      link.href = el('review-blank-link').href = inquiryPath;
      link.textContent = pilotFits ? 'Ask about a US$19 review with these counts' : 'Ask for a custom quote with these counts';
      el('review-limit-reason').textContent = pilotFits ? 'This file fits the CSV completeness and count limits for a one-map file review.'
        : 'Outside the US$19 pilot: '+reasons.join('; ')+'.';
      el('review-offer').hidden = false;
      setReviewCounts(checked.count, affected, !pilotFits, incomplete > 0);
    }
  }
  el('source').addEventListener('change', async event => {
    const version = ++latest, file = event.target.files[0], userSelected = event.isTrusted;
    clear();
    el('status').textContent = file ? 'Reading CSV…' : '';
    if (!file) return;
    let decoded;
    try {
      if (file.size > 2 * 1024 * 1024) throw Error('File too large. Use a CSV of 2 MiB or less.');
      const data = await file.arrayBuffer();
      if (version !== latest) return;
      try { decoded = new TextDecoder('utf-8', {fatal:true}).decode(data); }
      catch { throw Error('Save the CSV as UTF-8 and try again.'); }
      const example = RedirectQA.isExample(decoded, RedirectSignoff.sample);
      run(decoded, example, file.name);
      recordInput(example, userSelected);
    } catch (error) {
      if (version === latest) { inputError(error); offerRetry(error, decoded, version, file.name); }
    }
  });
  el('start-file')?.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    el('source').focus();
    el('source').click();
  });
  const pasted = el('signoff-pasted-map'), pasteButton = el('signoff-check-pasted');
  if (pasted && pasteButton) {
    const startPaste = el('start-paste'), pastePanel = el('signoff-paste');
    if (startPaste && pastePanel) {
      startPaste.hidden = false;
      startPaste.addEventListener('click', () => {
        pastePanel.open = true;
        pasted.focus();
      });
    }
    const format = el('paste-format');
    const updatePaste = () => { pasteButton.disabled = !pasted.value.trim(); };
    const invalidatePaste = () => {
      if (fromPaste) {
        clear();
        el('status').textContent = 'Text or paste format changed. Run the check again for this version.';
      }
      updatePaste();
    };
    pasted.addEventListener('input', invalidatePaste);
    format?.addEventListener('change', invalidatePaste);
    window.addEventListener('pageshow', updatePaste);
    updatePaste();
    pasteButton.addEventListener('click', event => {
      const text = pasted.value;
      if (!text.trim()) return;
      ++latest;
      clear();
      el('source').value = '';
      try {
        if (text.length > 2 * 1024 * 1024 || new Blob([text]).size > 2 * 1024 * 1024)
          throw Error('Pasted CSV is too large. Use at most 2 MiB of UTF-8 text.');
        const map = RedirectSignoff.pasteMap(text,format?.value);
        const example = RedirectQA.isExample(map, RedirectSignoff.sample);
        run(map, example);
        recordInput(example, event.isTrusted);
      } catch (error) {
        inputError(error);
        const hint = {REDIRECT_TAB_HEADER:'Spreadsheet cells (tabs)', REDIRECT_SEMICOLON_HEADER:'CSV (semicolons)'}[error.code];
        if (format && hint) offerRetry(error, text, latest);
        if (format && hint) el('status').textContent = 'Choose “'+hint+'” in Paste format, then check again. No need to replace separators inside URLs.';
      }
      fromPaste = true;
      (rows.length ? el('preview-title') : el('status')).focus();
    });
  }
  function runExample() {
    latest++;
    el('source').value = '';
    run(RedirectSignoff.sample, true);
  }
  el('mixed-example')?.addEventListener('click',()=>{
    latest++;
    el('source').value = '';
    run(RedirectQA.sample,true);
    el('status').focus();
  });
  el('example').addEventListener('click', runExample);
  el('example-use-own').addEventListener('click',()=>el('source').click());
  function downloadCsv(text, filename) {
    const url = URL.createObjectURL(new Blob([text], {type:'text/csv;charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  el('download-other-positions')?.addEventListener('click', () => {
    if (!otherGroups.length) return;
    downloadCsv(RedirectSignoff.exportOtherPositions(otherGroups),(realInput?'':'fictional-')+'redirect-check-positions.csv');
  });
  el('download').addEventListener('click', () => {
    if (!rows.length) return;
    downloadCsv(RedirectSignoff.exportCsv(rows), downloadName);
    el('download-handoff').hidden = false;
    if(realInput)window.kitSignoffExport?.();
  });
  el('download-source-records')?.addEventListener('click', () => {
    if (!rows.length) return;
    downloadCsv(RedirectSignoff.exportSourceRecords(rows),downloadName.replace(/-merchant-signoff\.csv$/, '-conflict-source-records.csv'));
  });
  el('copy').addEventListener('click', async () => {
    if (!rows.length) return;
    const version = ++copyRevision, draft = RedirectSignoff.draftQuestions(rows, previewPage * pageSize, !realInput);
    try {
      await navigator.clipboard.writeText(draft);
      if (version !== copyRevision) return;
      el('manual-copy').hidden = true;
      el('merchant-questions').value = '';
      el('copy-status').textContent = 'Questions copied. Nothing was sent.';
    } catch (_) {
      if (version !== copyRevision) return;
      el('manual-copy').hidden = false;
      const field = el('merchant-questions');
      field.value = draft;
      field.focus();
      field.select();
      el('copy-status').textContent = 'Clipboard unavailable. Copy the selected questions manually. Nothing was sent.';
    }
  });
  if (new URLSearchParams(location.search).get('example') === 'two-targets') {
    runExample();
    if (location.hash === '#preview-title' && !el('output').hidden) {
      requestAnimationFrame(() => el('preview-title').scrollIntoView({block:'start'}));
    }
  }
}
