'use strict';
(()=>{
  const byId=id=>document.getElementById(id);
  const output=byId('heic-output-files'),count=byId('f-exported'),source=byId('heic-item-file');
  const notice=byId('heic-output-status'),main=output?.closest('main');
  if(!main||!count||!source||!notice||source.disabled)return;
  const clear=()=>{notice.textContent='';output.value='';};
  main.addEventListener('kit:example-loaded',clear);
  byId('tool-clear-example')?.addEventListener('click',clear);
  count.addEventListener('input',clear);
  source.addEventListener('change',()=>{if(source.files?.length)clear();},true);
  output.addEventListener('change',()=>{
    const files=output.files;
    if(!files?.length)return;
    let images=0,empty=0,other=0;
    const total=files.length;
    // No reads of output file contents. Discard the picker selection after counting.
    if(total<=20000)for(const file of files){
      if(!/\.(?:jpe?g|png|webp|avif|tiff?)$/i.test(file.name)||file.name.startsWith('._'))other++;
      else if(!file.size)empty++;
      else images++;
    }
    count.value=images?String(images):'';
    count.dispatchEvent(new Event('input',{bubbles:true}));
    if(total>20000){notice.textContent='Select up to 20,000 outputs. Count cleared.';return;}
    notice.textContent='Counted '+images+' of '+total+' by extension. Skipped '+empty+' empty and '+other+' other files.'+
      (images?' Check the count, then choose Run.':' Count cleared. Enter 0 manually if no images were exported.');
  });
  output.disabled=false;
})();
