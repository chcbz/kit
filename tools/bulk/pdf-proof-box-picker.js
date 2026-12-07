'use strict';
(() => {
 const el=id=>document.getElementById(id);
 const setup=el('proof-pdf-setup'),status=el('proof-pdf-status'),run=el('tool-run'),runStatus=el('tool-status');
 if(!setup||!status)return;
 const choices=['proof','press'].map(key=>({
  key,label:key==='proof'?'Proof':'Final',file:el('pdf-'+key+'-file'),page:el('pdf-'+key+'-page'),
  button:el('pdf-'+key+'-read'),useText:el('pdf-'+key+'-use-text'),target:el('f-'+key),needsRead:false
 }));
 const max=12*1024*1024;
 let worker=null,active=null,ready=false,nextId=0,timer;
 const errors={
  file_size:'Choose a local PDF no larger than 12 MiB.',not_pdf:'That file does not start with a PDF header.',
  page_number:'That physical page is not present in the selected PDF.',
  page_scale:'Non-default PDF page scale is not supported. Use your reviewed text measurements.',
  explicit_boxes_required:'This page does not declare both TrimBox and BleedBox. Confirm the printer’s settings before comparing.',
  coordinate_range:'A box coordinate is outside the supported range.',box_order:'A page box has no positive width or height.',
  rotation:'That page has an unsupported rotation.',
  unreadable_pdf:'This PDF could not be read. It may be encrypted, damaged, or unsupported.'
 };
 function update(){
  setup.disabled=!!worker;
  for(const choice of choices){
   choice.file.disabled=!ready;choice.page.disabled=!ready;
   choice.button.disabled=!ready||!!active||!choice.file.files?.length;
   choice.useText.hidden=!choice.needsRead;
   choice.useText.disabled=!!active;
  }
 }
 // Run remains usable for feedback, but never compares text from an unconfirmed selection.
 run.form.addEventListener('submit',event=>{
  const pending=choices.filter(choice=>choice.needsRead);
  if(!active&&!pending.length)return;
  event.preventDefault();event.stopImmediatePropagation();
  runStatus.textContent='Comparison not run. '+pending.map(choice=>choice.label).join(' and ')+
   ': read the selected PDF page, or explicitly switch to existing box text.';
 },true);
 function restart(message){
  worker?.terminate();worker=null;active=null;ready=false;clearTimeout(timer);
  update();run.disabled=false;status.textContent=message+' Existing text was kept.';
 }
 function cancel(){
  if(active)restart('The pending read was cancelled. Select Enable PDF reader to start again.');
 }
 setup.addEventListener('click',()=>{
  if(worker)return;
  status.textContent='Loading the reader from Kit. No PDF is sent.';
  try{worker=new Worker('pdf-box-worker-v1.js');}
  catch{restart('The local PDF reader could not start.');return;}
  timer=setTimeout(()=>restart('The reader did not load. You can still paste box text.'),10000);
  worker.addEventListener('error',()=>restart('The local PDF reader stopped. You can still paste box text.'));
  worker.addEventListener('message',({data})=>{
   if(data.ready){ready=true;clearTimeout(timer);update();status.textContent='Local PDF reader ready. It can now continue offline.';return;}
   if(!active||data.id!==active.id)return;
   const choice=active.choice,{target,label}=choice;
   active=null;clearTimeout(timer);update();run.disabled=false;
   if(data.error){status.textContent=(errors[data.error]||errors.unreadable_pdf)+' Existing text was kept.';return;}
   choice.needsRead=false;
   target.value=data.text;
   target.dispatchEvent(new Event('input',{bubbles:true}));
   update();
   status.textContent=label+' box text filled locally. Confirm the pages, then select Run.';
  });
  update();
 });
 for(const choice of choices){
  const change=()=>{
   cancel();
   if(choice.file.files?.length)choice.needsRead=true;
   choice.target.dispatchEvent(new Event('input',{bubbles:true}));
   if(ready&&choice.needsRead)status.textContent=choice.label+' file or page changed. Read the page or explicitly use the existing box text.';
   update();
  };
  choice.page.addEventListener('input',change);
  choice.file.addEventListener('change',change);
  choice.target.addEventListener('input',cancel);
  choice.useText.addEventListener('click',()=>{
   if(active||!choice.needsRead)return;
   choice.file.value='';choice.page.value='1';choice.needsRead=false;
   choice.target.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent=choice.label+': selected PDF cleared. Using the existing box text, not that PDF.';
   update();choice.target.focus();
  });
  choice.button.addEventListener('click',async()=>{
   if(!ready||active)return;
   const file=choice.file.files?.[0],value=choice.page.value.trim();
   if(!file||file.size<8||file.size>max){status.textContent=errors.file_size;return;}
   if(!/^[1-9]\d{0,8}$/.test(value)){status.textContent='Enter a positive physical page number.';return;}
   const id=++nextId;
   choice.target.dispatchEvent(new Event('input',{bubbles:true}));
   active={choice,id};update();run.disabled=true;
   status.textContent='Reading page boxes locally…';
   const current=worker;
   timer=setTimeout(()=>restart('Reading took too long. Use the text route for this file.'),8000);
   try{
    const bytes=await file.arrayBuffer();
    if(worker===current&&active?.id===id)worker.postMessage({id,bytes,index:Number(value)},[bytes]);
   }catch{
    if(worker===current&&active?.id===id)restart('Could not read that local file.');
   }
  });
 }
 el('tool-example').addEventListener('click',()=>{
  cancel();
  for(const choice of choices){choice.needsRead=false;choice.file.value='';choice.page.value='1';}
  status.textContent='';update();
 });
 update();
})();
