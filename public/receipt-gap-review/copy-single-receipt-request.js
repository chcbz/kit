'use strict';
(() => {
  const copy = document.getElementById('copy-single-receipt-request');
  const template = document.getElementById('single-receipt-request');
  const status = document.getElementById('copy-single-receipt-status');
  if (!copy || !template || !status) return;

  function selectForCopy() {
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.selectNodeContents(template);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  copy.addEventListener('click', async () => {
    const subject = template.querySelector('[data-subject]').textContent.trim();
    const body = template.querySelector('blockquote').textContent.trim();
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(subject + '\n\n' + body);
      status.textContent = 'Template copied. Replace the placeholders before sending.';
    } catch {
      selectForCopy();
      status.textContent = 'Clipboard access is unavailable. Copy the selected text or download the TXT template.';
    }
  });

  copy.hidden = false;
})();
