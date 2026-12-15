'use strict';
(() => {
 const el=id=>document.getElementById(id),setup=el('bleed-reader-enable'),select=el('bleed-pdf-file'),
   read=el('bleed-read-pages'),status=el('bleed-reader-status'),target=el('f-capture'),run=el('tool-run');
 if(!setup||!select||!read||!status||!target||!run)return;
 const bound=setup.dataset.bound==='true';
 const intent=setup.dataset.intent==='true';
 const ticket=intent?[el('f-condition'),el('f-components')].filter(Boolean):[];
 const editedTicket=new Set();
 for(const field of ticket)field.addEventListener('input',event=>{if(event.isTrusted)editedTicket.add(field);});
 const scan=!intent;
 const boundSettings=scan?['f-first','f-minimum','f-insideMax'].map(el).filter(Boolean):[];
 const fictionalSettings=new Set();
 const markBoundExample=()=>{for(const field of boundSettings)fictionalSettings.add(field);};
 if(scan){
  // The runner can load a linked example before this deferred script executes.
  if(el('tool-clear-example')?.hidden===false)markBoundExample();
  setup.closest('main')?.addEventListener('kit:example-loaded',markBoundExample);
  for(const field of boundSettings)field.addEventListener('input',event=>{if(event.isTrusted)fictionalSettings.delete(field);});
 }
 const clearBoundExample=()=>{
  let cleared=false;
  for(const field of fictionalSettings){
   cleared ||= field.value!=='';
   field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  fictionalSettings.clear();
  return cleared;
 };
 let worker,ready=false,pending=0,nextId=0,timer;
 const reset=message=>{
  worker?.terminate();worker=null;ready=false;pending=0;clearTimeout(timer);
  setup.disabled=false;select.disabled=true;read.disabled=true;run.disabled=false;status.textContent=message;
 };
 const update=()=>{select.disabled=!ready;read.disabled=!ready||!!pending||!select.files?.length;};
 const fill=text=>{target.value=text;target.dispatchEvent(new Event('input',{bubbles:true}));};
 const cancelBoundRead=()=>{
  // A replacement can reuse the warm worker. Ignore the old reply by id.
  clearTimeout(timer);pending=0;run.disabled=false;update();
 };
 setup.addEventListener('click',()=>{
  if(worker)return;
  setup.disabled=true;status.textContent='Loading the reader from Kit. No file is sent.';
  try{worker=new Worker('/tools/pdf-proof-final-trim-bleed-review/pdf-box-worker-'+(intent?'v5':bound?'v4':'v2')+'.js');}
  catch{reset('The local reader could not start.');return;}
  const current=worker;
  timer=setTimeout(()=>reset('The reader could not be loaded. Try again online.'),10000);
  current.addEventListener('error',()=>{if(worker===current)reset('The local reader stopped.');});
  current.addEventListener('message',({data})=>{
   if(worker!==current)return;
   if(data.ready){clearTimeout(timer);ready=true;update();status.textContent='Local PDF reader ready. You can continue offline.';return;}
   if(!pending||data.id!==pending)return;
   clearTimeout(timer);pending=0;run.disabled=false;update();
   if(data.error){
    const messages={not_pdf:'That file does not have a PDF header.',page_limit:'Use a PDF with 1–150 physical pages.',intent_count:'The OutputIntents array could not be read or has more than 16 entries.',
      unreadable_pdf:'Could not read the PDF. It may be encrypted, malformed or unsupported.'};
    status.textContent=messages[data.error]||'Could not read the selected PDF.';return;
   }
   fill(data.text);status.textContent=intent?'Output intents read locally. Enter the expected condition and select Run.':
    bound?'Page boxes read locally. Confirm the first inside edge and printer limits, then select Run.':'Page boxes read locally. Set the minimum and select Run.';
  });
 });
 select.addEventListener('change',()=>{
  if(scan){
   if(pending)cancelBoundRead();
   if(select.files?.length){void readSelected();return;}
   fill('');update();status.textContent='Choose a PDF from this device.';return;
  }
  let cleared=false;
  if(select.files?.length)for(const field of ticket){
   if(!field.value||editedTicket.has(field))continue;
   field.value='';field.dispatchEvent(new Event('input',{bubbles:true}));cleared=true;
  }
  if(pending)reset('The earlier read was cancelled. Enable the reader again.');
  else status.textContent=intent?'Select Read output intents to inspect the selected PDF locally.':'Select Read page boxes to inspect the selected PDF locally.';
  if(cleared)status.textContent+=' Fictional job ticket values were cleared. Enter the values from your printer.';
  fill('');update();
 });
 async function readSelected(){
  const file=select.files?.[0];
  if(!ready||pending||!file)return;
  clearBoundExample();
  fill('');
  if(file.size<8||file.size>12*1024*1024){status.textContent='Choose a PDF that is no larger than 12 MiB.';return;}
  const id=++nextId,current=worker;
  pending=id;update();run.disabled=true;status.textContent=intent?'Reading output intents locally…':'Reading page boxes locally…';
  timer=setTimeout(()=>reset('Reading took too long. Try a smaller PDF.'),10000);
  try{
   const bytes=await file.arrayBuffer();
   if(worker===current&&pending===id)current.postMessage({id,bytes,mode:intent?'intent':bound?'bound':'scan'},[bytes]);
  }catch{if(worker===current&&pending===id)reset('Could not read the selected file.');}
 }
 read.addEventListener('click',readSelected);
 el('tool-example').addEventListener('click',()=>{
  editedTicket.clear();
  if(pending){
   if(scan){cancelBoundRead();status.textContent='Local file read cancelled. Fictional example loaded.';}
   else reset('Local file read cancelled. Fictional example loaded.');
  }
 });
 setup.disabled=false;update();
})();
