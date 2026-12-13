'use strict';
(() => {
  const button = document.getElementById('receipt-header-only');
  const receipt = document.getElementById('f-receipt');
  const note = document.getElementById('receipt-header-note');
  const run = document.getElementById('tool-run');
  if (!button || !receipt || !note || !run) return;
  button.disabled = false;
  button.addEventListener('click', () => {
    if (run.disabled) {
      note.textContent = 'Wait for the file to finish loading.';
      return;
    }
    if (receipt.value !== '') {
      note.textContent = 'Receipt unchanged. Clear the receipt field first if you have no row-level evidence.';
      receipt.focus();
      return;
    }
    receipt.value = 'record_key\tstatus';
    // Use the same invalidation and banner-count reset as a manual edit.
    receipt.dispatchEvent(new Event('input', {bubbles:true}));
    note.textContent = 'Header inserted. No actions assumed. Add saved keys, then enter the banner count if known.';
    receipt.focus();
  });
  receipt.form.addEventListener('input', () => { note.textContent = ''; });
  receipt.form.addEventListener('change', () => { note.textContent = ''; });
  document.getElementById('tool-example')?.addEventListener('click', () => { note.textContent = ''; });
})();
