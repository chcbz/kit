'use strict';
(() => {
  for (const kind of ['single', 'ambiguous', 'partial']) {
    const copy = document.getElementById('copy-'+kind+'-receipt-request');
    const template = document.getElementById(kind+'-receipt-request');
    const status = document.getElementById('copy-'+kind+'-receipt-status');
    if (!copy || !template || !status) continue;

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
        status.textContent = 'Clipboard access is unavailable. Copy the selected text manually.';
      }
    });

    copy.hidden = false;
  }
})();
