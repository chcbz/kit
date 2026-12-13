'use strict';
(()=>{
 const tool=globalThis.KitPack?.find(t=>t.id==='wcag-placeholder-alpha-contrast-readback');
 const el=id=>document.getElementById(id),form=el('tool-form'),panel=el('opacity-preview');
 if(!tool?.compareOpacity||!form||!panel)return;
 const color=rgb=>'rgb('+rgb.map(n=>Math.round(255*n)).join(',')+')';
 const clear=()=>{panel.hidden=true;panel.querySelectorAll('p').forEach(p=>p.textContent='');};
 form.addEventListener('input',clear);
 form.addEventListener('submit',()=>{
  clear();
  if(el('tool-result').hidden||!el('tool-output').value)return;
  const input=Object.fromEntries(['ink','back','opacity'].map(k=>[k,el('f-'+k).value]));
  const {current,alternative}=tool.compareOpacity(input);
  for(const [id,caseData] of [['current',current],['alternative',alternative]]){
   const box=el('opacity-'+id);
   box.hidden=!caseData;
   if(!caseData)continue;
   const {glyph,ratio,blended,surface}=caseData;
   const label=id==='current'?'Current':ratio>=4.5?'First passing whole percent':'Full opacity';
   box.querySelector('p').textContent=label+' · '+Number((glyph*100).toFixed(6))+'% · '+ratio.toFixed(6)+':1 · '+(ratio>=4.5?'Meets':'Below')+' 4.5:1';
   box.querySelector('rect').setAttribute('fill',color(surface));
   box.querySelector('text').setAttribute('fill',color(blended));
  }
  panel.hidden=false;
 });
})();
