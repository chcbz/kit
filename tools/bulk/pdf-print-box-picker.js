'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const [enable,file,page,manual,status]=['enable','file','page','manual','status'].map(s=>el('print-pdf-'+s));
 const keys=['media','crop','rotate','unit'],run=el('tool-run'),toolStatus=el('tool-status');
 let worker,ready=false,pending=false,active=0,seq=0,timer;
 const update=()=>{enable.disabled=!!worker;file.disabled=!ready;page.disabled=!ready;manual.hidden=!pending&&!file.files.length;};
 function clear(){
  for(const k of keys)el('f-'+k).value='';
  el('f-media').dispatchEvent(new Event('input',{bubbles:true}));
 }
 function stop(message){
  clearTimeout(timer);worker?.terminate();worker=null;ready=false;active=0;update();status.textContent=message;
 }
 function fail(message){active=0;clearTimeout(timer);status.textContent=message;update();}
 run.form.addEventListener('submit',event=>{
  if(!pending&&!active)return;
  event.preventDefault();event.stopImmediatePropagation();
  toolStatus.textContent='No page was read from the current selection. Read a valid page or switch to manual input.';
 },true);
 enable.addEventListener('click',()=>{
  if(worker)return;
  try{worker=new Worker('/tools/pdf-proof-final-trim-bleed-review/pdf-box-worker-v6.js');}
  catch{stop('Could not start the local reader. Manual input is still available.');return;}
  const instance=worker;
  status.textContent='Loading the reader from Kit; no file is sent.';
  timer=setTimeout(()=>stop('Could not load the reader. Try again or use manual input.'),10000);
  worker.addEventListener('error',()=>{if(worker===instance)stop('The PDF reader stopped. Try again or use manual input.');});
  worker.addEventListener('message',({data})=>{
   if(worker!==instance)return;
   if(data.ready){clearTimeout(timer);ready=true;status.textContent='Reader ready. You can now open a PDF offline.';update();if(file.files.length)read();return;}
   if(!active||data.id!==active)return;
   if(data.error){fail({page_number:'That page is not in this PDF.',crop_outside_media:'The declared CropBox lies outside MediaBox; review resolved boxes manually.',not_pdf:'That file has no PDF header.'}[data.error]||'Could not read supported page boxes from this PDF.');return;}
   active=0;pending=false;clearTimeout(timer);
   for(const k of keys)el('f-'+k).value=data.text[k];
   el('f-media').dispatchEvent(new Event('input',{bubbles:true}));update();
   status.textContent='Page boxes loaded locally. '+(data.text.hasCrop?'CropBox was declared.':'No CropBox was declared; using MediaBox for CropBox.');
  });
  update();
 });
 async function read(){
  if(!ready)return;
  const selected=file.files[0];if(!selected)return;
  pending=true;clear();active=0;clearTimeout(timer);update();
  const index=page.value.trim();
  if(!/^[1-9]\d{0,8}$/.test(index)){fail('Enter a positive physical page number.');return;}
  if(selected.size<8||selected.size>12*1024*1024){fail('Choose a PDF up to 12 MiB.');return;}
  const id=active=++seq,instance=worker;
  timer=setTimeout(()=>stop('PDF reading timed out. Try a smaller file or switch to manual input.'),8000);
  status.textContent='Reading page boxes locally…';
  try{
   const bytes=await selected.arrayBuffer();
   if(active===id&&worker===instance)worker.postMessage({mode:'print',id,bytes,index:Number(index)},[bytes]);
  }catch{if(active===id)fail('The local file could not be read.');}
 }
 file.addEventListener('change',()=>{el('f-observed').value='';read();});
 page.addEventListener('input',()=>{
  if(!file.files.length)return;
  pending=true;active=0;clearTimeout(timer);clear();update();
  status.textContent='Page number changed. Leave the field or press Enter to read it.';
 });
 page.addEventListener('change',read);
 page.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();read();}});
 function reset(){active=0;pending=false;clearTimeout(timer);file.value='';page.value='1';update();}
 manual.addEventListener('click',()=>{reset();clear();status.textContent='PDF selection cleared. Enter boxes manually or load the example.';});
 el('tool-example').addEventListener('click',()=>{if(ready)reset();status.textContent='';});
 update();
})();
