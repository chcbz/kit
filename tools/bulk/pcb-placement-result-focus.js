'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="pcb-placement-coordinate-readback"]');
  const form = page?.querySelector('#tool-form');
  const report = page?.querySelector('#tool-result');
  const output = page?.querySelector('#tool-output');
  if (!form || !report || !output) return;
  report.setAttribute('aria-label', 'PCB placement comparison results');
  page.addEventListener('submit', event => {
    // The local form renders before this bubbling listener; demo submissions
    // should not move focus, and invalid comparisons have no visible result.
    if (event.target !== form || !event.isTrusted || report.hidden || !output.value) return;
    report.tabIndex = -1;
    report.focus({preventScroll: true});
    report.scrollIntoView({block: 'start'});
  });
})();
