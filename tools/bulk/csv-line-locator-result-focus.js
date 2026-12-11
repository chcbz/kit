'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="csv-record-physical-line-locator"]');
  if (!page) return;
  const form = page.querySelector('#tool-form');
  const run = page.querySelector('#tool-run');
  const report = page.querySelector('#tool-result');
  const output = page.querySelector('#tool-output');
  report.setAttribute('aria-label', 'CSV record and line locations');
  page.addEventListener('submit', event => {
    // The form runner has committed the current report before this listener runs.
    if (event.target !== form || !event.isTrusted || run.disabled || report.hidden || !output.value) return;
    report.tabIndex = -1;
    report.focus({preventScroll: true});
    report.scrollIntoView({block: 'start'});
  });
})();
