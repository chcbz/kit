'use strict';
(()=>{
 const el=id=>document.getElementById(id),setup=el('label-pdf-enable'),file=el('label-pdf-file'),
 status=el('label-pdf-status'),target=el('f-inventory'),run=el('tool-run');
 let worker,ready=false,id=0,pending=null,timer;
 const controls=()=>{setup.disabled=!!worker;file.disabled=!ready;run.disabled=!!pending;};
 function fill(text){target.value=text;target.dispatchEvent(new Event('input',{bubbles:true}));}
 function stop(message){
  worker?.terminate();worker=undefined;ready=false;pending=null;clearTimeout(timer);controls();status.textContent=message;
 }
 setup.addEventListener('click',()=>{
  if(worker)return;
  try{worker=new Worker('pdf-page-label-worker-v1.js');}catch{stop('Could not start the local PDF reader.');return;}
  const mine=worker;
  controls();status.textContent='Loading the reader from Kit. Your file is not sent.';
  timer=setTimeout(()=>stop('Could not load the reader. Try again online.'),12000);
  mine.addEventListener('error',()=>{if(worker===mine)stop('The local PDF reader stopped.');});
  mine.addEventListener('message',({data})=>{
   if(worker!==mine)return;
   if(data.ready){clearTimeout(timer);ready=true;controls();status.textContent='PDF reader ready. You can continue offline.';return;}
   if(pending!==data.id)return;
   pending=null;clearTimeout(timer);controls();
   if(data.error){status.textContent=data.error;return;}
   fill(data.text);status.textContent='Navigation labels read locally. Select Run to review and download.';
  });
 });
 file.addEventListener('change',async()=>{
  const f=file.files?.[0];file.value='';
  if(!f||!ready)return;
  if(pending){stop('Read cancelled. Enable the reader again to choose a different document.');fill('');return;}
  fill('');
  if(f.size<8||f.size>12*1024*1024){status.textContent='Choose a PDF up to 12 MiB.';return;}
  const mine=worker,t=++id;
  pending=t;controls();status.textContent='Reading navigation labels locally…';
  timer=setTimeout(()=>stop('Reading took too long. Try a smaller PDF.'),12000);
  try{
   const bytes=await f.arrayBuffer();
   if(worker===mine&&pending===t)mine.postMessage({id:t,bytes},[bytes]);
  }catch{if(worker===mine&&pending===t)stop('Could not read the selected file.');}
 });
 el('tool-example').addEventListener('click',()=>{
  if(pending)stop('PDF read cancelled. The example is now loaded.');else status.textContent='';
 });
})();
