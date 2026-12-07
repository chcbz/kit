(() => {
  'use strict';
  const picker=document.getElementById('catalog-rest-page-file');
  const number=document.getElementById('catalog-rest-request-page');
  const status=document.getElementById('catalog-rest-page-status');
  const form=document.getElementById('tool-form');
  const source=document.getElementById('f-src');
  const tool=globalThis.KitPack?.find(t=>t.id==='catalog-product-page-capture-check');
  if(!picker||!number||!status||!form||!source||!tool)return;
  let version=0,reading=false;
  const changed=()=>{
    version++;
    if(reading)status.textContent='Inputs changed while reading. Choose the file again to append it.';
    reading=false;
  };
  form.addEventListener('input',changed);
  document.getElementById('catalog-pages-file')?.addEventListener('change',changed);
  document.getElementById('tool-example')?.addEventListener('click',changed);
  picker.addEventListener('change',async()=>{
    const file=picker.files?.[0];
    if(!file)return;
    picker.value='';
    const base=source.value,page=number.value,current=++version;
    reading=false;
    const same=()=>version===current&&base===source.value&&page===number.value;
    if(!/^[1-9]\d{0,3}$/.test(page)||Number(page)>2000){
      status.textContent='Enter the request page number (1 to 2,000) before choosing the file.';
      number.focus();
      return;
    }
    if(document.getElementById('tool-run')?.disabled){
      status.textContent='Wait for the CSV or TSV to finish loading before adding a JSON page.';
      return;
    }
    reading=true;
    status.textContent='Reading the JSON body locally…';
    try {
      if(!file.size||file.size>2097152)throw Error('Choose a nonempty local REST JSON file up to 2 MiB.');
      const bytes=await file.arrayBuffer();
      if(version!==current)return;
      if(!same()){
        status.textContent='Inputs changed while reading. Choose the file again to append it.';
        return;
      }
      let json;
      try{json=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
      catch{throw Error('Save the response body as UTF-8 JSON and try again.');}
      const {projected,count}=tool.appendRestPage({base,page,json});
      reading=false;
      source.value=projected;
      source.dispatchEvent(new Event('input',{bubbles:true}));
      number.value='';
      status.textContent='Added '+count+' product '+(count===1?'ID':'IDs')+' for page '+page+'. Review and select Run; other JSON fields were discarded.';
    }catch(error){
      if(same())status.textContent=error.message+' The capture was not changed.';
    }finally{
      if(version===current)reading=false;
    }
  });
  picker.disabled=false;
})();
