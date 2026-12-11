'use strict';
(() => {
  const main = document.querySelector('main[data-kit-id="zip-delivery-case-collision-review"]');
  if (!main) return;
  const form = main.querySelector('#tool-form');
  const run = main.querySelector('#tool-run');
  const report = main.querySelector('#tool-result');
  const output = main.querySelector('#tool-output');
  report.setAttribute('aria-label','ZIP filename findings');
  // Bubble after the runner has committed the report. Do not move focus on
  // invalid input, automatic examples or while a local file is being read.
  main.addEventListener('submit', event => {
    if (event.target !== form || !event.isTrusted || run.disabled || report.hidden || !output.value) return;
    report.tabIndex = -1;
    report.focus({preventScroll:true});
    report.scrollIntoView({block:'start'});
  });
})();
