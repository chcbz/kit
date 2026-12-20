'use strict';
const $=id=>document.getElementById(id);
const maxArtworkBytes=25*1024*1024;
async function readArtworkBlob(file){
  const invalid=()=>Error('Choose a JPEG, PNG or WebP up to 25 MiB, or enter its dimensions.');
  if(!file.size||file.size>maxArtworkBytes)throw invalid();
  // File.type can be empty or assigned from the filename. Inspect only the prefix;
  // the browser must still decode the image successfully before we use its pixels.
  const head=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const starts=(at,signature)=>signature.every((byte,i)=>head[at+i]===byte);
  let type;
  if(starts(0,[0xff,0xd8,0xff]))type='image/jpeg';
  else if(starts(0,[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))type='image/png';
  else if(starts(0,[0x52,0x49,0x46,0x46])&&starts(8,[0x57,0x45,0x42,0x50]))type='image/webp';
  else throw invalid();
  return file.slice(0,file.size,type);
}
const targetForm=$('target-pixels-form');
const targetHandoff=$('target-handoff'),targetNoteStatus=$('target-handoff-status');
let targetNote='';
const targetSample=$('target-sample');
const targetSamplePlan={w:20,h:30,unit:'cm',ppi:300,width:2362,height:3543};
const sheetSamples=new Map([
  ['a1-photo',{w:594,h:841,unit:'mm',ppi:240,width:4000,height:6000}],
  ['a2-photo',{w:420,h:594,unit:'mm',ppi:240,width:4000,height:6000}],
  ['a2-poster-150',{w:420,h:594,unit:'mm',ppi:150,width:2480,height:3508}],
  ['a2-photo-300',{w:420,h:594,unit:'mm',ppi:300,width:4000,height:6000}],
  ['a2-cut-control',{w:420,h:594,unit:'mm',ppi:300,width:5000,height:7050}],
  ['a2-bleed-shortfall',{w:426,h:600,unit:'mm',ppi:300,width:5000,height:7050}],
]);
function isTargetFixture(w,h,unit,ppi,observed){
  for(const sheet of sheetSamples.values()){
    if(w===sheet.w&&h===sheet.h&&unit===sheet.unit&&ppi===sheet.ppi&&
       (!observed||observed.width===sheet.width&&observed.height===sheet.height))return true;
  }
  const plan=targetSamplePlan;
  if(w!==plan.w||h!==plan.h||unit!==plan.unit)return false;
  // Clearing the sample pixels leaves its planned size in the editor.
  if(ppi===plan.ppi)return !observed||observed.width===plan.width&&observed.height===plan.height;
  return ppi===200&&(!observed||observed.width===1575&&[2362,2363].includes(observed.height));
}
const targetPpi=$('target-ppi'), customTargetPpi=$('target-ppi-custom');
function syncTargetPpi(){
  const custom=targetPpi.value==='custom';
  $('target-ppi-custom-field').hidden=!custom;
  customTargetPpi.disabled=!custom;
}
targetPpi.addEventListener('change',()=>{syncTargetPpi();clearPixelTarget();});
syncTargetPpi();
function clearPixelTarget(){
  targetNote='';
  targetHandoff.hidden=true;
  targetNoteStatus.textContent='';
  $('target-result').textContent='';
  $('target-rounding').textContent='';
  $('target-rounding').hidden=true;
  $('target-observed-result').textContent='';
  $('target-observed-result').hidden=true;
  $('target-density-result').textContent='';
  $('target-density-result').hidden=true;
  $('target-layout-result').textContent='';
  $('target-layout-result').hidden=true;
}
targetForm.addEventListener('input',clearPixelTarget);
const paperSize=$('paper-size');
if(paperSize){
  const width=$('target-width'),height=$('target-height'),unit=$('target-unit'),preview=$('paper-preview');
  const refresh=()=>{
    const ppi=targetPpi.value==='custom'?customTargetPpi.valueAsNumber:Number(targetPpi.value);
    try{
      const px=PrintMath.pixelTarget(width.valueAsNumber,height.valueAsNumber,unit.value,ppi);
      preview.textContent=width.value+' × '+height.value+' '+unit.value+' at '+ppi+' PPI: minimum '+
        px.width.toLocaleString('en-US')+' × '+px.height.toLocaleString('en-US')+' px.';
    }catch(error){preview.textContent=error.message;}
  };
  const changed=()=>{clearPixelTarget();refresh();};
  paperSize.addEventListener('change',()=>{
    if(!paperSize.value){preview.textContent='';return;}
    [width.value,height.value,unit.value]=paperSize.value.split(',');
    changed();
  });
  $('paper-swap').addEventListener('click',()=>{
    [width.value,height.value]=[height.value,width.value];
    paperSize.value='';changed();
  });
  for(const input of [width,height,unit])input.addEventListener('input',()=>{
    paperSize.value='';preview.textContent='';
  });
  for(const input of [targetPpi,customTargetPpi])input.addEventListener('input',()=>{
    if(preview.textContent)refresh();
  });
  const bleed=$('paper-bleed');
  if(bleed){
    const margin=$('paper-margin'),both=$('paper-both');
    const compare=()=>{
      if(!bleed.open)return;
      const ppi=targetPpi.value==='custom'?customTargetPpi.valueAsNumber:Number(targetPpi.value);
      const w=width.valueAsNumber,h=height.valueAsNumber;
      const mm={in:25.4,cm:10,mm:1}[unit.value],extra=2*Number(margin.value);
      const raster=px=>px.width.toLocaleString('en-US')+' × '+px.height.toLocaleString('en-US')+' px';
      try{
        const trim=PrintMath.pixelTarget(w,h,unit.value,ppi);
        const x=w*mm+extra,y=h*mm+extra;
        const full=PrintMath.pixelTarget(x,y,'mm',ppi);
        const format=n=>Number(n.toFixed(6));
        both.textContent='At '+ppi+' PPI: trim ('+w+' × '+h+' '+unit.value+'): '+raster(trim)+
          '. Full artwork ('+format(x)+' × '+format(y)+' mm): '+raster(full)+'.';
      }catch(error){both.textContent=error.message;}
    };
    bleed.addEventListener('toggle',compare);
    margin.addEventListener('change',compare);
    paperSize.addEventListener('change',compare);
    $('paper-swap').addEventListener('click',compare);
    for(const input of [width,height,unit,targetPpi,customTargetPpi])input.addEventListener('input',compare);
  }
  $('paper-quick').hidden=false;
}

const targetFile=$('target-local-file'),targetStatus=$('target-local-status');
let targetRead=0;
let targetReadPending=false;
function cancelTargetRead(){
  targetRead++;
  targetReadPending=false;
  targetStatus.textContent='';
}
for(const id of ['target-observed-width','target-observed-height'])$(id).addEventListener('input',cancelTargetRead);
$('target-sample-clear').onclick=()=>{
  cancelTargetRead();
  $('target-observed-width').value=$('target-observed-height').value='';
  targetSample.hidden=true;
  clearPixelTarget();
  $('target-observed-width').focus();
};
$('target-local-artwork').hidden=false;
targetFile.addEventListener('change',async()=>{
  const file=targetFile.files[0];
  if(!file)return;
  targetFile.value='';
  const current=++targetRead,width=$('target-observed-width'),height=$('target-observed-height');
  targetReadPending=true;
  width.value=height.value='';
  clearPixelTarget();
  targetStatus.textContent='Reading dimensions locally…';
  let url;
  try{
    const artwork=await readArtworkBlob(file);
    if(current!==targetRead)return;
    const img=new Image();url=URL.createObjectURL(artwork);
    await new Promise((resolve,reject)=>{
      img.onload=resolve;
      img.onerror=()=>reject(Error('Could not read that image. Enter its pixel dimensions instead.'));
      img.src=url;
    });
    if(current!==targetRead)return;
    const w=img.naturalWidth,h=img.naturalHeight;
    if(w<1||h<1||w>1000000||h>1000000)throw Error('Image dimensions are outside the supported range.');
    width.value=w;height.value=h;
    targetSample.hidden=true;
    targetStatus.textContent='Dimensions read as displayed by this browser. Check that the lab uses the same orientation, then calculate.';
  }catch(error){
    if(current===targetRead)targetStatus.textContent=error.message;
  }finally{
    if(current===targetRead)targetReadPending=false;
    if(url)URL.revokeObjectURL(url);
  }
});
targetForm.addEventListener('submit',event=>{
  event.preventDefault();
  // While a file is being read the cleared fields do not mean "plan without an export."
  if(targetReadPending)return;
  clearPixelTarget();
  const w=$('target-width').valueAsNumber,h=$('target-height').valueAsNumber,unit=$('target-unit').value;
  const ppi=targetPpi.value==='custom'?customTargetPpi.valueAsNumber:Number(targetPpi.value);
  const actualWidth=$('target-observed-width'),actualHeight=$('target-observed-height');
  const observed=actualWidth.value&&actualHeight.value?{width:actualWidth.valueAsNumber,height:actualHeight.valueAsNumber}:undefined;
  try {
    const {minimum:{width,height},nearest,below,shortfall,axisPpi,turnMeets,fillCrop}=PrintMath.pixelRounding(w,h,unit,ppi,observed);
    const pixel=n=>n.toLocaleString('en-US');
    $('target-result').textContent=w+' × '+h+' '+unit+' at '+ppi+' PPI needs at least '+pixel(width)+' × '+pixel(height)+' px (width × height).';
    $('target-rounding').textContent='Nearest-pixel conversion: '+pixel(nearest.width)+' × '+pixel(nearest.height)+' px. '+
      (below?'At least one side rounds down. Use the minimum above if neither side can fall below the target.':'Both results agree at this size.');
    const locked=PrintMath.lockedTarget(w,h,{width,height});
    if(locked)$('target-rounding').textContent+=' If your editor locks the print ratio to '+locked.ratio+
      ', the smallest exact match meeting both minimums is '+pixel(locked.width)+' × '+pixel(locked.height)+' px.';
    $('target-rounding').hidden=false;
    const actualResult=$('target-observed-result');
    if(shortfall){
      const gaps=[shortfall.width?pixel(shortfall.width)+' px in width':'',shortfall.height?pixel(shortfall.height)+' px in height':''].filter(Boolean);
      actualResult.textContent='Exported '+pixel(observed.width)+' × '+pixel(observed.height)+' px: '+
        (gaps.length?'short by '+gaps.join(' and ')+'.':'meets both pixel minimums.');
      actualResult.hidden=false;
      const show=(value,short)=>{
        const rounded=Number(value.toFixed(2));
        if(short&&rounded>=ppi)return 'just below '+ppi+' PPI';
        if(!rounded)return 'less than 0.01 PPI';
        return rounded.toLocaleString('en-US',{maximumFractionDigits:2})+' PPI';
      };
      const density=$('target-density-result');
      density.textContent='At the entered size: '+show(axisPpi.width,shortfall.width)+' across width; '+
        show(axisPpi.height,shortfall.height)+' across height. Calculated from pixel counts, not the file’s resolution tag.';
      density.hidden=false;
      const layout=$('target-layout-result');
      if(turnMeets){
        layout.textContent='If the artwork can be turned 90°, '+pixel(observed.height)+' × '+pixel(observed.width)+
          ' px meets both minimums. The entered orientation still falls short. Confirm that the lab accepts the turn; no rotation or cropping was applied.';
      }else if(fillCrop){
        layout.textContent='The shapes differ: '+fillCrop+'. Fit the whole image with borders instead if you cannot crop it.';
      }
      layout.hidden=!layout.textContent;
    }else if(actualWidth.value||actualHeight.value){
      actualResult.textContent='Enter both exported pixel dimensions to check the file.';
      actualResult.hidden=false;
      return;
    }
    targetNote=['PRINT PIXEL CHECK — '+(!targetSample.hidden?'SAMPLE ONLY; not a checked export':shortfall?'reported export dimensions':'planning only; no export dimensions checked'),
      $('target-result').textContent,$('target-rounding').textContent,
      shortfall?actualResult.textContent:'',$('target-density-result').textContent,$('target-layout-result').textContent,
      'Pixel dimensions only. Confirm finished cut size, artwork orientation, bleed and crop instructions with the lab. Nothing was rotated or cropped.'
    ].filter(Boolean).join('\n');
    targetHandoff.hidden=false;
    if(event.isTrusted&&targetSample.hidden&&!isTargetFixture(w,h,unit,ppi,observed))emitPrintRun();
  }catch(error){$('target-result').textContent=error.message;}
});
$('target-download').onclick=()=>{
  if(!targetNote)return;
  saveText(targetNote,'print-pixel-check.txt');
  targetNoteStatus.textContent='Note download requested. Nothing was sent.';
};
const postcardPpi=$('postcard-ppi');
if(postcardPpi){
  const format=({width,height})=>[width,height].map(n=>n.toLocaleString('en-US')).join(' × ');
  const imageForm=$('postcard-image-check'),imageResult=$('postcard-image-result');
  const values=()=>{
    const ppi=Number(postcardPpi.value);
    return {ppi,metric:PrintMath.pixelTarget(10,15,'cm',ppi),inch:PrintMath.pixelTarget(4,6,'in',ppi)};
  };
  const clearImage=()=>{imageResult.textContent='';imageResult.hidden=true;};
  imageForm.addEventListener('input',clearImage);
  imageForm.addEventListener('submit',event=>{
    event.preventDefault();clearImage();
    const w=$('postcard-image-short').valueAsNumber,h=$('postcard-image-long').valueAsNumber;
    if(!imageForm.checkValidity())return;
    const {ppi,metric,inch}=values();
    const describe=({width,height})=>{
      const needed=Math.max(0,width-w),other=Math.max(0,height-h),pixel=n=>n.toLocaleString('en-US');
      if(!needed&&!other)return 'meets both pixel minimums';
      const gaps=[needed?pixel(needed)+' px on the short side':'',other?pixel(other)+' px on the long side':''].filter(Boolean);
      return 'short by '+gaps.join(' and ');
    };
    imageResult.textContent=w>h?'Enter the shorter pixel dimension first.':
      'At '+ppi+' PPI — 10 × 15 cm: '+describe(metric)+'. 4 × 6 in: '+describe(inch)+'. '+
      (w*3===h*2?'The image is 2:3.':'The image is not exactly 2:3; edge-to-edge printing would also crop it.');
    imageResult.hidden=false;
  });
  const renderPostcards=announce=>{
    const {ppi,metric,inch}=values();
    clearImage();
    $('postcard-caption').textContent='Finished size and minimum image pixels at '+ppi+' PPI';
    $('postcard-metric').textContent=format(metric);
    $('postcard-inch').textContent=format(inch);
    $('postcard-status').textContent=announce?'Minimums at '+ppi+' PPI: '+format(metric)+' px for 10 × 15 cm; '+format(inch)+' px for 4 × 6 in.':'';
  };
  postcardPpi.addEventListener('change',()=>renderPostcards(true));
  $('postcard-download').onclick=()=>{
    const {ppi,metric,inch}=values();
    saveText(['Print size comparison — '+ppi+' image PPI','Portrait width × height, before bleed.','',
      'Exact 10 × 15 cm: 100 × 150 mm; minimum '+format(metric)+' px.',
      'Exact 4 × 6 in: 101.6 × 152.4 mm; minimum '+format(inch)+' px.','',
      'Both are 2:3. Please confirm the intended finished size, bleed and required image PPI before export.',
      'These figures do not verify an exported PDF or the physical print.'].join('\n'),'print-cut-size-comparison.txt');
    $('postcard-status').textContent='Comparison note download requested. Nothing was sent.';
  };
  renderPostcards(false);
  imageForm.hidden=false;
  $('postcard-actions').hidden=false;
  $('postcard-download').hidden=false;
}
let ticket=0, guide='', guideVersion=0, last=null, previewUrl='', previewRows=[], opening=null, sampleSize=null;
let pendingImage=null;
const artworkStatus=$('artwork-file-status'),checkSizes=$('dims').querySelector('button');
function setArtworkReading(id){
  pendingImage=id;
  checkSizes.disabled=id!==null;
  artworkStatus.textContent=id===null?'':'Reading artwork dimensions locally…';
}
const fixtureDimensions=new Set(['3600x4800','2280x3000','3558x4744','3000x3000']);
function emitPrintRun(){
  document.querySelector('main[data-kit-id="print-size-check"]')?.dispatchEvent(new Event('kit:real-tool-run'));
}
function measurePrintRun(trusted,w,h,manual){
  if(!trusted || (manual&&fixtureDimensions.has(w+'x'+h)))return;
  emitPrintRun();
}
$('error').tabIndex=-1;
$('output-title').tabIndex=-1;
function clearGuideCopy(){guideVersion++;$('guide-fallback').hidden=true;$('guide-text').value='';$('status').textContent='';}
function hasPendingOpening(){
  return !!opening && (Number($('opening-width').value)!==opening.width ||
    Number($('opening-height').value)!==opening.height || $('opening-unit').value!==opening.unit);
}
function discardSampleOpening(){
  if(!opening?.sample)return;
  opening=null;$('opening-width').value='';$('opening-height').value='';$('opening-unit').value='in';
  $('custom-opening').open=false;$('opening-error').textContent='';
}
function reset(){ticket++;setArtworkReading(null); guide='';$('pair-reply').value='';$('frame-reply').value='';$('frame-reply-status').textContent='';clearGuideCopy();last=null;previewRows=[];$('error').textContent='';$('result').hidden=true;
  for(const id of ['width','height'])$(id).removeAttribute('aria-invalid');
  $('pair-reply-status').textContent='';
  $('artwork-feedback').hidden=true;
  $('framer-status').textContent='';$('framer-text').value='';$('framer-note').hidden=true;$('framer-note').open=false;
  $('framer-copy').disabled=$('framer-save').disabled=true;
  const photo=$('crop-photo');photo.hidden=true;photo.removeAttribute('src');
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}return ticket;}
$('target-use-artwork').onclick=()=>{
  if(!last||last.sample)return;
  cancelTargetRead();
  targetSample.hidden=true;
  clearPixelTarget();
  $('target-observed-width').value=last.w;
  $('target-observed-height').value=last.h;
  $('target-width').focus();
};
function cropPreview(){
  if(!last)return;
  const r=previewRows[Number($('crop-size').value)];
  $('crop-preview-title').textContent=r?'Compare crop and borders — '+r.label:'Compare crop and borders';
  $('crop-mode-toggle').textContent=$('crop-mode').value==='fit'?'Preview edge-to-edge fill':'Preview fit without cropping';
  $('crop-mode-toggle').disabled=!r;
  $('frame-reply-copy').disabled=$('frame-reply-download').disabled=!r;
  $('crop-outer').hidden=!r;
  const resolution=$('selected-frame-resolution');
  resolution.hidden=!r;
  if(!r){
    resolution.textContent='';
    $('frame-reply').value='';
    $('crop-note').textContent='Custom opening not applied. Select Preview opening to update the crop, or choose a preset frame.';
    $('frame-reply-status').textContent='Apply the edited opening before preparing a reply for it.';
    return;
  }
  const {w,h,min,sample}=last, source=$('crop-source'), retained=$('crop-retained'), fit=$('crop-mode').value==='fit';
  const fitted=PrintMath.fitInside(w,h,r);
  const describe=(ppi,passes)=>Math.floor(ppi+1e-8)+' PPI ('+(passes?'meets':'below')+' '+min+' PPI target)';
  resolution.textContent='Fill to the edges: '+describe(r.ppi,r.passes)+
    '. Fit with possible borders: '+describe(fitted.ppi,fitted.ppi+1e-8>=min)+
    '. Fit PPI applies only to the artwork, not the borders. '+PrintMath.fillRequirement(w,h,min,r);
  const reply=(sample?'SAMPLE ONLY — check your own artwork before sharing.\n\n':'')+PrintMath.buyerFrameReply(w,h,min,r);
  if($('frame-reply').value!==reply){$('frame-reply').value=reply;$('frame-reply-status').textContent='';}
  const areaW=fit?r.width:w, areaH=fit?r.height:h, scale=Math.min(340/areaW,260/areaH);
  const dims=fit?fitted:null;
  const visibleW=100*(fit?dims.width/r.width:r.keepWidth)+'%', visibleH=100*(fit?dims.height/r.height:r.keepHeight)+'%';
  source.classList.toggle('fit',fit);
  source.style.width=areaW*scale+'px';source.style.aspectRatio=areaW+' / '+areaH;
  source.style.setProperty('--image-width',visibleW);source.style.setProperty('--image-height',visibleH);
  retained.style.width=visibleW;retained.style.height=visibleH;
  if(fit){
    $('crop-note').textContent='No crop. '+PrintMath.borders(r,dims)+
      '. Artwork: '+Math.floor(dims.ppi+1e-8)+' PPI at the fitted size.';
    return;
  }
  const edge=(fraction)=>((1-fraction)*50).toFixed(2)+'%';
  $('crop-note').textContent=r.loss<1e-7?'The frame keeps the full composition.':
    'Image area cropped: '+(r.loss<0.1?'<0.1':r.loss.toFixed(1))+'%. '+(r.keepWidth<r.keepHeight?edge(r.keepWidth)+' off each side.':edge(r.keepHeight)+' off the top and bottom, each.');
}
// Compare edge-to-edge options only. Width and height are already in inches.
function renderFrameChoice(rows,fit,min){
  const choice=$('print-frame-choice-result');
  if(!choice)return;
  choice.replaceChildren();
  choice.hidden=fit;
  if(fit)return;
  let best=-1;
  rows.forEach((r,i)=>{
    if(!r.passes)return;
    const b=rows[best];
    if(!b||r.loss<b.loss-1e-7||
       (Math.abs(r.loss-b.loss)<1e-7&&r.width*r.height>b.width*b.height))best=i;
  });
  if(best<0){
    choice.textContent='No listed frame reaches '+min+' PPI edge to edge. Try a smaller custom opening or fit with borders.';
    return;
  }
  const r=rows[best],button=document.createElement('button');
  button.type='button';
  button.className='frame-preview-link';
  button.textContent='Preview '+r.label;
  button.onclick=()=>{
    const row=$('rows').querySelector('[data-preview-frame="'+best+'"]');
    if(row)row.click();
  };
  choice.append('Least crop at '+min+' PPI or higher: ',button,
    '. '+PrintMath.crop(r.loss)+'. Largest area breaks a tie.');
}
function renderSizes(){
  const {w,h,source,sample,min}=last,fit=$('crop-mode').value==='fit';
  const data=fit?PrintMath.fitReport(w,h,min,previewRows):previewRows;
  const n=data.filter(r=>r.passes).length;
  $('summary').textContent=source+' · '+w+' × '+h+' px · '+n+' of '+data.length+' sizes reach '+min+' PPI · '+(fit?'Fit without crop.':'Edge-to-edge fill.');
  renderFrameChoice(previewRows,fit,min);
  const limit=PrintMath.nativePrintLimit(w,h,min);
  $('native-print-limit').textContent='Maximum artwork size at '+min+' PPI without upscaling or crop: '+
    limit.inches.join(' × ')+' in ('+limit.centimetres.join(' × ')+' cm), width × height.';
  $('layout-column').textContent=fit?'Centered borders':'Image cropped to fit';
  const frag=document.createDocumentFragment();
  data.forEach((r,i)=>{
    const row=document.createElement('tr'),size=document.createElement('th'),button=document.createElement('button');
    size.scope='row';button.type='button';button.className='frame-preview-link';button.dataset.previewFrame=i;
    button.textContent=r.label;button.setAttribute('aria-label','Preview '+r.label);size.append(button);row.append(size);
    for(const v of [String(Math.floor(r.ppi+1e-8)),fit?r.borders:PrintMath.crop(r.loss),r.passes?'Yes':'Below']){
      const c=document.createElement('td');c.textContent=v;row.append(c);
    }
    row.lastChild.className=r.passes?'ok':'warn';frag.append(row);
  });
  $('rows').replaceChildren(frag);clearGuideCopy();
  guide=(sample?'SAMPLE ONLY — check your own artwork before sharing.\n\n':'')+PrintMath.sheet(w,h,min,data,fit);
  $('guide').textContent=guide;
  const pair=['30 × 40 cm','12 × 16 in'].map(label=>data.find(r=>r.label===label));
  $('pair-reply').value=[
    ...(sample?['SAMPLE ONLY — check your own artwork before sharing.']:[]),
    'For the '+w+' × '+h+' px file, '+(fit?'fitting the whole image':'printing edge to edge')+' without upscaling:',
    ...pair.map(r=>r.label+': '+Number(r.ppi.toFixed(2))+' PPI (approx.); '+(r.passes?'meets':'below')+' the '+min+' PPI target. '+(fit?r.borders:PrintMath.centeredCrop(w,h,r))+'.'),
    '12 × 16 in measures 30.48 × 40.64 cm. Please confirm the intended finished size before ordering.'
  ].join('\n');
  $('pair-reply-status').textContent='';
}
function render(w,h,source,sample=false) {
  const min=Number($('minimum').value), data=PrintMath.report(w,h,min);
  const pending=hasPendingOpening();
  if(opening&&!pending)data.push(PrintMath.custom(w,h,min,opening.width,opening.height,opening.unit));
  last={w,h,source,sample,min};$('width').value=w;$('height').value=h;$('sample-handoff').hidden=!sample;
  $('target-transfer').hidden=sample;
  $('artwork-feedback').hidden=sample;
  if(sample)sampleSize=[w,h];
  previewRows=data;renderSizes();$('result').hidden=false;
  const selector=$('crop-size'), selected=selector.value || '2';
  selector.replaceChildren();
  data.forEach((row,i)=>selector.add(new Option(row.label,i)));
  if(pending)selector.add(new Option('Custom opening (unapplied edit)',data.length));
  if(opening?.selectOnFirstReport&&!pending){
    opening.selectOnFirstReport=false;
    selector.value=String(data.length-1);
  }else selector.value=Number(selected)<selector.options.length?selected:'2';
  cropPreview();
  $('opening-draft-status').textContent=pending?'Custom opening omitted from the size guide until the edit is applied. Preset frames are still available.':'';
  $('opening-clear').hidden=!opening;
  $('framer-note').hidden=!opening;
  renderFramerNote();
  if(!opening)$('framer-note').open=false;
}
function renderFramerNote(){
  const pending=hasPendingOpening();
  const ready=!!(last&&opening&&!pending);
  $('framer-status').textContent='';
  $('framer-text').value=ready?(last.sample?'SAMPLE ONLY — check your own artwork before sharing.\n\n':'')+
    PrintMath.framerNote(last.w,last.h,previewRows.at(-1)):'';
  $('framer-copy').disabled=$('framer-save').disabled=!ready;
  if(last&&pending)$('framer-status').textContent='Apply the edited opening to prepare a new note.';
}
$('sample').onclick=event=>{
  const draft=pendingImage!==null||last&&!last.sample||
    (!last?.sample&&['width','height'].some(id=>$(id).value!==''))||
    opening&&!opening.sample||hasPendingOpening()||
    (!opening&&['opening-width','opening-height'].some(id=>$(id).value!==''||$(id).validity.badInput));
  if(draft||event.button!==0||event.ctrlKey||event.shiftKey||event.metaKey||event.altKey)return;
  event.preventDefault();
  reset();discardSampleOpening();$('file').value='';render(3600,4800,'Sample artwork',true);
  $('output-title').focus();
};
$('sample-choose-file').onclick=()=>$('file').click();
$('own-artwork').onclick=()=>{
  reset();discardSampleOpening();sampleSize=null;$('width').value='';$('height').value='';$('file').value='';$('width').focus();
};
$('dims').onsubmit=e=>{
  e.preventDefault();
  if(pendingImage!==null)return;
  reset();
  // Parse a copied pixel pair only when the second field is empty.
  // Leave both drafts untouched until render accepts the entire pair.
  const pair=/^([0-9,]+)\s*[xX×]\s*([0-9,]+)(?:\s*px)?$/i.exec($('width').value.trim());
  if(pair && $('height').value.trim()){
    $('width').setAttribute('aria-invalid','true');
    $('error').textContent='Two heights supplied. Clear Height to use the pasted pair, or enter only the width in the first field.';
    $('width').focus();
    return;
  }
  const checked=[];
  for(const [id,label] of [['width','Width'],['height','Height']]){
    const field=pair?$('width'):$(id), raw=pair?pair[checked.length+1]:field.value.trim();
    const px=/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(raw)?Number(raw.replaceAll(',','')):NaN;
    if(!Number.isSafeInteger(px)||px<1||px>1000000){
      field.setAttribute('aria-invalid','true');
      $('error').textContent=raw?label+' must be a whole number from 1 to 1,000,000 pixels (for example, 3,600).':'Enter '+id+' in pixels.';
      field.focus();
      return;
    }
    checked.push(px);
  }
  const [w,h]=checked;
  discardSampleOpening();$('file').value='';
  const sameSample=sampleSize?.[0]===w && sampleSize?.[1]===h;
  try{
    render(w,h,sameSample?'Sample artwork':'Entered dimensions',sameSample);
    if(e.isTrusted)$('output-title').focus();
    if(!sameSample)measurePrintRun(e.isTrusted,w,h,true);
  }catch(err){$('error').textContent=err.message;}
};
for(const id of ['width','height'])$(id).oninput=()=>{reset();$('file').value='';};
$('minimum').onchange=()=>{if(last){$('status').textContent='';render(last.w,last.h,last.source,last.sample);}};
$('crop-size').onchange=cropPreview;
$('crop-mode').onchange=()=>{if(last){renderSizes();cropPreview();}};
$('rows').onclick=event=>{
  const button=event.target.closest('button[data-preview-frame]');
  if(!last||!button||!previewRows[Number(button.dataset.previewFrame)])return;
  $('crop-size').value=button.dataset.previewFrame;
  cropPreview();$('crop-preview-title').focus();
};
$('crop-mode-toggle').onclick=()=>{
  if(!last)return;
  const mode=$('crop-mode');mode.value=mode.value==='fit'?'fill':'fit';
  renderSizes();cropPreview();
};
$('custom-frame').addEventListener('input',()=>{
  $('opening-error').textContent='';
  if(last&&opening)render(last.w,last.h,last.source,last.sample);
});
$('custom-frame').onsubmit=e=>{
  e.preventDefault();
  if(!last)return;
  const {w,h,source,sample}=last, minimum=Number($('minimum').value);
  const width=Number($('opening-width').value),height=Number($('opening-height').value),unit=$('opening-unit').value;
  try {
    PrintMath.custom(w,h,minimum,width,height,unit);
    opening={width,height,unit};$('opening-error').textContent='';$('status').textContent='';
    render(w,h,source,sample);$('crop-size').value=String(previewRows.length-1);cropPreview();
  } catch(error) { render(w,h,source,sample);$('opening-error').textContent=error.message; }
};
$('opening-clear').onclick=()=>{
  if(!last)return;
  const {w,h,source,sample}=last;
  opening=null;$('opening-error').textContent='';$('status').textContent='';
  render(w,h,source,sample);
};
$('file').onchange=e=>openArtwork(e.target.files[0],e.isTrusted);
const artworkZone=$('artwork');
function hasFiles(event){return event.dataTransfer?.types.includes('Files');}
artworkZone.addEventListener('dragover',event=>{
  if(!hasFiles(event))return;
  event.preventDefault();
  event.dataTransfer.dropEffect='copy';
  artworkZone.classList.add('drag-over');
});
artworkZone.addEventListener('dragleave',event=>{
  if(!artworkZone.contains(event.relatedTarget))artworkZone.classList.remove('drag-over');
});
artworkZone.addEventListener('drop',event=>{
  artworkZone.classList.remove('drag-over');
  if(!hasFiles(event))return;
  event.preventDefault();
  const files=event.dataTransfer.files;
  if(files.length!==1){
    artworkStatus.textContent='Drop just one image at a time. No artwork was replaced.';
    return;
  }
  openArtwork(files[0],event.isTrusted);
});
// Only handle a user paste into Width. Never read the clipboard in the background.
$('width').addEventListener('paste',event=>{
  const files=event.clipboardData?.files;
  if(!files?.length)return; // Leave text and pixel-pair pastes to the native input.
  event.preventDefault();
  if(files.length!==1){
    artworkStatus.textContent='Paste just one image at a time. No artwork was replaced.';
    return;
  }
  openArtwork(files[0],event.isTrusted,'Pasted image (clipboard copies may be resized)');
});
async function openArtwork(file,trusted,source='Your artwork'){
  if(!file)return;
  const id=reset();setArtworkReading(id);$('file').value='';let url;
  $('width').value=$('height').value='';
  const focusFromArtwork=()=>trusted&&(document.activeElement===document.body||
    document.activeElement===$('sample-choose-file')||$('artwork').contains(document.activeElement));
  try {
    const artwork=await readArtworkBlob(file);
    if(id!==ticket)return;
    const img=new Image();url=URL.createObjectURL(artwork);
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Could not read that image. Enter its pixel dimensions instead.'));img.src=url;});
    if(id!==ticket)return;
    discardSampleOpening();sampleSize=null;render(img.naturalWidth,img.naturalHeight,source);
    const photo=$('crop-photo');photo.src=url;photo.hidden=false;previewUrl=url;url=null;
    if(focusFromArtwork())$('output-title').focus();
    measurePrintRun(trusted,img.naturalWidth,img.naturalHeight,false);
  }catch(err){if(id===ticket){
    $('error').textContent=err.message;
    if(focusFromArtwork())$('error').focus();
  }}finally{if(pendingImage===id)setArtworkReading(null);if(url)URL.revokeObjectURL(url);}
}
$('copy').onclick=async()=>{
  const version=guideVersion, value=guide;
  if(!value)return;
  const field=$('guide-text');
  try{
    await navigator.clipboard.writeText(value);
    if(version!==guideVersion)return;
    $('guide-fallback').hidden=true;field.value='';$('status').textContent='Copied.';
  }catch{
    if(version!==guideVersion)return;
    field.value=value;$('guide-fallback').hidden=false;field.focus();field.select();
    $('status').textContent='Copy the selected guide manually, or download it.';
  }
};
$('framer-copy').onclick=async()=>{
  const field=$('framer-text'), value=field.value;
  if(!value||$('framer-note').hidden)return;
  try{await navigator.clipboard.writeText(value);if(field.value===value)$('framer-status').textContent='Note copied.';}
  catch{if(field.value===value){field.focus();field.select();$('framer-status').textContent='Copy the selected text manually.';}}
};
$('framer-save').onclick=()=>{
  const value=$('framer-text').value;
  if(!value||$('framer-note').hidden)return;
  saveText(value,'mat-opening-framer-note.txt');
  $('framer-status').textContent='Framer note download requested. Nothing was sent.';
};
for(const mode of ['frame','pair']){
  const field=$(mode+'-reply'), status=$(mode+'-reply-status');
  $(mode+'-reply-copy').onclick=async()=>{
    const value=field.value, version=ticket;
    if(!value||!last)return;
    try{await navigator.clipboard.writeText(value);if(ticket===version&&field.value===value)status.textContent='Buyer reply copied. Nothing was sent.';}
    catch{if(ticket===version&&field.value===value){field.focus();field.select();status.textContent='Copy the selected buyer reply manually or download it.';}}
  };
  $(mode+'-reply-download').onclick=()=>{
    if(!last||!field.value)return;
    const filename=(last.sample?'sample-':'')+(mode==='pair'?'two-sizes-':'selected-frame-')+'buyer-reply.txt';
    saveText(field.value,filename);
    status.textContent='Buyer reply download requested. Nothing was sent.';
  };
}
function saveText(value,filename){
  const url=URL.createObjectURL(new Blob([value+'\n'],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
$('save').onclick=()=>{if(guide)saveText(guide,'print-size-guide.txt');};
$('print').onclick=()=>window.print();

const example=new URLSearchParams(location.search).get('example');
const targetExample=example==='pixel-minimum'?targetSamplePlan:
  location.search==='?example='+example?sheetSamples.get(example):undefined;
if(targetExample){
  const {w,h,unit,ppi,width,height}=targetExample;
  $('target-width').value=w;$('target-height').value=h;
  $('target-unit').value=unit;targetPpi.value=ppi;syncTargetPpi();
  $('target-observed-width').value=width;$('target-observed-height').value=height;
  targetSample.hidden=false;
  targetForm.requestSubmit();
}
if(example==='inch-cm'){
  reset();$('minimum').value='300';render(3558,4744,'Sample: inch vs centimetre frames',true);
  if(location.hash==='#two-size-buyer-reply')$('two-size-buyer-reply').open=true;
}
if(example==='metric-border'){
  reset();$('minimum').value='300';render(3558,4744,'Sample: 40 × 50 cm with crop or borders',true);
  $('crop-size').value=String(previewRows.findIndex(row=>row.label==='40 × 50 cm'));cropPreview();
  if(location.hash==='#buyer-frame-reply')$('buyer-frame-reply').open=true;
}
if(example==='frame-crop'){reset();render(3600,4800,'Sample: 8 × 10 inch frame',true);}
if(example==='frame-fit'){reset();$('crop-mode').value='fit';render(3600,4800,'Sample: 8 × 10 inch frame',true);}
if(example==='square-listing'){
  reset();$('minimum').value='300';render(3000,3000,'Sample: square artwork for a listing',true);
  $('crop-size').value=String(previewRows.findIndex(row=>row.label==='10 × 10 in'));cropPreview();
}
if(location.search==='?example=frame-shortfall'){
  reset();$('minimum').value='300';$('crop-mode').value='fill';
  render(2280,3000,'Sample: 8 × 10 print',true);
  $('crop-size').value=String(previewRows.findIndex(row=>row.label==='8 × 10 in'));cropPreview();
}
if(example==='delivery-mismatch'||example==='delivery-control'){
  reset();$('minimum').value='300';$('crop-mode').value='fill';
  const wrong=example==='delivery-mismatch';
  render(3000,wrong?3000:4500,wrong?'Sample: Orbit.jpg in the wrong download slot':'Sample: Fern.jpg in the matching download slot',true);
  $('crop-size').value=String(previewRows.findIndex(row=>row.label==='8 × 12 in'));cropPreview();
}
if(example==='mat-opening'){
  reset();opening={width:19,height:24,unit:'cm',sample:true};
  $('opening-width').value=19;$('opening-height').value=24;$('opening-unit').value='cm';$('custom-opening').open=true;
  render(3600,4800,'Sample: 19 × 24 cm mat opening',true);$('crop-size').value=String(previewRows.length-1);cropPreview();
  if(location.hash==='#framer-note')$('framer-note').open=true;
}
if(location.search==='?example=a4-poster'){
  reset();opening={width:36,height:48,unit:'in',sample:true};
  $('opening-width').value=36;$('opening-height').value=48;$('opening-unit').value='in';
  $('minimum').value='150';
  render(4961,7016,'Sample: A4 raster on a 36 × 48 inch poster',true);
  $('crop-size').value=String(previewRows.length-1);cropPreview();
}
if(location.search==='?size=poster-36x48'){
  opening={width:36,height:48,unit:'in',selectOnFirstReport:true};
  $('opening-width').value=36;$('opening-height').value=48;$('opening-unit').value='in';
  $('minimum').value='150';
  $('poster-target-entry').hidden=false;
}
