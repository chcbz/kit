'use strict';
(()=>{
 // Validate first: a whitespace edit that splits a number is not a valid format change.
 function compareSource(original,copy,validate){
   validate(original);validate(copy);
   // Both inputs are bounded strict JSON. Yield raw strings (including escapes),
   // punctuation and contiguous literal/number tokens without decoding any value.
   function tokens(s){return s.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^"{}\[\],: \r\n\t]+/g);}
   const left=tokens(original),right=tokens(copy);
   for(let n=1;;n++){
     const a=left.next().value,b=right.next().value;
     if(!a&&!b)return null;
     if(a?.[0]!==b?.[0])return {token:n,original:(a?.index??original.length)+1,copy:(b?.index??copy.length)+1};
   }
 }
 if(typeof document==='undefined'){module.exports=compareSource;return;}
 const el=id=>document.getElementById(id);
 const form=el('tool-form'),input=el('f-doc'),result=el('tool-result');
 const group=el('json-locate'),select=el('json-duplicate-position'),button=el('json-locate-button');
 const tool=globalThis.KitPack?.find(x=>x.id==='json-i-json-duplicate-member-review');
 if(!form||!input||!result||!group||!select||!button||!tool)return;
 let positions=[],snapshot='';
 const copy=el('json-formatted-copy'),status=el('json-compare-status');
 function resetCopy(){copy.value='';status.textContent='';}
 input.addEventListener('input',resetCopy);
 copy.addEventListener('input',()=>{status.textContent='';});
 el('json-compare').addEventListener('click',()=>{
   if(result.hidden||input.value!==snapshot){status.textContent='Run the original source again first.';return;}
   if(!copy.value.trim()){status.textContent='Paste the formatted JSON first.';return;}
   try{
     const hit=compareSource(snapshot,copy.value,s=>tool.nfcPairs(s));
     status.textContent=hit?'First changed token: '+hit.token+'. Original starts at character '+hit.original+'; formatted copy at character '+hit.copy+'.':
       'All JSON tokens match in order. Only whitespace outside strings may differ.';
   }catch{status.textContent='Cannot compare. Check the formatted copy for valid JSON, at most 50,000 UTF-16 units and depth 70.';}
 });
 form.addEventListener('submit',()=>{
  if(el('tool-run').disabled)return;
  group.hidden=true;positions=[];snapshot='';
  if(result.hidden)return;
  resetCopy();snapshot=input.value;
  positions=tool.duplicatePositions(snapshot).slice(0,80);
  const pairs=tool.nfcPairs(snapshot);
  el('json-nfc-result').textContent=pairs.length
   ? 'Separate NFC check: '+pairs.length+' distinct spelling(s) would collide. First and later opening quotes (1-based UTF-16): '+pairs.slice(0,80).map(p=>[p.first+1,p.start+1].join(' / ')).join('; ')+(pairs.length>80?' (first 80 shown).':'.')
   : 'Separate NFC check: no additional collisions.';
  if(!positions.length)return;
  select.replaceChildren(...positions.map(({line,column},i)=>new Option('Line '+line+', column '+column,String(i))));
  group.hidden=false;
 });
 button.addEventListener('click',()=>{
  const selected=positions[Number(select.value)];
  if(!selected||group.hidden||result.hidden||snapshot!==input.value)return;
  input.focus();input.setSelectionRange(selected.start,selected.end);
  el('tool-status').textContent='Selected the repeated key at line '+selected.line+', column '+selected.column+'. Source unchanged.';
 });
})();
