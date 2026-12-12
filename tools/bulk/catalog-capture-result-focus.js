'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="catalog-capture-product-link-review"]');
  const form = page?.querySelector('#tool-form');
  const run = page?.querySelector('#tool-run');
  const report = page?.querySelector('#tool-result');
  const output = page?.querySelector('#tool-output');
  if (!form || !run || !report || !output) return;
  report.setAttribute('aria-label', 'Catalog capture review results');
  page.addEventListener('submit', event => {
    // The form runner renders the current report before this listener runs.
    // Do not move focus for hidden results or synthetic example submits.
    if (event.target !== form || !event.isTrusted || run.disabled || report.hidden || !output.value) return;
    report.tabIndex = -1;
    report.focus({preventScroll: true});
    report.scrollIntoView({block: 'start'});
  });
})();
