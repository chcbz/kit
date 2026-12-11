(() => {
  'use strict';
  const choice = document.getElementById('price-intent');
  const contact = document.getElementById('pilot-contact');
  const note = document.getElementById('anonymous-price-note');
  const formType = document.getElementById('pilot-form-type');
  const exports = document.getElementById('pilot-exports');
  const reply = document.getElementById('pilot-reply');
  const readiness = document.getElementById('pilot-readiness');
  const fallback = document.getElementById('pilot-try-unsure');
  const nextStep = document.getElementById('pilot-next-step');
  const capacityNote=document.getElementById('pilot-capacity-local-note');
  const capacityKey='kit-receipt-capacity-counts-v1';
  if(capacityNote&&location.search==='?via=kit-receipt-capacity'){
    try{
      const raw=sessionStorage.getItem(capacityKey);
      sessionStorage.removeItem(capacityKey);
      const item=JSON.parse(raw||'null'),time=Date.now();
      if(item&&Number.isSafeInteger(item.time)&&item.time<=time&&time-item.time<=120000&&
        ['bank','index'].every(key=>Number.isSafeInteger(item[key])&&item[key]>=1&&item[key]<=100)){
        capacityNote.textContent=`Local count: ${item.bank} bank records and ${item.index} receipt-index records. This checks size only. Confirm the month, account, currency and independent sources yourself. The counts are not included in your answer.`;
        capacityNote.hidden=false;
      }
    }catch{ /* No saved count is required to answer. */ }
  }
  function update() {
    const anonymous = choice.value === 'no' || choice.value === 'unsure';
    const yes = choice.value === 'yes';
    contact.disabled = contact.hidden = !yes;
    note.hidden = !anonymous;
    formType.value = anonymous ? 'receipt-price-feedback-v1' : 'receipt-pilot-v1';
    if (!exports || !reply || !readiness || !fallback) return;
    const reason = {
      one:'Both independent exports are needed for this pilot.',
      neither:'Both independent exports are needed for this pilot.',
      'out-of-scope':'This close falls outside the US$29 pilot. Do not split one review merely to fit the limits.',
      unknown:'Use the private readiness checklist before sharing any contact details.'
    }[exports.value];
    const missing = yes && !!reason;
    reply.disabled = reply.hidden = !yes || exports.value !== 'both';
    readiness.hidden = !missing;
    readiness.textContent = missing
      ? reason+' You can still answer “Not sure” without leaving an email.'
      : '';
    if (nextStep) {
      nextStep.hidden = !missing;
      for (const link of nextStep.querySelectorAll('[data-exports]')) {
        link.hidden = !missing || !link.dataset.exports.split(' ').includes(exports.value);
      }
    }
    fallback.hidden = !missing;
    const send = choice.form.querySelector('[type="submit"]');
    if (send) {
      send.hidden = yes && exports.value !== 'both';
      send.textContent = yes ? 'Request a reply about the US$29 pilot'
        : anonymous ? 'Send anonymous price feedback' : 'Send my answer';
    }
  }
  choice.addEventListener('change', update);
  exports?.addEventListener('change',update);
  fallback?.addEventListener('click',()=>{
    choice.value='unsure';
    update();
    choice.focus();
  });
  choice.form.addEventListener('submit',event=>{
    if(exports&&choice.value==='yes'&&exports.value!=='both'){
      event.preventDefault();
      event.stopImmediatePropagation();
      exports.focus();
    }
  });
  window.addEventListener('pageshow', update);
  update();
  choice.form.hidden=false;
  document.getElementById('pilot-script-fallback').hidden=true;
  const nativeRetry=document.getElementById('pilot-native-retry');
  if(nativeRetry){
    nativeRetry.hidden=false;
    // Once sending has been attempted, a lost response does not prove that
    // the server failed to store it. Don't offer a second submission path.
    choice.form.addEventListener('submit',()=>{nativeRetry.hidden=true;});
  }
})();
