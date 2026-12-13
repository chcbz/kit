'use strict';
(() => {
  const page=document.querySelector('main[data-kit-id="csv-identifier-roundtrip-review"]');
  const box=page?.querySelector('#identifier-heading-picker');
  const tool=globalThis.KitPack?.find(({id})=>id==='csv-identifier-roundtrip-review');
  if(!box||!tool?.sharedHeadings)return;
  const input=name=>page.querySelector('#f-'+name);
  const fields=['before','after','delimiter','afterDelimiter'].map(input);
  const status=box.querySelector('[role=status]'), choices=box.querySelector('[data-heading-choices]');
  const selects=[...choices.querySelectorAll('select')];
  const read=()=>Object.fromEntries(fields.map(field=>[field.dataset.field,field.value]));
  let snapshot=null;
  function reset(){
    snapshot=null;
    choices.hidden=true;
    for(const select of selects)select.replaceChildren();
    status.textContent='';
  }
  for(const field of [...fields,...page.querySelectorAll('input[type=file]')]){
    field.addEventListener('input',reset);
    field.addEventListener('change',reset);
  }
  page.addEventListener('kit:example-loaded',reset);
  box.querySelector('button').addEventListener('click',()=>{
    reset();
    const data=read();
    if(!data.before.trim()||!data.after.trim()){
      status.textContent='Open or paste both exports first.';
      return;
    }
    try{
      const names=tool.sharedHeadings(data);
      if(names.length<2||names.length>200){
        status.textContent=names.length<2
          ?'Fewer than two exact, unique headings are shared. Check the separator and headings in both exports.'
          :'More than 200 headings are shared. Enter the two exact headings manually.';
        return;
      }
      snapshot=data;
      for(const select of selects){
        select.add(new Option('Choose a shared heading',''));
        for(const name of names)select.add(new Option(name,name));
        select.value=names.includes(input(select.dataset.headingFor).value)?input(select.dataset.headingFor).value:'';
      }
      choices.hidden=false;
      status.textContent=names.length+' shared headings found. Choose two different columns.';
    }catch{
      status.textContent='Could not read both headers. Check the separator and CSV quoting, or enter the headings manually.';
    }
  });
  for(const select of selects)select.addEventListener('change',()=>{
    if(!snapshot||fields.some(field=>field.value!==snapshot[field.dataset.field])){
      reset();
      status.textContent='The file or separator changed. Read the shared headings again.';
      return;
    }
    if(!select.value)return;
    const target=input(select.dataset.headingFor);
    target.value=select.value;
    target.dispatchEvent(new Event('input',{bubbles:true}));
  });
  box.hidden=false;
})();
