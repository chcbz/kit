'use strict';
(() => {
 const api=globalThis.KitPrintCollectionBrief,file=document.getElementById('collection-worksheet');
 const status=document.getElementById('collection-brief-status'),button=document.getElementById('collection-brief-continue');
 const preview=document.getElementById('collection-fit-preview'),rows=document.getElementById('collection-fit-rows');
 const review=document.getElementById('collection-brief-review'),textBox=document.getElementById('collection-brief-text');
 const fallback=document.getElementById('collection-brief-fallback');
 const overLimit=document.getElementById('collection-over-limit');
 if(!api||!file||!status||!button||!preview||!rows||!review||!textBox||!fallback||!overLimit)return;
 const download=document.getElementById('collection-fit-download');
 const totals=document.getElementById('collection-fit-totals');
 let current=0,data=null,report='';
 if(download)download.addEventListener('click',()=>{
  if(!report)return;
  const url=URL.createObjectURL(new Blob([report],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;link.download='print-size-findings.csv';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 });
 file.disabled=false;
 const paste=document.getElementById('collection-paste'),check=document.getElementById('collection-check-paste');
 function reset(){
  ++current;data=null;button.disabled=true;
  preview.hidden=true;rows.replaceChildren();report='';
  if(download)download.disabled=true;
  if(totals)totals.textContent='';
  textBox.value='';review.hidden=true;fallback.hidden=true;overLimit.hidden=true;
  status.textContent='';
 }
 const demo=document.getElementById('collection-demo');
 if(demo&&paste&&check){
  document.getElementById('collection-demo-panel').hidden=false;
  demo.addEventListener('click',()=>{
   if(file.files.length||paste.value)return;
   reset();
   const sample=[document.getElementById('collection-header').value,
    'Fern (example)\t3000\t4500\t8\t12\tin',
    'Jetty (example)\t5400\t4050\t40\t30\tcm',
    'Orbit (example)\t3000\t3000\t8\t10\tin'].join('\n');
   run(null,null,sample);
   if(preview.hidden)return;
   status.textContent='Sample only. Open your CSV or paste your own rows to replace these results.';
   const mismatch=rows.querySelector('details');
   if(mismatch)mismatch.open=true;
   preview.tabIndex=-1;
   preview.focus({preventScroll:true});
   preview.scrollIntoView({block:'start'});
  });
 }
 if(paste&&check){
  document.getElementById('collection-paste-panel').hidden=false;
  paste.addEventListener('input',()=>{
   reset();file.value='';if(demo)demo.disabled=!!paste.value;check.disabled=!paste.value.trim();
  });
  check.addEventListener('click',event=>{
   reset();file.value='';run(event,null,paste.value);
  });
 }
 file.addEventListener('change',event=>{
  reset();
  if(paste&&check){paste.value='';check.disabled=true;}
  const pick=file.files?.[0];
  if(demo)demo.disabled=!!pick;
  if(!pick){status.textContent='No worksheet selected.';return;}
  run(event,pick);
 });
 async function run(event,pick,text){
  const now=current;
  status.textContent='Reading the worksheet locally…';
  try{
   if(pick){
    if(pick.size>64003)throw Error('Use a small UTF-8 dimensions worksheet.');
    const bytes=await pick.arrayBuffer();
    if(now!==current)return;
    text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   }
   const parsed=api.summarize(text,true);
   const {count,data:brief,exampleRows,preview:findings}=parsed;
   const summary=brief?api.format(brief):count+' artworks checked locally. The US$15 pilot covers up to 10 artworks; this worksheet can’t be carried into an inquiry.';
   status.textContent=summary+(findings.length?'': ' No requested print sizes to preview.')+(brief&&exampleRows?' Remove the fictional example rows before continuing.':'');
   for(const {line,sameShape,fillAt300,margins,shortfall} of findings){
    const row=document.createElement('li');
    row.textContent=(pick?'CSV line ':event?'Selection line ':'Sample line ')+line+': '+(sameShape?'exact aspect ratio':'crop to fill, or fit with borders')+
      '; filling the print '+(fillAt300?'reaches':'falls below')+' 300 PPI.';
    if(shortfall){
     const {minW,minH,missingW,missingH}=shortfall;
     const gaps=[];
     if(missingW)gaps.push('width short by '+missingW+' px');
     if(missingH)gaps.push('height short by '+missingH+' px');
     const note=document.createElement('div');
     note.textContent='Target: at least '+minW+' × '+minH+' px before bleed; '+gaps.join(', ')+'.';
     row.append(note);
    }
    if(margins){
     const {wide,trimPx,border,unit}=margins;
     const amount=n=>n<0.001?'less than 0.001':'about '+(+n.toFixed(3));
     const details=document.createElement('details'),title=document.createElement('summary');
     title.textContent='Compare centered crop and borders (line '+line+')';
     details.append(title);
     const sides='left and right',ends='top and bottom';
     for(const message of [
      'Fill: trim '+amount(trimPx)+' px from each edge ('+(wide?sides:ends)+').',
      'Fit: leave '+amount(border)+' '+unit+' on each side ('+(wide?ends:sides)+').'
     ]){
      const note=document.createElement('div');
      note.textContent=message;details.append(note);
     }
     row.append(details);
    }
    rows.append(row);
   }
   if(findings.length&&download&&totals){
    report=api.reportCsv(parsed);
    const crop=findings.filter(f=>!f.sameShape).length,low=findings.filter(f=>!f.fillAt300).length;
    totals.textContent='Sizes checked: '+findings.length+' of '+count+'. Crop or borders: '+crop+
     '. Below 300 PPI when filling: '+low+'. Both flags can apply to one row.';
    download.disabled=false;
   }
   preview.hidden=findings.length===0;
   if(event&&brief&&!exampleRows){
    data=brief;textBox.value=summary;review.hidden=false;button.disabled=false;
   }
   // The relay receives a fixed event only; never carry the CSV or summary.
   if(event?.isTrusted&&findings.length&&!exampleRows)
    file.closest('main')?.dispatchEvent(new Event('kit:real-tool-run'));
  }catch(e){if(now===current){
   status.textContent=e.message;
   overLimit.hidden=e.code!=='COLLECTION_LIMIT';
  }}
 }
 button.addEventListener('click',()=>{
  if(!data)return;
  try{
   sessionStorage.setItem(api.key,JSON.stringify({data,time:Date.now()}));
   location.assign('/inquire/?tool=print-size-check');
  }catch{
   status.textContent='This browser cannot carry the brief automatically. You can copy the summary or use the blank inquiry.';
   fallback.hidden=false;
  }
 });
})();
