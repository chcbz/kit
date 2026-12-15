'use strict';
(()=>{
 const tool=globalThis.KitPack?.find(t=>t.id==='wcag-placeholder-alpha-contrast-readback');
 const el=id=>document.getElementById(id),form=el('tool-form'),panel=el('opacity-preview');
 if(!tool?.compareOpacity||!form||!panel)return;
 const choose=el('opacity-choose');
 if(choose){
  const ink=el('opacity-ink'),back=el('opacity-back');
  const update=()=>{el('opacity-pair').textContent=ink.value+' on '+back.value;};
  for(const field of [ink,back]){
   field.style.height='3rem';
   field.style.padding='.25rem';
   field.addEventListener('input',update);
  }
  update();
  choose.disabled=false;
  choose.addEventListener('click',()=>{
   const values={ink:ink.value,back:back.value,opacity:'100%'};
   for(const [name,value] of Object.entries(values)){
    const field=el('f-'+name);
    field.value=value;
    field.dispatchEvent(new Event('input',{bubbles:true}));
   }
   el('f-opacity').focus();
  });
 }
 const color=rgb=>'rgb('+rgb.map(n=>Math.round(255*n)).join(',')+')';
 let fixture='';
 const save=el('opacity-save');
 const rgb=channels=>channels.map(n=>Number((255*n).toFixed(10))).join(' ');
 function nativeFields(current,alternative){
  const cases=alternative?[current,alternative]:[current];
  const css=cases.map(({glyph},i)=>'#case'+i+'::placeholder{opacity:'+glyph+'}').join('\n');
  const fields=cases.map(({ratio,glyph},i)=>'<label for="case'+i+'">'+(i?'Comparison':'Current')+' · '+Number((glyph*100).toFixed(6))+'% opacity · '+ratio.toFixed(6)+':1 modeled</label><input id="case'+i+'" type="text" placeholder="Search products" autocomplete="off">').join('\n');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Placeholder opacity comparison · Kit</title>
<style>
body{font:1rem/1.5 system-ui;max-width:38rem;margin:2rem auto;padding:0 1rem;background:white;color:#172337}
label,input{display:block}input{box-sizing:border-box;width:100%;font:inherit;border:1px solid #687383;padding:.75rem;margin:.5rem 0 1.5rem;background:rgb(${rgb(current.surface)});color:rgb(${rgb(current.source.rgb)})}
input::placeholder{color:rgb(${rgb(current.source.rgb)} / ${current.source.alpha})}
${css}
</style></head><body><h1>Placeholder opacity</h1>
<p>Inspect each empty input’s ::placeholder color and opacity in DevTools. Type to hide the placeholder; clear the field to restore it.</p>
${fields}
<p>Ratios are calculated for normal text on a solid background, not measured from pixels. Check actual rendering and browser overrides separately. Keep a persistent label.</p>
</body></html>`;
 }
 save.addEventListener('click',()=>{
  if(!fixture||panel.hidden||el('tool-result').hidden)return;
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([fixture],{type:'text/html;charset=utf-8'}));
  link.href=url;link.download='placeholder-opacity.html';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 });
 const clear=()=>{fixture='';panel.hidden=true;panel.querySelectorAll('p').forEach(p=>p.textContent='');};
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
  fixture=nativeFields(current,alternative);
  panel.hidden=false;
 });
})();
