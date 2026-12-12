'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="csv-import-header-collision-review"]');
  if (!page) return;
  const form = page.querySelector('#tool-form');
  const run = page.querySelector('#tool-run');
  const quickRun = page.querySelector('#csv-header-run-current');
  const report = page.querySelector('#tool-result');
  const status = page.querySelector('#tool-status');
  report.setAttribute('aria-label', 'CSV header findings');

  const syncRun = () => { quickRun.disabled = run.disabled; };
  new MutationObserver(syncRun).observe(run, {attributes: true, attributeFilter: ['disabled']});
  syncRun();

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
