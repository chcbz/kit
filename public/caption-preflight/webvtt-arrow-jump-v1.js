'use strict';
(() => {
  const el=id=>document.getElementById(id);
  const tool=globalThis.KitPack?.find(t=>t.id==='webvtt-cue-payload-arrow-review');
  const button=el('arrow-next'), field=el('f-source'), note=el('arrow-location');
  if(!tool?.reviewCsv || !button || !field || !note)return;
  let cursor=0;
  function reset(){cursor=0;note.textContent='';}
  field.addEventListener('input',reset);
  el('tool-form').addEventListener('submit',reset);
  el('tool-example').addEventListener('click',reset);
  document.querySelector('[data-kit-vtt-field]')?.addEventListener('change',reset);
  button.hidden=false;
  button.addEventListener('click',()=>{
    if(el('tool-result').hidden)return;
    const source=field.value;
    let rows;
    try{rows=tool.reviewCsv({source}).trimEnd().split(/\r?\n/).slice(1);}
    catch{note.textContent='Run the check again before locating a line.';return;}
    if(!rows.length){note.textContent='No flagged lines to select.';return;}
    const index=cursor%rows.length;
    const [,number,code]=rows[index].split(',');
    const line=Number(number);
    let start=0;
    for(let i=1;i<line;i++)start=source.indexOf('\n',start)+1;
    const offset=source.slice(start).split('\n',1)[0].indexOf('-->');
    if(offset<0){note.textContent='Run the check again.';return;}
    cursor=index+1;
    note.textContent='Line '+line+' ('+cursor+' of '+rows.length+'). '+
      (code==='possible_missing_cue_separator'?'Check for a missing blank line. Keep the timing delimiter if this starts a cue.':
      'If this is dialogue, write --&gt; for a literal arrow.');
    field.focus();
    field.setSelectionRange(start+offset,start+offset+3);
    field.scrollIntoView({block:'center'});
  });
})();
