'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const picker=el('questionnaire-capture-files'), status=el('questionnaire-capture-status'), editor=el('f-files');
  if(!picker||!status||!editor)return;
  const clearSelectionStatus=()=>{
    editor.setCustomValidity('');
    status.textContent='';
  };
  editor.addEventListener('input',clearSelectionStatus);
  picker.addEventListener('change',()=>{
    const names=Array.from(picker.files||[],file=>file.name);
    picker.value='';
    if(!names.length)return;
    const value=names.join('\n');
    if(names.length>600||value.length>80000||names.some(x=>/[\x00-\x1f\x7f]/.test(x))){
      editor.dispatchEvent(new Event('input',{bubbles:true}));
      editor.setCustomValidity('Choose a valid replacement or edit the names list before running.');
      status.textContent='Cannot open that list: choose up to 600 names and 80,000 characters without control characters. The previous names were kept as a draft; choose another set or edit the list before running.';
      return;
    }
    editor.value=value;
    editor.dispatchEvent(new Event('input',{bubbles:true}));
    status.textContent=`Loaded ${names.length} file names locally. Check the expected state count, then run the review.`;
  });
  for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',clearSelectionStatus);
  picker.disabled=false;
})();
