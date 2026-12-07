(() => {
  'use strict';
  if (typeof fetch !== 'function' || typeof FormData !== 'function' || typeof AbortController !== 'function') return;
  const form = document.querySelector('form[action="/api/inquiry"]');
  const status = document.getElementById('send-status');
  if (!form || !status) return;
  const pilotReceipt = document.getElementById(form.dataset.receiptConfirmation);
  const pilotMessage = pilotReceipt?.querySelector('[data-receipt-message]');
  let sending = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending) return;
    sending = true;
    // Capture eligible fields before locking the choices being sent.
    const data = new URLSearchParams(new FormData(form));
    const anonymousPilot = !!pilotMessage && data.get('form') === 'receipt-price-feedback-v1';
    const controls = [...form.querySelectorAll('input:enabled,select:enabled,textarea:enabled,button:enabled')];
    const focused = controls.includes(document.activeElement) ? document.activeElement : null;
    for (const control of controls) control.disabled = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    status.textContent = 'Sending…';
    let received = false;
    try {
      const response = await fetch('/api/inquiry', {method:'POST', body:data, credentials:'omit', signal:controller.signal});
      const receipt = location.origin + '/inquire/thanks.html';
      if (response.ok && response.redirected && response.url === receipt) {
        if (pilotMessage) {
          // Clear personal fields and leave the offer in place only after the real receipt.
          form.reset();
          form.hidden = true;
          pilotMessage.textContent = anonymousPilot
            ? 'Your price feedback was recorded without a reply email.'
            : 'Your interest and reply email were received. We’ll confirm fit and availability before any work. No order was placed and you haven’t been charged.';
          pilotReceipt.hidden = false;
          pilotReceipt.focus();
          received = true;
          return;
        }
        location.assign(receipt);
        status.textContent = 'Your response was received. No order was placed. Reload this page if you need to send a new response.';
        received = true;
        return;
      }
      const messages = {
        400:anonymousPilot
          ?'The server could not validate this answer. Choose “Not sure” or “No” and try again.'
          :'The server could not validate this form. Check your reply email and the required fields.',
        413:'The form was too large. Shorten your description and try again.',
        429:'The service is limiting requests. Your entries are still here; please wait before trying again.',
        503:'The service could not save the request. Your entries are still here; please try again later.'
      };
      status.textContent = messages[response.status] || 'We could not confirm receipt. Your entries are still here. Avoid sending it again right away.';
    } catch (_) {
      status.textContent = 'The connection was interrupted and receipt could not be confirmed. Your entries are still here. Avoid sending it again right away.';
    } finally {
      clearTimeout(timeout);
      if (!received) {
        for (const control of controls) control.disabled = false;
        if (focused && document.activeElement === document.body) focused.focus({preventScroll:true});
        sending = false;
      }
    }
  });
})();
