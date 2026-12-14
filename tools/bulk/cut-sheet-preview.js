(() => {
  'use strict';
  const form=document.getElementById('tool-form'),result=document.getElementById('tool-result');
  const tool=globalThis.KitPack?.find(t=>t.id==='rectangular-sheet-imposition');
  if(!form||!result||!tool?.plan)return;
  const preview=document.createElement('div');
  preview.id='sheet-preview';
  document.getElementById('tool-output').after(preview);
  const svg=(tag,attrs)=>{
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [name,value] of Object.entries(attrs))el.setAttribute(name,String(value));
    return el;
  };
  function draw(){
    preview.replaceChildren();
    if(result.hidden)return;
    const values=Object.fromEntries([...form.querySelectorAll('[data-field]')].map(el=>[el.dataset.field,el.value]));
    const {width,height,margin,gap,preferred,order}=tool.plan(values);
    const {cols,rows,total,itemW,itemH,label}=preferred;
    if(!total)return;
    const caption=document.createElement('p');
    preview.append(caption);
    if(total>400n){
      caption.textContent='Diagram omitted above 400 positions per sheet. The counts are still exact.';
      return;
    }
    const used=order?(order-1n)%total+1n:total;
    const title=label+' · '+(order?'last sheet':'full sheet')+': '+used+' of '+total+' positions filled.';
    caption.textContent=title+' Empty positions are outlined. Diagram only, not a cutting template.';
    // Keep SVG coordinates small: large micrometre-scale integers can clip in paint engines.
    const scale=value=>Number(value)*1000/Number(width>height?width:height);
    const diagram=svg('svg',{viewBox:'0 0 '+scale(width)+' '+scale(height),width:'100%',height:240,role:'img','aria-label':title});
    diagram.append(svg('rect',{width:scale(width),height:scale(height),fill:'#e4edef'}));
    diagram.append(svg('rect',{x:scale(margin),y:scale(margin),width:scale(width-2n*margin),height:scale(height-2n*margin),fill:'white'}));
    for(let r=0n;r<rows;r++)for(let c=0n;c<cols;c++){
      const filled=r*cols+c<used;
      diagram.append(svg('rect',{x:scale(margin+c*(itemW+gap)),y:scale(margin+r*(itemH+gap)),width:scale(itemW),height:scale(itemH),
        fill:filled?'#17665c':'white',stroke:filled?'white':'#46576a','vector-effect':'non-scaling-stroke'}));
    }
    preview.append(diagram);
  }
  form.addEventListener('submit',draw);
  form.addEventListener('input',()=>preview.replaceChildren());
  document.addEventListener('kit:example-loaded',()=>preview.replaceChildren(),true);
})();
