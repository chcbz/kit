(() => {
  'use strict';
  if (typeof fetch !== 'function' || typeof FormData !== 'function' || typeof AbortController !== 'function') return;
  const form = document.querySelector('form[action="/api/inquiry"]');
  const status = document.getElementById('send-status');
  if (!form || !status) return;
  const pilotReceipt = document.getElementById(form.dataset.receiptConfirmation);
  const pilotMessage = pilotReceipt?.querySelector('[data-receipt-message]');
  const emailFallback = document.getElementById('inquiry-email-fallback');
  const brief = form.querySelector('textarea[name="note"]');
  const shortBrief = 'Enter at least 3 characters in your message, not counting spaces at the beginning or end.';
  let sending = false;
  if (pilotMessage && emailFallback) form.addEventListener('change', () => { emailFallback.hidden = true; });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending) return;
    if (emailFallback) emailFallback.hidden = true;
    if (brief && !brief.disabled && [...brief.value.trim()].length < 3) {
      status.textContent = shortBrief;
      brief.focus();
      return;
    }
    sending = true;
    // Capture eligible fields before locking the choices being sent.
    const data = new URLSearchParams(new FormData(form));
    const anonymousPilot = !!pilotMessage && data.get('form') === 'receipt-price-feedback-v1';
    const contactPilot = !!pilotMessage && data.get('form') === 'receipt-pilot-v1';
    const canOfferEmail = !!emailFallback && (!pilotMessage || (contactPilot && data.has('email')));
    const controls = [...form.querySelectorAll('input:enabled,select:enabled,textarea:enabled,button:enabled')];
    const focused = controls.includes(document.activeElement) ? document.activeElement : null;
    for (const control of controls) control.disabled = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    status.textContent = 'Sending…';
    let keepLocked = false, correctionField = null;
    try {
      const response = await fetch('/api/inquiry', {method:'POST', body:data, credentials:'omit', signal:controller.signal});
      const receipt = location.origin + '/inquire/thanks.html';
      if (response.redirected && response.url === receipt) {
        if (!response.ok) {
          // The POST redirected to its expected receipt. The final GET's
          // status is not evidence that the POST failed to save the response.
          keepLocked = true;
          status.textContent = 'The confirmation page did not load. Your response may already have been saved. Your entries are still here. Please do not submit it again.';
          status.tabIndex = -1;
          status.focus();
          return;
        }
        if (pilotMessage) {
          // Clear personal fields and leave the offer in place only after the real receipt.
          form.reset();
          form.hidden = true;
          pilotMessage.textContent = anonymousPilot
            ? 'Your price feedback was recorded without a reply email.'
            : 'Your interest and reply email were received. We’ll confirm fit and availability before any work. No order was placed and you haven’t been charged.';
          pilotReceipt.hidden = false;
          pilotReceipt.focus();
          keepLocked = true;
          return;
        }
        location.assign(receipt);
        status.textContent = 'Your response was received. No order was placed. Reload this page if you need to send a new response.';
        keepLocked = true;
        return;
      }
      const messages = {
        400:anonymousPilot
          ?'The server could not validate this answer. Choose “Not sure” or “No” and try again.'
          :'The server could not validate this form. Check your reply email and the required fields.',
        413:'The form was too large. Shorten your description and try again.',
        429:'The service is limiting requests. Your entries are still here; please wait before trying again.'
      };
      // Recognize only known intake responses. Never display a raw proxy or server body.
      if (!response.redirected && ([429, 503].includes(response.status) || (response.status === 400 && data.has('email'))) &&
          /^text\/plain(?:;|$)/i.test(response.headers.get('content-type') || '')) {
        const reason = (await response.text().catch(() => '')).trim();
        if (response.status === 400 && reason === 'Please choose an actual close month in YYYY-MM format, such as 2026-12.') {
          messages[400] = 'Choose the close month in YYYY-MM format.';
          correctionField = form.elements.namedItem('close_month');
        } else if (response.status === 400 && reason === 'Please enter a reply email.') {
          messages[400] = 'Check your reply email. Use a full domain, such as name@example.com.';
          correctionField = form.elements.namedItem('email');
        } else if (response.status === 400 && brief && reason === 'Please add a brief (3–800 characters) and agree to be contacted.') {
          messages[400] = 'Enter a message of 3–800 characters and agree to be contacted.';
          correctionField = brief;
        } else if (response.status === 429 && reason === 'Daily capacity reached. Please try tomorrow.') {
          messages[429] = 'Kit has reached its daily request limit. Nothing was saved. Your entries are still here. Try again on the next UTC day.';
          if (canOfferEmail && data.has('email') && data.get('purpose') !== 'feedback') {
            messages[429] += ' If the request is time-sensitive, you can email instead.';
            emailFallback.hidden = false;
          }
        } else if (response.status === 503 && reason === 'Could not save your request. Please try again later.') {
          messages[503] = 'The service could not save the request. Your entries are still here; please try again later.';
          if (canOfferEmail) {
            if (contactPilot) messages[503] += ' If the request is time-sensitive, you can email instead.';
            emailFallback.hidden = false;
          }
        }
      }
      status.textContent = messages[response.status] || 'We could not confirm receipt. Your entries are still here. Avoid sending it again right away.';
    } catch (_) {
      status.textContent = 'The connection was interrupted and receipt could not be confirmed. Your entries are still here. Avoid sending it again right away.';
    } finally {
      clearTimeout(timeout);
      if (!keepLocked) {
        for (const control of controls) control.disabled = false;
        if (correctionField) correctionField.focus();
        else if (focused && document.activeElement === document.body) focused.focus({preventScroll:true});
        sending = false;
      }
    }
  });
})();
