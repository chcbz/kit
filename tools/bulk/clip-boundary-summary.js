'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='clip-subtitle-extract');
 const form=el('tool-form'),summary=el('clip-boundary-summary');
 if(!tool?.boundarySummary||!form||!summary)return;
 form.addEventListener('submit',()=>{
  summary.textContent='';
  if(el('tool-result').hidden||!el('tool-output').value)return;
  const input=Object.fromEntries(['src','start','end'].map(key=>[key,el('f-'+key).value]));
  const {kept,omitted,atIn,atOut}=tool.boundarySummary(input);
  summary.textContent=`Cues kept: ${kept}. Outside the clip: ${omitted}. Shortened at clip in: ${atIn}. Shortened at clip out: ${atOut}.`;
 });
})();
