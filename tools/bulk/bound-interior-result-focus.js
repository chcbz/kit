'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="pdf-bound-interior-bleed-preflight"]');
  if (!page) return;
  const form = page.querySelector('#tool-form');
  const panel = page.querySelector('#tool-result');
  const output = page.querySelector('#tool-output');
  if (!form || !panel || !output) return;
  panel.setAttribute('aria-label', 'Interior PDF bleed findings');
  page.addEventListener('submit', event => {
    // The shared runner has already validated the form and rendered any result.
    if (event.target !== form || !event.isTrusted || panel.hidden || !output.value) return;
    panel.tabIndex = -1;
    panel.focus({preventScroll: true});
    panel.scrollIntoView({block: 'start'});
  });
})();
