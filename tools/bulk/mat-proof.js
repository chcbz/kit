'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const form=el('tool-form'),panel=el('mat-panel'),result=el('tool-result');
 const tool=globalThis.KitPack?.find(t=>t.id==='weighted-mat-borders');
 const canvas=el('mat-proof'),ctx=canvas?.getContext('2d');
 if(!form||!tool||!ctx||!result||!panel)return;
 const mm=n=>n.toFixed(7).replace(/\.?0+$/,'');
 function draw(){
  panel.hidden=true;
  if(result.hidden)return;
  const values=Object.fromEntries(tool.fields.map(([key])=>[key,el('f-'+key).value]));
  // Read the same exact half-micrometre positions used in the CSV.
  const rows=tool.reviewCsv(values).trim().split('\r\n').slice(1).map(r=>r.split(','));
  const [[,,left],[,,right],[,,top],[,,bottom]]=rows;
  const lower=rows[3][3];
  const [w,h,a,b,d]=['outerW','outerH','windowW','windowH','extra'].map(k=>Number(values[k]));
  const scale=Math.min(820/w,500/h),x=(960-w*scale)/2,y=370-h*scale/2;
  const shift=mm(d/2);
  const tiny=Math.min(a,b,Number(left),Number(top))*scale<1 || (d>0&&d*scale/2<1);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,960,960);
  function line(text,yy,size,weight=500){
   ctx.font=weight+' '+size+'px sans-serif';ctx.textAlign='center';ctx.fillStyle='#163744';
   ctx.fillText(text,480,yy,900);
  }
  line('Mat window · front view',48,36,700);
  line('Board '+mm(w)+' × '+mm(h)+' mm   /   Window '+mm(a)+' × '+mm(b)+' mm',91,26);
  ctx.fillStyle='#eadfc7';ctx.fillRect(x,y,w*scale,h*scale);
  ctx.fillStyle='#176c70';ctx.fillRect(x+left*scale,y+top*scale,a*scale,b*scale);
  if(d>0){
   ctx.save();ctx.setLineDash([12,8]);ctx.lineWidth=3;ctx.strokeStyle='#101827';
   ctx.strokeRect(x+left*scale,y+(h-b)*scale/2,a*scale,b*scale);ctx.restore();
  }
  line(d>0?'Opening raised '+shift+' mm · dashed outline = centered':'Opening centered vertically',669,31,700);
  line('Borders (mm): left and right '+left+'   /   top '+top+'   /   bottom '+lower,718,27);
  line('Window edges from left (mm): '+left+' and '+right,765,27);
  line('Window edges from top (mm): '+top+' and '+bottom,810,27);
  line(tiny?'Some details are smaller than a pixel. Use the numbers.':'Preview only. Do not cut or measure from this image.',871,25);
  line('kit.chcbz.net/tools/weighted-mat-borders/   ·   Not a template',925,23);
  el('mat-summary').textContent=(d>0?'The window moves up '+shift+' mm relative to the dashed centered outline.':'The window is centered.')+
   ' Window edges: '+left+' and '+right+' mm from the left; '+top+' and '+bottom+' mm from the top.'+
   (tiny?' Some differences are smaller than one preview pixel. Use the exact marks.':'');
  panel.hidden=false;
 }
 form.addEventListener('submit',draw);
 form.addEventListener('input',()=>{panel.hidden=true;});
 el('mat-download').addEventListener('click',()=>{
  if(panel.hidden||result.hidden)return;
  canvas.toBlob(blob=>{
   if(!blob){el('mat-summary').textContent='PNG unavailable. Use the window marks CSV instead.';return;}
   const a=document.createElement('a');
   a.href=URL.createObjectURL(blob);a.download='mat-front-view.png';
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  },'image/png');
 });
})();
