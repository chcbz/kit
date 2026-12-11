'use strict';
(() => {
  const form=document.getElementById('tool-form');
  const panel=document.getElementById('tool-result');
  const output=document.getElementById('tool-output');
  // Observe the bubbled submit after the shared runner has rendered its result.
  form.parentElement.addEventListener('submit',event=>{
    if(event.target!==form||!event.isTrusted||panel.hidden)return;
    output.focus({preventScroll:true});
    const {top,bottom}=panel.getBoundingClientRect();
    if(top<0||bottom>window.innerHeight)panel.scrollIntoView({block:'start',behavior:'instant'});
  });
})();
