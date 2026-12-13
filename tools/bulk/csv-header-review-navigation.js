'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="csv-import-header-collision-review"]');
  if (!page) return;
  const form = page.querySelector('#tool-form');
  const run = page.querySelector('#tool-run');
  const quickRun = page.querySelector('#csv-header-run-current');
  const report = page.querySelector('#tool-result');
  const status = page.querySelector('#tool-status');
  const picker = page.querySelector('#tool-local-position');
  const select = page.querySelector('#tool-select-local-position');
  const returns = new Map();
  const clearReturn = () => { for (const button of returns.values()) button.hidden = true; };
  report.setAttribute('aria-label', 'CSV header findings');

  // A clipboard tab is a choice, not proof of the delimiter. Never change an
  // opened file's mode or the meaning of an importer comparison implicitly.
  const source = page.querySelector('#f-data');
  const observed = page.querySelector('#f-observed');
  const delimiter = page.querySelector('#f-delimiter');
  const cells = document.createElement('button');
  cells.type = 'button';
  cells.id = 'csv-check-cells';
  cells.textContent = 'Check pasted cells as TSV (tabs)';
  cells.hidden = true;
  source.after(cells);
  let edited = false;
  function syncCells() {
    cells.hidden = !edited || run.disabled || observed.value !== '' ||
      !['comma', 'semicolon'].includes(delimiter.value) ||
      !/^[^"\n]*\t/.test(source.value) || /^\uFEFF?sep=/i.test(source.value);
  }
  form.addEventListener('input', event => {
    if (event.target === source) edited = event.isTrusted;
    if (event.target.type === 'file') edited = false;
    syncCells();
  });
  page.addEventListener('click', event => {
    if (event.target.closest('a[href^="#"][href*="example"], #tool-example, #tool-clear-example, [data-kit-demo]')) {
      edited = false;
      syncCells();
    }
  });
  new MutationObserver(syncCells).observe(run, {attributes:true, attributeFilter:['disabled']});
  cells.addEventListener('click', event => {
    syncCells();
    if (!event.isTrusted || cells.hidden) return;
    delimiter.value = 'tab';
    delimiter.dispatchEvent(new Event('input', {bubbles:true}));
    form.requestSubmit(run);
  });

  const syncRun = () => { quickRun.disabled = run.disabled; };
  new MutationObserver(syncRun).observe(run, {attributes: true, attributeFilter: ['disabled']});
  syncRun();

  for (const side of ['data', 'observed']) {
    const field = page.querySelector('#f-' + side);
    const button = document.createElement('button');
    button.id = 'csv-return-' + side;
    button.type = 'button';
    button.textContent = 'Back to column findings';
    button.setAttribute('aria-controls', report.id);
    button.hidden = true;
    field.after(button);
    returns.set(field, button);
    button.addEventListener('click', event => {
      if (!event.isTrusted || button.hidden || report.hidden || !picker.options.length) return;
      picker.focus({preventScroll:true});
      picker.scrollIntoView({block:'center'});
      clearReturn();
    });
  }
  new MutationObserver(clearReturn).observe(report, {attributes:true, attributeFilter:['hidden']});
  page.addEventListener('input', event => {
    if (event.target.matches('[data-field]')) clearReturn();
  });
  // The runner has already focused the original field and selected its local span.
  page.addEventListener('click', event => {
    if (!event.isTrusted || !select.contains(event.target) || report.hidden) return;
    clearReturn();
    const button = returns.get(document.activeElement);
    if (button) button.hidden = false;
  });

  // The form's handler has already rendered the report or the input error.
  page.addEventListener('submit', event => {
    if (event.target !== form || !event.isTrusted || run.disabled) return;
    const target = report.hidden ? (status.textContent ? status : null) : report;
    if (!target) return;
    target.tabIndex = -1;
    target.focus({preventScroll: true});
    target.scrollIntoView({block: target === report ? 'start' : 'center'});
  });
})();
