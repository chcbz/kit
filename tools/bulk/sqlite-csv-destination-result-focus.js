'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="sqlite-csv-destination-column-review"]');
  if (!page) return;
  const form = page.querySelector('#tool-form');
  const report = page.querySelector('#tool-result');
  const output = page.querySelector('#tool-output');
  report.setAttribute('aria-label', 'SQLite CSV destination results');
  page.addEventListener('submit', event => {
    // The form runner handles errors and commits results before bubbling here.
    if (event.target !== form || !event.isTrusted || report.hidden || !output.value) return;
    report.tabIndex = -1;
    report.focus({preventScroll: true});
    report.scrollIntoView({block: 'start'});
  });
})();
