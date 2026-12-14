(() => {
  'use strict';
  const el=id=>document.getElementById(id);
  const tool=globalThis.KitPack?.find(t=>t.id==='annotation-text-position-selection-readback');
  const form=el('tool-form'),source=el('f-source'),start=el('f-start'),end=el('f-end');
  const use=el('position-use'),highlight=el('position-highlight'),json=el('position-json'),box=el('position-result');
  if(!tool?.selection||!use||!highlight)return;
  const status=el('position-quote-status'),quote=el('f-quote');
  let snapshot;
  function reset(){snapshot=null;status.hidden=true;status.textContent='';box.hidden=true;json.value='';}
  form.addEventListener('input',reset);
  document.addEventListener('kit:example-loaded',reset,true);
  use.disabled=false;
  use.addEventListener('click',()=>{
    try{
      const offsets=tool.offsets(source.value,source.selectionStart,source.selectionEnd);
      for(const [field,value] of [[start,offsets.start],[end,offsets.end]]){
        field.value=String(value);field.dispatchEvent(new Event('input',{bubbles:true}));
      }
      form.requestSubmit(el('tool-run'));
      if(!box.hidden)box.scrollIntoView({block:'nearest'});
    }catch(e){el('tool-status').textContent=e.message;}
  });
  form.addEventListener('submit',()=>{
    reset();
    if(el('tool-result').hidden)return;
    snapshot=tool.selection({source:source.value,start:start.value,end:end.value});
    if(quote.value){
      status.textContent=tool.compareQuote(source.value,snapshot.from,snapshot.to,quote.value);
      status.hidden=false;
    }
    json.value=JSON.stringify({type:'TextPositionSelector',start:snapshot.i,end:snapshot.j});
    box.hidden=false;
  });
  highlight.addEventListener('click',()=>{
    if(!snapshot||el('tool-result').hidden)return;
    source.focus();source.setSelectionRange(snapshot.from,snapshot.to);
    source.scrollIntoView({block:'center'});
  });
})();
