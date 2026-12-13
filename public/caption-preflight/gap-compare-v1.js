'use strict';
(() => {
  if (typeof CaptionPreflight === 'undefined') return;
  const panel = document.getElementById('compare-cue-gaps');
  const control = panel.querySelector('input');
  const rows = [...panel.querySelectorAll('tbody tr')];
  const message = panel.querySelector('output');
  const samples = [CaptionPreflight.overlapSample, CaptionPreflight.touchingSample, CaptionPreflight.blinkGapSample];
  function compare() {
    const min = control.valueAsNumber;
    const valid = control.validity.valid && Number.isInteger(min);
    control.setAttribute('aria-invalid', String(!valid));
    let flagged = 0;
    rows.forEach((row, i) => {
      const cell = row.lastElementChild;
      if (!valid) {cell.textContent = '—'; return;}
      const {rows: findings} = CaptionPreflight.check(samples[i], 42, 20, '', min);
      const timing = findings.find(f => f.rule === 'Time overlap' || f.rule === 'Short cue gap');
      cell.textContent = timing ? timing.rule : min ? 'Meets gap' : 'Gap check off';
      if (timing) flagged++;
    });
    message.textContent = valid
      ? flagged + ' of 3 examples flagged. ' + (min ? 'Only gaps below '+min+' ms are short.' : 'Overlaps are still checked.')
      : 'Enter a whole number from 0 to 10,000 ms.';
  }
  control.addEventListener('input', compare);
  for (const button of panel.querySelectorAll('button')) {
    button.addEventListener('click', () => {
      control.value = button.value;
      compare();
    });
  }
  compare();
  panel.hidden = false;
})();
