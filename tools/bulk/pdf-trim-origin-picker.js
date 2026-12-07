'use strict';
(() => {
 const el=id=>document.getElementById(id),
   setup=el('trim-pdf-enable'),file=el('trim-pdf-file'),read=el('trim-pdf-read'),
   status=el('trim-pdf-status'),target=el('f-inventory');
 if(!setup||!file||!read||!status||!target)return;
 let worker,ready=false,pending=0,timer,sequence=0,writing=false,requiresRead=false;
 const controls=()=>{setup.disabled=!!worker;file.disabled=!ready;read.disabled=!ready||!!pending||!file.files.length;};
 const fill=text=>{
  writing=true;target.value=text;target.dispatchEvent(new Event('input',{bubbles:true}));writing=false;
 };
 const stop=message=>{
  worker?.terminate();worker=undefined;ready=false;pending=0;clearTimeout(timer);controls();status.textContent=message;
 };
 const cancel=()=>{if(pending)stop('PDF read cancelled. Enable the reader again to continue.');};
 setup.addEventListener('click',()=>{
  if(worker)return;
  try{worker=new Worker('pdf-trim-origin-worker-v1.js');}
  catch{stop('Could not start the local reader.');return;}
  const mine=worker;
  controls();status.textContent='Loading the reader from Kit. Your PDF is not sent.';
  timer=setTimeout(()=>stop('Local reader could not load. Try again online or paste reviewed box readings.'),10000);
  mine.addEventListener('error',()=>{if(worker===mine)stop('The local reader stopped.');});
  mine.addEventListener('message',({data})=>{
   if(worker!==mine)return;
   if(data.ready){clearTimeout(timer);ready=true;controls();status.textContent='PDF reader ready. You can continue offline.';return;}
   if(!pending||pending!==data.id)return;
   pending=0;clearTimeout(timer);controls();
   if(data.error){
    status.textContent={file_size:'Choose a PDF up to 12 MiB.',not_pdf:'This file does not have a PDF header.',
     page_limit:'Use a PDF with 2 to 150 physical pages.',unreadable_pdf:'Could not read the PDF. It may be encrypted or unsupported.'}[data.error];
    return;
   }
   requiresRead=false;fill(data.text);status.textContent='Page-box readings loaded locally. Choose a physical reference page, then Run.';
  });
 });
 file.addEventListener('change',()=>{
  cancel();requiresRead=!!file.files.length;fill('');controls();
  if(ready)status.textContent='PDF selected. Read its boxes before running the check.';
 });
 const switchSource=()=>{requiresRead=false;cancel();};
 el('trim-origin-file').addEventListener('change',event=>{if(event.target.files.length)switchSource();},{capture:true});
 target.addEventListener('input',()=>{if(!writing)switchSource();});
 el('tool-example').addEventListener('click',switchSource);
 el('tool-form').addEventListener('submit',event=>{
  if(!requiresRead)return;
  event.preventDefault();event.stopImmediatePropagation();
  status.textContent='Read the selected PDF successfully before running, or use the TSV inputs instead.';
 },{capture:true});
 read.addEventListener('click',async()=>{
  const pdf=file.files[0];
  if(!ready||!pdf||pending)return;
  if(el('tool-run').disabled){status.textContent='Wait for the current TSV import to finish, then read the PDF.';return;}
  requiresRead=true;fill('');
  if(pdf.size<8||pdf.size>12*1024*1024){status.textContent='Choose a PDF up to 12 MiB.';return;}
  const mine=worker,id=++sequence;
  pending=id;controls();status.textContent='Reading PDF boxes on this device…';
  timer=setTimeout(()=>stop('Reading took too long. Use a smaller PDF or paste reviewed box readings.'),10000);
  try{
   const bytes=await pdf.arrayBuffer();
   if(worker===mine&&pending===id)mine.postMessage({id,bytes},[bytes]);
  }catch{if(worker===mine&&pending===id)stop('Could not read the selected file.');}
 });
 controls();
})();
