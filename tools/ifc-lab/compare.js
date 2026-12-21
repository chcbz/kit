'use strict';
(()=>{
  const tool=globalThis.KitPack?.find(t=>t.id==='ifc-revision-globalid-inventory-review');
  if(!tool)return;
  const el=id=>document.getElementById(id), files=[el('before'),el('after')];
  const status=el('status'),result=el('result'),report=el('report');
  let revision=0,csv='',example=false;
  function reset(){
    revision++;
    result.hidden=true;
    report.textContent=csv='';
    el('compare').disabled=!files.every(input=>input.files.length===1);
    status.textContent=el('compare').disabled?'Select both CSVs or try the fictional example.':'Ready to compare the selected files.';
  }
  function clear(){
    files.forEach(input=>{input.value='';});
    reset();
  }
  function show(input){
    const text=tool.run(input);
    csv=tool.reviewCsv(input);
    example=tool.isFictionalRun(input);
    report.textContent=text;
    el('heading').textContent=example?'Fictional example · review positions':'Your inventories · review positions';
    status.textContent=example?'Example only. No selected files were used.':'Comparison finished. Review the findings below.';
    result.hidden=false;
    result.focus();
  }
  async function read(file){
    if(!file.size||file.size>560000)throw Error('Choose two nonempty CSVs of at most 560,000 bytes each.');
    try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer());}
    catch{throw Error('Could not read a selected file as UTF-8. Check both exports.');}
  }
  files.forEach(input=>input.addEventListener('change',reset));
  el('compare').addEventListener('click',async()=>{
    reset();
    const current=revision;
    el('compare').disabled=true;
    status.textContent='Reading the two local CSVs…';
    try{
      const [before,after]=await Promise.all(files.map(input=>read(input.files[0])));
      if(current===revision)show({before,after});
    }catch(error){if(current===revision)status.textContent='Incomplete comparison. '+error.message;}
    finally{if(current===revision)el('compare').disabled=false;}
  });
  el('example').addEventListener('click',()=>{
    reset();
    show(Object.fromEntries(tool.fields.map(([key,,value])=>[key,value])));
  });
  el('clear').addEventListener('click',clear);
  el('download').addEventListener('click',()=>{
    if(!csv||result.hidden)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.download=example?'ifc-example-findings.csv':'ifc-findings.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  el('example').disabled=el('clear').disabled=false;
  clear();
})();
