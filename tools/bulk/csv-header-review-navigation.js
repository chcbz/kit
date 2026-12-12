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
