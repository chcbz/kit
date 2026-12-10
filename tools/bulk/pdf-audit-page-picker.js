'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const setup=el('audit-pdf-enable'),file=el('audit-pdf-file'),page=el('audit-pdf-page'),read=el('audit-pdf-read');
 const status=el('audit-pdf-status'),run=el('tool-run'),paste=el('pdfinfo-import'),text=el('pdfinfo-output');
 const fallback=el('audit-pdf-use-draft'),form=el('tool-form'),example=el('tool-example');
 if(!setup||!paste||!fallback)return;
 const workerUrl='/tools/pdf-proof-final-trim-bleed-review/pdf-box-worker-v3.js';
 const openFromHash=()=>{if(location.hash==='#local-audit-pdf')el('local-audit-pdf').open=true;};
 openFromHash();
 window.addEventListener('hashchange',openFromHash);
 let worker,ready=false,active,timer,sequence=0,selectionPending=false;
 const errors={page_number:'That physical page is not present.',page_scale:'This page has a non-default UserUnit.',
  explicit_boxes_required:'This page does not declare both TrimBox and BleedBox.',
  not_pdf:'That file does not start with a PDF header.',
  unreadable_pdf:'Could not read this PDF. It may be encrypted, damaged or unsupported.'};
 function controls(){
  setup.disabled=!!worker;
  file.disabled=page.disabled=!ready;
  read.disabled=!ready||!!active||!file.files.length;
  fallback.hidden=!selectionPending;
 }
 function stop(message){
  worker?.terminate();worker=undefined;ready=false;active=undefined;clearTimeout(timer);
  run.disabled=false;controls();status.textContent=message+' Existing box inputs were kept.';
 }
 function cancel(){if(active)stop('Pending read cancelled. Enable the reader again to continue.');}
 function abandonSelection(message){
  cancel();selectionPending=false;file.value='';controls();status.textContent=message;
 }
 // The shared runner may re-enable Run when a draft field changes.
 // Stop stale results and run events at the form boundary, including Enter.
 form.addEventListener('submit',event=>{
  if(!selectionPending)return;
  event.preventDefault();event.stopImmediatePropagation();
  el('local-audit-pdf').open=true;
  el('tool-status').textContent='Read the selected PDF page successfully, or choose Use existing box inputs instead.';
 },true);
 fallback.addEventListener('click',()=>{
  abandonSelection('PDF selection cleared. Run will check the existing box inputs, not the rejected PDF.');
  el('tool-status').textContent='Existing box inputs selected. No PDF was read.';
  run.focus();
 });
 setup.addEventListener('click',()=>{
  try{worker=new Worker(workerUrl);}
  catch{stop('Could not start the reader.');return;}
  const own=worker;
  controls();status.textContent='Loading the reader from Kit. No PDF is sent.';
  timer=setTimeout(()=>stop('Could not load the reader.'),10000);
  worker.addEventListener('error',()=>{if(worker===own)stop('The local reader stopped.');});
  worker.addEventListener('message',({data})=>{
   if(worker!==own)return;
   if(data.ready){clearTimeout(timer);ready=true;controls();status.textContent='Reader ready. You can now continue offline.';return;}
   if(active!==data.id)return;
   active=undefined;clearTimeout(timer);controls();run.disabled=false;
   if(data.error){status.textContent=(errors[data.error]||'Unsupported PDF page geometry.')+' Existing box inputs were kept.';return;}
   text.value=data.text;paste.click();
   const imported=el('pdfinfo-status').textContent;
   const loaded=imported.startsWith('Three boxes loaded.');
   if(loaded){selectionPending=false;controls();}
   status.textContent=loaded?'Page boxes read locally. Confirm edge orientation and minimum, then select Run.':imported;
  });
 });
 for(const input of [file,page])input.addEventListener(input===file?'change':'input',()=>{
  cancel();el('f-media').dispatchEvent(new Event('input',{bubbles:true}));
  if(file.files.length)selectionPending=true;
  controls();if(ready&&selectionPending)status.textContent='Selection changed. Read the selected page before comparing it.';
 });
 for(const key of ['media','bleed','trim','minimum'])el('f-'+key).addEventListener('input',cancel);
 example.addEventListener('click',()=>{
  if(selectionPending)abandonSelection('Fictional example selected. No PDF was read.');
 });
 paste.addEventListener('click',event=>{
  if(event.isTrusted&&selectionPending&&el('pdfinfo-status').textContent.startsWith('Three boxes loaded.'))
   abandonSelection('Pasted box coordinates selected. No PDF was read.');
 });
 read.addEventListener('click',async()=>{
  if(!ready||active)return;
  const selected=file.files[0],n=page.value.trim();
  if(selected){selectionPending=true;controls();}
  if(!selected||selected.size<8||selected.size>12*1024*1024){status.textContent='Choose a local PDF up to 12 MiB.';return;}
  if(!/^[1-9]\d{0,8}$/.test(n)){status.textContent='Enter a positive physical page number.';return;}
  el('f-media').dispatchEvent(new Event('input',{bubbles:true}));
  const id=++sequence,own=worker;
  active=id;controls();run.disabled=true;status.textContent='Reading page boxes on this device…';
  timer=setTimeout(()=>stop('The read timed out. Try reviewed box text instead.'),8000);
  try{
   const bytes=await selected.arrayBuffer();
   if(worker===own&&active===id)worker.postMessage({id,bytes,index:Number(n),mode:'audit'},[bytes]);
  }catch{if(worker===own&&active===id)stop('Could not read that file.');}
 });
 controls();

 const compare=el('audit-fixture-compare');
 if(compare){
  const scene=el('audit-fixture-status');
  compare.disabled=false;
  compare.addEventListener('click',async()=>{
   compare.disabled=true;scene.textContent='Checking two fictional PDFs. Your inputs are not used.';
   let demoWorker,timer;
   try{
    const samples=globalThis.KitAuditBoxFixtures;
    if(!Array.isArray(samples)||samples.length!==2)throw Error('Samples unavailable');
    const files=samples.map(base64=>Uint8Array.from(atob(base64),c=>c.charCodeAt(0)).buffer);
    const proof=await new Promise((resolve,reject)=>{
     demoWorker=new Worker(workerUrl);
     const replies=new Map();let started=false;
     timer=setTimeout(()=>reject(Error('Demo timed out')),10000);
     demoWorker.addEventListener('error',()=>reject(Error('Demo could not start')));
     demoWorker.addEventListener('message',({data})=>{
      if(data.ready&&!started){
       started=true;
       files.forEach((bytes,id)=>demoWorker.postMessage({id,bytes,index:1,mode:'audit'},[bytes]));
      }else if(started&&(data.id===0||data.id===1)){
       replies.set(data.id,data);
       if(replies.size===2)resolve(replies);
      }
     });
    });
    if(proof.get(0).error!=='explicit_boxes_required'||!/^Page 1 BleedBox:/m.test(proof.get(1).text??'')||!/^Page 1 TrimBox:/m.test(proof.get(1).text??''))throw Error('Unexpected sample results');
    scene.textContent='Paged.js reproduction: missing explicit TrimBox and BleedBox declarations. Declared-box control: both declarations found. Your inputs were not changed.';
   }catch{scene.textContent='Could not compare the examples here. Download them and use the local reader above after it loads.';}
   finally{clearTimeout(timer);demoWorker?.terminate();compare.disabled=false;}
  });
 }
})();
