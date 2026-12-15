'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const main=el('epub-smil-continuity-file')?.closest('main[data-kit-id]');
  const tool=globalThis.KitPack?.find(t=>t.id===main?.dataset.kitId);
  if(!tool)return;
  const fileInput=el('epub-smil-continuity-file'),status=el('epub-smil-continuity-status');
  const chooser=el('epub-smil-member'),choiceGroup=el('epub-smil-member-choice');
  const capture=el('f-capture'),run=el('tool-run');
  let source=0,operation=0,book;
  const checked=new Set(),progress=el('smil-progress'),next=el('smil-next');
  function showProgress(){
    if(!book){progress.textContent='';next.disabled=true;return;}
    const count=book.choices.length;
    progress.textContent=checked.size+' of '+count+' available members checked in this session.'+
      (book.skipped?' '+book.skipped+' declaration(s) omitted.':'')+
      ' Checked means a report was produced, not that playback passed.';
    next.disabled=!checked.has(chooser.value)||checked.size===count||run.disabled;
  }
  // The shared form runner produces the report synchronously before bubbling.
  main.addEventListener('submit',event=>{
    if(event.target!==el('tool-form')||!book||!chooser.value||!capture.value||
       run.disabled||el('tool-result').hidden||!el('tool-output').value)return;
    if(!checked.has(chooser.value)){
      checked.add(chooser.value);
      const item=chooser.selectedOptions[0];
      item.textContent='Checked · '+item.textContent;
    }
    showProgress();
  });
  next.addEventListener('click',()=>{
    if(!book||next.disabled)return;
    const count=book.choices.length;
    for(let step=1;step<count;step++){
      const value=String((Number(chooser.value)+step)%count);
      if(checked.has(value))continue;
      chooser.value=value;
      chooser.dispatchEvent(new Event('change'));
      chooser.focus();
      return;
    }
  });
  function clearCapture(){
    capture.value='';
    capture.dispatchEvent(new Event('input',{bubbles:true}));
    run.disabled=true;next.disabled=true;
  }
  function clearBook(){
    ++source;++operation;book=null;checked.clear();showProgress();
    chooser.replaceChildren();chooser.disabled=true;choiceGroup.hidden=true;
  }
  main.addEventListener('kit:example-loaded',()=>{clearBook();status.textContent='';run.disabled=false;});
  async function read(load,label){
    const token=++operation;
    clearCapture();status.textContent='Reading '+label+' locally…';
    try{
      const value=await load();
      if(token!==operation)return;
      capture.value=value;run.disabled=false;showProgress();
      status.textContent='Local SMIL loaded. Select Run to review this member.';
    }catch(error){if(token===operation)status.textContent=error.message;}
  }
  fileInput.addEventListener('change',async()=>{
    const file=fileInput.files?.[0];
    if(!file)return;
    fileInput.value='';clearBook();clearCapture();
    const token=source;
    status.textContent='Checking the local file…';
    try{
      const h=new Uint8Array(await file.slice(0,4).arrayBuffer());
      if(token!==source)return;
      if(!/\.epub$/i.test(file.name)&&!(h[0]===80&&h[1]===75&&h[2]===3&&h[3]===4)){
        await read(()=>tool.readLocal(file),'the extracted SMIL');return;
      }
      const result=await tool.selectSmilMembers(file,()=>source!==token);
      if(token!==source)return;
      book=result;
      chooser.add(new Option('Choose one declared SMIL member',''));
      for(const [index,{position,path}] of result.choices.entries()){
        const label='Manifest '+position+' · '+(path.length>72?'…'+path.slice(-71):path);
        const option=new Option(label,String(index));option.title=path;chooser.add(option);
      }
      choiceGroup.hidden=false;chooser.disabled=false;showProgress();
      status.textContent=result.choices.length+' distinct declared SMIL member(s) available. Choose one.'+
        (result.skipped?' '+result.skipped+' missing, duplicate or unsupported declaration(s) were omitted.':'');
    }catch(error){if(token===source)status.textContent=error.message;}
  });
  chooser.addEventListener('change',()=>{
    if(!book)return;
    if(chooser.value===''){
      ++operation;clearCapture();status.textContent='Choose one declared SMIL member.';return;
    }
    const selected=book,index=Number(chooser.value);
    void read(()=>selected.read(index),'the selected SMIL');
  });
  fileInput.disabled=false;
})();
