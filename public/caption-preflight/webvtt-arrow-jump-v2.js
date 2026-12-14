'use strict';
(() => {
  const el=id=>document.getElementById(id);
  const tool=globalThis.KitPack?.find(t=>t.id==='webvtt-cue-payload-arrow-review');
  const next=el('arrow-next'),prev=el('arrow-prev'),field=el('f-source'),note=el('arrow-location');
  if(!tool?.reviewCsv||!next||!prev||!field||!note)return;
  let positions=null,cursor=-1;
  function reset(){positions=null;cursor=-1;note.textContent='';}
  field.addEventListener('input',reset);
  el('tool-form').addEventListener('submit',reset);
  document.addEventListener('kit:example-loaded',reset,true);
  document.querySelector('[data-kit-vtt-field]')?.addEventListener('change',reset);

  // The input uses LF line breaks. Preserve UTF-16 indices for setSelectionRange.
  // Use the checker’s line classifications, not a second cue parser.
  function locate(source){
    const issues=new Map();
    for(const row of tool.reviewCsv({source}).trimEnd().split(/\r?\n/).slice(1)){
      const [,line,code]=row.split(',');
      issues.set(Number(line),code);
    }
    const found=[];
    let offset=0,line=0;
    for(const text of source.split('\n')){
      const code=issues.get(++line);
      if(code)for(const match of text.matchAll(/-->/g))found.push({line,code,start:offset+match.index});
      offset+=text.length+1;
    }
    return found;
  }
  function move(step){
    if(el('tool-result').hidden)return;
    try{positions??=locate(field.value);}
    catch{note.textContent='Run the check again before locating a line.';return;}
    const total=positions.length;
    if(!total){note.textContent='No flagged arrows to select.';return;}
    cursor=cursor<0?(step>0?0:total-1):(cursor+step+total)%total;
    const {line,code,start}=positions[cursor];
    note.textContent='Line '+line+' ('+(cursor+1)+' of '+total+'). '+
      (code==='possible_missing_cue_separator'?'Check for a missing blank line. Keep the timing delimiter if this starts a cue.':
       'If this is dialogue, write --&gt; for a literal arrow.');
    field.focus();
    field.setSelectionRange(start,start+3);
    field.scrollIntoView({block:'center'});
  }
  next.hidden=prev.hidden=false;
  next.addEventListener('click',()=>move(1));
  prev.addEventListener('click',()=>move(-1));
})();
