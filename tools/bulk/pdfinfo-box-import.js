'use strict';
(()=>{
 const number=/^[+-]?(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/;
 const fields={MediaBox:'media',BleedBox:'bleed',TrimBox:'trim'};
 function readPage(text){
  if(typeof text!=='string'||text.length>24000)throw Error('Paste up to 24,000 characters of pdfinfo output.');
  let page;
  const found={}, rotations=new Map();
  for(const line of text.split(/\r\n?|\n/)){
   const rotation=/^\s*Page(?:\s+(\d+))?\s+rot:\s*(0|90|180|270)\s*$/i.exec(line);
   if(rotation){
    const key=rotation[1]===undefined?'single':String(Number(rotation[1]));
    const degrees=Number(rotation[2]);
    rotations.set(key,rotations.has(key)&&rotations.get(key)!==degrees?null:degrees);
    continue;
   }
   const match=/^\s*(?:Page\s+(\d+)\s+)?(MediaBox|BleedBox|TrimBox)\s*:\s*(.*)$/.exec(line);
   if(!match)continue;
   const [,id,label,body]=match, field=fields[label], key=id??'single';
   if(id!==undefined&&(!/^\d{1,10}$/.test(id)||Number(id)<1||Number(id)>2147483647))
    throw Error('Invalid physical page number in pdfinfo output.');
   if(page!==undefined&&page!==key)throw Error('Found boxes for more than one page. Request the same page with -f and -l.');
   page=key;
   if(Object.hasOwn(found,field))throw Error('Found more than one '+label+' row. Paste one page at a time.');
   const parts=body.trim().split(/\s+/);
   if(parts.length!==4||!parts.every(v=>v.length<=40&&number.test(v)&&Math.abs(Number(v))<=10000000)||
     Number(parts[2])<=Number(parts[0])||Number(parts[3])<=Number(parts[1])){
    throw Error(label+' needs four ordered PDF-point coordinates.');
   }
   found[field]=parts.join(',');
  }
  if(Object.keys(found).length!==3)throw Error('Could not find all three boxes: MediaBox, BleedBox and TrimBox.');
  const physicalPage=page==='single'?'':String(Number(page));
  const degrees=rotations.get(physicalPage||'single');
  return {boxes:found,page:physicalPage,...(degrees!==undefined?{rotation:degrees}:{})};
 }
 const parse=text=>readPage(text).boxes;
 function commandForPage(raw){
  const page=raw.trim();
  if(!/^\d{1,10}$/.test(page)||Number(page)<1||Number(page)>2147483647)return '';
  return `pdfinfo -f ${Number(page)} -l ${Number(page)} -box "file.pdf"`;
 }
 function minimumFromMillimeters(raw){
  const parts=raw.trim().split(',').map(part=>part.trim());
  const warning='Use one non-negative mm value or four comma-separated values in L,B,R,T order, with up to six decimal places.';
  if(parts.length!==1&&parts.length!==4)throw Error(warning);
  return parts.map(part=>{
   if(part.length>24||!/^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(part))throw Error(warning);
   const [whole,fraction='']=part.split('.');
   const mm=BigInt((whole||'0')+fraction.padEnd(6,'0'));
   // 72 pt/in divided by 25.4 mm/in is exactly 360/127 pt/mm.
   const points=(mm*360n+126n)/127n;
   if(points>10000000000000n)throw Error('Minimum is above this checker’s 10,000,000 pt limit.');
   const decimals=(points%1000000n).toString().padStart(6,'0').replace(/0+$/,'');
   return (points/1000000n).toString()+(decimals?'.'+decimals:'');
  }).join(',');
 }
 // Inputs here are canonical point strings produced by edgeReview, not form text.
 function displayMillimeters(points){
  const negative=points.startsWith('-');
  const [whole,frac='']=(negative?points.slice(1):points).split('.');
  const microPt=BigInt(whole+frac.padEnd(6,'0'));
  if(!microPt)return '0 mm';
  const scaled=microPt*127n; // 1 pt = 127/360 mm
  if(scaled<360000n)return negative?'between -0.001 and 0 mm':'<0.001 mm';
  const milliMm=(scaled+180000n)/360000n;
  return '≈ '+(negative?'-':'')+(milliMm/1000n)+'.'+String(milliMm%1000n).padStart(3,'0')+' mm';
 }
 if(typeof module!=='undefined'&&module.exports){
  module.exports=parse;module.exports.readPage=readPage;module.exports.commandForPage=commandForPage;
  module.exports.minimumFromMillimeters=minimumFromMillimeters;module.exports.displayMillimeters=displayMillimeters;return;
 }
 const el=id=>document.getElementById(id);
 const mm=el('pdfinfo-minimum-mm'),apply=el('pdfinfo-apply-mm'),mmStatus=el('pdfinfo-mm-status');
 if(mm&&apply&&mmStatus){
  const minimum=el('f-minimum');
  apply.disabled=false;
  const clear=()=>{mmStatus.textContent='';mm.removeAttribute('aria-invalid');};
  mm.addEventListener('input',clear);
  minimum.addEventListener('input',clear);
  el('tool-example').addEventListener('click',clear);
  apply.addEventListener('click',()=>{
   try{
    const converted=minimumFromMillimeters(mm.value);
    minimum.value=converted;
    minimum.dispatchEvent(new Event('input',{bubbles:true}));
    mmStatus.textContent='Set minimum to '+converted+' pt. Select Run to check the page.';
   }catch(error){
    mm.setAttribute('aria-invalid','true');
    mmStatus.textContent=error.message+' The current point minimum was not changed.';
   }
  });
 }
 const page=el('pdfinfo-page'),command=el('pdfinfo-command'),commandStatus=el('pdfinfo-command-status');
 if(page&&command&&commandStatus){
  const update=()=>{
   command.value=commandForPage(page.value);
   page.setAttribute('aria-invalid',String(!command.value));
   commandStatus.textContent=command.value?'':'Enter a whole physical page number from 1 to 2147483647.';
  };
  page.addEventListener('input',update);
  document.addEventListener('DOMContentLoaded',update,{once:true});
  const openFromHash=()=>{if(location.hash==='#pdfinfo-one-page')el('pdfinfo-one-page').open=true;};
  openFromHash();
  window.addEventListener('hashchange',openFromHash);
 }
 const button=el('pdfinfo-import'), field=el('pdfinfo-output'),status=el('pdfinfo-status');
 if(!button||!field||!status)return;
 let sourcePage='';
 const coordinates=['media','bleed','trim'];
 const notice=el('pdfinfo-page-source');
 const assignPage=(value,rotation)=>{
  sourcePage=value;
  notice.textContent=value?'CSV source: physical PDF page '+value+' from the box readings.':'No physical page number attached to these coordinates.';
  if(rotation===null)notice.textContent+=' Conflicting rotation lines for this page. Confirm the orientation in your PDF viewer.';
  else if(rotation)notice.textContent+=' Reported page rotation: '+rotation+'°. The checker and CSV still use PDF-coordinate edges. Match the printer’s physical edges to those coordinates before using the result.';
 };
 for(const key of coordinates)el('f-'+key).addEventListener('input',()=>assignPage(''));
 el('tool-example').addEventListener('click',()=>assignPage(''));
 const review=el('pdf-box-review-download'),tool=globalThis.KitPack?.find(t=>t.id==='pdf-production-box-audit');
 const entries=el('pdf-box-edge-preview');
 const current=()=>Object.fromEntries([...coordinates,'minimum'].map(key=>[key,el('f-'+key).value]));
 if(entries&&tool?.edgeReview)el('tool-form').addEventListener('submit',()=>{
  entries.replaceChildren();
  if(el('tool-result').hidden)return;
  for(const {edge,clearance,minimum,shortfall,pastMedia,pastBleed} of tool.edgeReview(current())){
   const row=document.createElement('li'),label=document.createElement('strong');
   label.textContent=edge+': ';
   const reasons=[];
   if(shortfall!=='0')reasons.push(shortfall+' pt below minimum ('+displayMillimeters(shortfall)+')');
   if(pastMedia!=='0')reasons.push('BleedBox extends '+pastMedia+' pt past MediaBox');
   if(pastBleed!=='0')reasons.push('TrimBox extends '+pastBleed+' pt past BleedBox');
   row.append(label,clearance+' pt clearance ('+displayMillimeters(clearance)+') / '+minimum+' pt required ('+displayMillimeters(minimum)+'). '+(reasons.length?'Review: '+reasons.join('; ')+'.':'Meets entered limits.'));
   entries.append(row);
  }
 });
 if(review&&tool?.reviewCsv){
  review.hidden=false;
  review.addEventListener('click',()=>{
   if(el('tool-result').hidden||!el('tool-output').value)return;
   try{
    const report=tool.reviewCsv({...current(),sourcePage}),a=document.createElement('a');
    const url=URL.createObjectURL(new Blob([report],{type:'text/csv;charset=utf-8'}));
    a.href=url;a.download=sourcePage?'pdf-page-'+sourcePage+'-box-edge-review.csv':'pdf-page-box-edge-review.csv';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    el('tool-status').textContent='Edge review CSV download requested. No PDF was created or edited.';
   }catch{
    el('tool-status').textContent='Could not export the edge review. Check the boxes and select Run again.';
   }
  });
 }
 button.disabled=false;
 const sample=el('pdfinfo-demo');
 if(sample){
  sample.disabled=false;
  sample.addEventListener('click',()=>{
   field.value='Page    1 MediaBox: 0.00 0.00 441.00 666.00\nPage    1 BleedBox: 0.00 0.00 441.00 664.00\nPage    1 TrimBox: 0.00 9.00 432.00 657.00';
   const minimum=el('f-minimum');
   if(!minimum.value.trim()){
    minimum.value=minimum.dataset.guideValue;
    minimum.dispatchEvent(new Event('input',{bubbles:true}));
   }
   status.textContent='Fictional box text loaded. Select Fill box coordinates and then Run. The top edge has 7 pt of bleed.';
  });
 }
 button.addEventListener('click',()=>{
  try{
   const {boxes,page,rotation}=readPage(field.value);
   for(const [key,value] of Object.entries(boxes)){
    const node=el('f-'+key);
    node.value=value;
    node.dispatchEvent(new Event('input',{bubbles:true}));
   }
   assignPage(page,rotation);
   status.textContent='Three boxes loaded. Confirm orientation and minimum bleed, then select Run.';
  }catch(error){
   el('f-media').dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent=error.message+' Box inputs were not changed.';
  }
 });
})();
