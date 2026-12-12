'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="billing-time-entry-rounding-scope"]');
  if (!page) return;
  const form = page.querySelector('#tool-form');
  const panel = page.querySelector('#tool-result');
  const output = page.querySelector('#tool-output');
  if (!form || !panel || !output) return;
  panel.setAttribute('aria-label', 'Billable time rounding comparison');
  page.addEventListener('submit', event => {
    // The shared runner updates the result during the form's own submit listener.
    if (event.target !== form || !event.isTrusted || panel.hidden || !output.value) return;
    panel.tabIndex = -1;
    panel.focus({preventScroll: true});
    panel.scrollIntoView({block: 'start'});
  });
})();
