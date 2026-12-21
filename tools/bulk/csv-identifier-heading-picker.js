'use strict';
(() => {
  function separatorPair(tool,data){
    let result=null;
    for(const delimiter of ['comma','semicolon','tab']){
      for(const afterDelimiter of ['comma','semicolon','tab']){
        let names;
        try{names=tool.sharedHeadings({...data,delimiter,afterDelimiter});}catch{continue;}
        if(names.length<2)continue;
        if(result)return null;
        result={delimiter,afterDelimiter};
      }
    }
    return result;
  }
  if(typeof document==='undefined'){module.exports=separatorPair;return;}
  const page=document.querySelector('main[data-kit-id="csv-identifier-roundtrip-review"]');
  const box=page?.querySelector('#identifier-heading-picker');
  const tool=globalThis.KitPack?.find(({id})=>id==='csv-identifier-roundtrip-review');
  if(!box||!tool?.sharedHeadings)return;
  const form=page.querySelector('#tool-form'),report=page.querySelector('#tool-result');
  const statusAfterRun=page.querySelector('#tool-status'),output=page.querySelector('#tool-output');
  report.setAttribute('aria-label','CSV identifier comparison results');
  page.addEventListener('submit',event=>{
    // The form handler finishes the local run before it bubbles here.
    if(event.target!==form||!event.isTrusted||report.hidden||!output.value||
       !statusAfterRun.textContent.startsWith('Result ready.'))return;
    report.tabIndex=-1;
    report.focus({preventScroll:true});
    report.scrollIntoView({block:'start'});
  });
  const input=name=>page.querySelector('#f-'+name);
  const fields=['before','after','delimiter','afterDelimiter'].map(input);
  const status=box.querySelector('[role=status]'), choices=box.querySelector('[data-heading-choices]');
  const selects=[...choices.querySelectorAll('select')];
  const read=()=>Object.fromEntries(fields.map(field=>[field.dataset.field,field.value]));
  const apply=box.querySelector('#identifier-apply'),find=box.querySelector('button');
  let snapshot=null,suggestion=null;
  function offer(data){
    suggestion=separatorPair(tool,data);
    if(!suggestion)return;
    snapshot=data;
    const labels={comma:'comma',semicolon:'semicolon',tab:'tab'};
    apply.textContent='Use '+labels[suggestion.delimiter]+' for original and '+labels[suggestion.afterDelimiter]+' for re-export';
    apply.hidden=false;
    status.textContent='One separator pair gives at least two shared headings. Check it against your files before applying.';
  }
  const stale=()=>!snapshot||fields.some(field=>field.value!==snapshot[field.dataset.field]);
  apply.addEventListener('click',()=>{
    if(!suggestion||stale()){reset();return;}
    const pair=suggestion;
    for(const key of ['delimiter','afterDelimiter']){
      input(key).value=pair[key];
      input(key).dispatchEvent(new Event('input',{bubbles:true}));
    }
    find.focus();
    find.click();
  });
  function reset(){
    snapshot=suggestion=null;
    apply.hidden=true;
    apply.textContent='';
    choices.hidden=true;
    for(const select of selects)select.replaceChildren();
    status.textContent='';
  }
  for(const field of [...fields,...page.querySelectorAll('input[type=file]')]){
    field.addEventListener('input',reset);
    field.addEventListener('change',reset);
  }
  page.addEventListener('kit:example-loaded',reset);
  page.querySelector('#tool-clear-example')?.addEventListener('click',reset);
  find.addEventListener('click',()=>{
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
          ?'Fewer than two exact, unique headings are shared. Check the separators. For renamed columns, enter the original and new headings below.'
          :'More than 200 headings are shared. Enter the two exact headings manually.';
        if(names.length<2)offer(data);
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
      offer(data);
    }
  });
  for(const select of selects)select.addEventListener('change',()=>{
    if(stale()){
      reset();
      status.textContent='The file or separator changed. Read the shared headings again.';
      return;
    }

    const target=input(select.dataset.headingFor);
    target.value=select.value;
    target.dispatchEvent(new Event('input',{bubbles:true}));
  });
  for(const select of selects){
    const field=input(select.dataset.headingFor);
    field.addEventListener('input',()=>{
      select.value=field.value;
      if(select.selectedIndex<0)select.value='';
    });
  }
  box.hidden=false;
})();
