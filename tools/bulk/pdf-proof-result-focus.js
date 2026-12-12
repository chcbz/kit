'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="pdf-proof-final-trim-bleed-review"]');
  const form = page?.querySelector('#tool-form');
  const report = page?.querySelector('#tool-result');
  const output = page?.querySelector('#tool-output');
  if (!form || !report || !output) return;
  report.setAttribute('aria-label', 'PDF proof-to-final comparison results');
  page.addEventListener('submit', event => {
    // A real successful submit has already rendered the report. A pending
    // PDF read stops propagation; synthetic example submits keep their flow.
    if (event.target !== form || !event.isTrusted || report.hidden || !output.value) return;
    report.tabIndex = -1;
    report.focus({preventScroll: true});
    report.scrollIntoView({block: 'start'});
  });
})();
