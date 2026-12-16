'use strict';
(()=>{
 function tokens(s){return s.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^"{}\[\],: \r\n\t]+/g);}
 // Limit expansion separately from the validated source. No object round trip:
 // the only new text is indentation, line breaks and spaces after colons.
 function preview(source,validate){
   validate(source);
   let depth=0,last='',out='';
   for(const [word] of tokens(source)){
     const close=word==='}'||word===']',afterOpen=last==='{'||last==='[';
     if(close)depth--;
     if((close&&!afterOpen)||(!close&&afterOpen)||last===',')out+='\n'+'  '.repeat(depth);
     if(last===':')out+=' ';
     out+=word;
     if(out.length>50000)throw new RangeError('Indented output exceeds 50,000 UTF-16 units.');
     if(word==='{'||word==='[')depth++;
     last=word;
   }
   if(compareSource(source,out,validate))throw Error('Token mismatch.');
   return out;
 }
 // Validate first: a whitespace edit that splits a number is not a valid format change.
 function compareSource(original,copy,validate){
   validate(original);validate(copy);
   // Both inputs are bounded strict JSON. Yield raw strings (including escapes),
   // punctuation and contiguous literal/number tokens without decoding any value.
   const left=tokens(original),right=tokens(copy);
   for(let n=1;;n++){
     const a=left.next().value,b=right.next().value;
     if(!a&&!b)return null;
     if(a?.[0]!==b?.[0])return {token:n,original:(a?.index??original.length)+1,copy:(b?.index??copy.length)+1};
   }
 }
 if(typeof document==='undefined'){module.exports=compareSource;module.exports.preview=preview;return;}
 const el=id=>document.getElementById(id);
 const form=el('tool-form'),input=el('f-doc'),result=el('tool-result');
 const group=el('json-locate'),select=el('json-duplicate-position'),button=el('json-locate-button');
 const original=el('json-first-button'),pair=el('json-pair');
 const tool=globalThis.KitPack?.find(x=>x.id==='json-i-json-duplicate-member-review');
 if(!form||!input||!result||!group||!select||!button||!tool)return;
 let positions=[],snapshot='';
 const copy=el('json-formatted-copy'),status=el('json-compare-status');
 const panel=el('json-preview'),output=el('json-preview-output'),note=el('json-preview-note');
 function clearPreview(){output.value='';note.textContent='';output.hidden=true;panel.open=false;}
 panel.addEventListener('toggle',()=>{
   if(!panel.open||result.hidden||input.value!==snapshot)return;
   try{
     output.value=preview(snapshot,s=>tool.nfcPairs(s));
     output.hidden=false;
     note.textContent='All tokens match. This indented view is not the original file. Use the original for hashes and source positions.';
   }catch(error){
     output.value='';output.hidden=true;
     note.textContent=error instanceof RangeError?'Indented output exceeds 50,000 UTF-16 units. The original is unchanged.':'Cannot generate a verified preview. Run the original again.';
   }
 });
 function resetCopy(){clearPreview();copy.value='';status.textContent='';}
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
  describePair();
  group.hidden=false;
 });
 function describePair(){
  const item=positions[Number(select.value)];
  if(!item)return;
  const where=key=>'line '+key.line+', column '+key.column;
  pair.textContent='First: '+where(item.first)+'. Repeat: '+where(item)+'.';
 }
 select.addEventListener('change',describePair);
 function locate(first){
  const item=positions[Number(select.value)];
  if(!item||group.hidden||result.hidden||snapshot!==input.value)return;
  const selected=first?item.first:item;
  input.focus();input.setSelectionRange(selected.start,selected.end);
  el('tool-status').textContent='Selected the '+(first?'first':'repeated')+' key at line '+selected.line+', column '+selected.column+'. Source unchanged.';
 }
 original.addEventListener('click',()=>locate(true));
 button.addEventListener('click',()=>locate(false));
})();
