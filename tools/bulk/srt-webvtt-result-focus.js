'use strict';
(() => {
  const page = document.querySelector('main[data-kit-id="srt-webvtt-export"]');
  if (!page) return;
  const form = page.querySelector('#tool-form');
  const report = page.querySelector('#tool-result');
  const output = page.querySelector('#tool-output');
  report.setAttribute('aria-label', 'Converted WebVTT');
  // The form runner has finished by the time the submit bubbles to main.
  page.addEventListener('submit', event => {
    if (event.target !== form || !event.isTrusted || report.hidden || !output.value) return;
    report.tabIndex = -1;
    report.focus({preventScroll: true});
    report.scrollIntoView({block: 'start'});
  });
})();
