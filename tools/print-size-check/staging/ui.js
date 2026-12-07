'use strict';
const $=id=>document.getElementById(id);
let ticket=0, guide='', last=null, previewUrl='', previewRows=[], opening=null;
function reset(){ticket++; guide='';last=null;previewRows=[];$('error').textContent='';$('status').textContent='';$('result').hidden=true;
  const photo=$('crop-photo');photo.hidden=true;photo.removeAttribute('src');
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}return ticket;}
function cropPreview(){
  const r=previewRows[Number($('crop-size').value)];if(!r||!last)return;
  const {w,h}=last, fit=Math.min(340/w,260/h), source=$('crop-source'), retained=$('crop-retained');
  source.style.width=w*fit+'px';source.style.aspectRatio=w+' / '+h;
  retained.style.width=100*r.keepWidth+'%';retained.style.height=100*r.keepHeight+'%';
  const edge=(fraction)=>((1-fraction)*50).toFixed(2)+'%';
  $('crop-note').textContent=r.loss<1e-7?'The frame keeps the full composition.':
    'Image area cropped: '+(r.loss<0.1?'<0.1':r.loss.toFixed(1))+'%. '+(r.keepWidth<r.keepHeight?edge(r.keepWidth)+' off each side.':edge(r.keepHeight)+' off the top and bottom, each.');
}
function render(w,h,source) {
  const min=Number($('minimum').value), data=PrintMath.report(w,h,min);
  if(opening)data.push(PrintMath.custom(w,h,min,opening.width,opening.height,opening.unit));
  const n=data.filter(r=>r.passes).length;
  last={w,h,source};$('width').value=w;$('height').value=h;
  $('summary').textContent=source+' · '+w+' × '+h+' px · '+n+' of '+data.length+' sizes reach '+min+' PPI.';
  const frag=document.createDocumentFragment();
  for(const r of data){const row=document.createElement('tr');for(const v of [r.label,String(Math.floor(r.ppi+1e-8)),PrintMath.crop(r.loss),r.passes?'Yes':'Below']){const c=document.createElement('td');c.textContent=v;row.append(c);}row.lastChild.className=r.passes?'ok':'warn';frag.append(row);}
  $('rows').replaceChildren(frag);guide=PrintMath.sheet(w,h,min,data);$('guide').textContent=guide;$('result').hidden=false;
  const selector=$('crop-size'), selected=selector.value || '2';
  selector.replaceChildren();
  data.forEach((row,i)=>selector.add(new Option(row.label,i)));
  selector.value=Number(selected)<data.length?selected:'2';previewRows=data;cropPreview();
  $('opening-clear').hidden=!opening;
}
$('sample').onclick=()=>{reset();$('file').value='';render(3600,4800,'Sample artwork');};
$('dims').onsubmit=e=>{e.preventDefault();reset();$('file').value='';try{render(Number($('width').value),Number($('height').value),'Entered dimensions');}catch(err){$('error').textContent=err.message;}};
for(const id of ['width','height'])$(id).oninput=()=>{reset();$('file').value='';};
$('minimum').onchange=()=>{if(last){$('status').textContent='';render(last.w,last.h,last.source);}};
$('crop-size').onchange=cropPreview;
$('custom-frame').onsubmit=e=>{
  e.preventDefault();
  if(!last)return;
  const {w,h,source}=last, minimum=Number($('minimum').value);
  const width=Number($('opening-width').value),height=Number($('opening-height').value),unit=$('opening-unit').value;
  try {
    PrintMath.custom(w,h,minimum,width,height,unit);
    opening={width,height,unit};$('opening-error').textContent='';$('status').textContent='';
    render(w,h,source);$('crop-size').value=String(previewRows.length-1);cropPreview();
  } catch(error) { $('opening-error').textContent=error.message; }
};
$('opening-clear').onclick=()=>{
  if(!last)return;
  const {w,h,source}=last;
  opening=null;$('opening-error').textContent='';$('status').textContent='';
  render(w,h,source);
};
$('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;const id=reset();$('file').value='';let url;
  try {
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>25*1024*1024)throw Error('Choose a JPEG, PNG or WebP up to 25 MiB, or enter its dimensions.');
    const img=new Image();url=URL.createObjectURL(file);
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Could not read that image. Enter its pixel dimensions instead.'));img.src=url;});
    if(id!==ticket)return;
    render(img.naturalWidth,img.naturalHeight,'Your artwork');
    const photo=$('crop-photo');photo.src=url;photo.hidden=false;previewUrl=url;url=null;
    window.kitUsed?.('print-size-check');
  }catch(err){if(id===ticket)$('error').textContent=err.message;}finally{if(url)URL.revokeObjectURL(url);}
};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(guide);$('status').textContent='Copied.';}catch{$('status').textContent='Copy unavailable. Select the guide text or download it.';}};
$('save').onclick=()=>{const url=URL.createObjectURL(new Blob([guide+'\n'],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='print-size-guide.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
$('print').onclick=()=>window.print();

const example=new URLSearchParams(location.search).get('example');
if(example==='inch-cm'){reset();$('minimum').value='300';render(3558,4744,'Sample: inch vs centimetre frames');}
if(example==='frame-crop'){reset();render(3600,4800,'Sample: 8 × 10 inch frame');}
if(example==='mat-opening'){
  reset();opening={width:19,height:24,unit:'cm'};
  $('opening-width').value=19;$('opening-height').value=24;$('opening-unit').value='cm';$('custom-opening').open=true;
  render(3600,4800,'Sample: 19 × 24 cm mat opening');$('crop-size').value=String(previewRows.length-1);cropPreview();
}
