'use strict';

// Both redirect entry points can share these two numbers without exposing the file.
window.KitReviewCounts = function(root, {openInquiry=false,inquiryLink=null} = {}) {
  const field = document.createElement('input');
  field.type = 'text';
  field.readOnly = true;
  field.id = 'review-counts-value';
  field.autocomplete = 'off';
  field.spellcheck = false;
  field.size = 34;
  field.style.display = 'block';
  field.style.maxWidth = '100%';
  const label = document.createElement('label');
  label.htmlFor = field.id;
  label.style.display = 'block';
  label.textContent = 'Counts for your inquiry (no filename or URLs)';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy counts for inquiry';
  const open = openInquiry ? document.createElement('button') : null;
  const status = document.createElement('p');
  status.setAttribute('role','status');
  root.append(label, field, button, ...(open?[open]:[]), status);
  let version = 0;
  let current = null;
  function remember(){
    const [count,affected,,incomplete]=current;
    sessionStorage.setItem('kit-redirect-inquiry-counts-v1',JSON.stringify({count,affected,incomplete,time:Date.now()}));
  }
  if(inquiryLink)inquiryLink.addEventListener('click',event=>{
    if(!current||root.hidden||event.defaultPrevented||event.button!==0||
      event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    try { remember(); } catch (_) { /* The normal link can still open a blank inquiry. */ }
  });
  if(open){
    open.type='button';
    open.textContent='Open inquiry with these counts';
    open.addEventListener('click',()=>{
      if(!current||root.hidden)return;
      const [, , customQuote]=current;
      const path='/inquire/?tool=redirect-desk'+(customQuote?'&purpose=custom-quote':'');
      try {
        remember();
      } catch (_) {
        // Storage is optional. Do not turn a blocked prefill into a blocked inquiry.
      }
      location.assign(path);
    });
  }
  button.addEventListener('click', async () => {
    const started = version;
    if (root.hidden || !field.value) return;
    try {
      await navigator.clipboard.writeText(field.value);
      if (version === started) status.textContent = 'Counts copied. Paste them into your inquiry if useful. Nothing was sent.';
    } catch (_) {
      if (version !== started) return;
      field.focus();
      field.select();
      status.textContent = 'Clipboard unavailable. Copy the selected counts manually. Nothing was sent.';
    }
  });
  const update = (count, affected, customQuote = count>500 || affected>20, incomplete = false) => {
    version++;
    status.textContent = '';
    const show = Number.isSafeInteger(count) && Number.isSafeInteger(affected)
      && affected > 0 && count >= affected;
    current = show ? [count, affected, customQuote, incomplete === true] : null;
    const records = n => n === 1 ? ' record' : ' records';
    field.value = show ? count + ' CSV' + records(count) + '; ' + affected + ' flagged' + records(affected) + '.' : '';
    root.hidden = !show;
  };
  update();
  return update;
};
