'use strict';
(()=>{
 const el=id=>document.getElementById(id), status=el('tool-status');
 const sourceButton=el('send-pull-range'), expected=el('f-expected'), picker=el('sequence-files');
 const storageKey='kit-vfx-pull-range-v1';
 if(sourceButton){
  const tool=globalThis.KitPack?.find(t=>t.id==='shot-handle-pull');
  if(!tool?.pullRange)return;
  sourceButton.hidden=false;
  sourceButton.addEventListener('click',()=>{
   if(el('tool-result').hidden||!el('tool-output').value)return;
   let range;
   try{
    const inputs=Object.fromEntries(['src','cut','h'].map(k=>[k,el('f-'+k).value]));
    range=tool.pullRange(inputs);
   }catch(error){status.textContent=error.message;return;}
   try{sessionStorage.setItem(storageKey,JSON.stringify({range,expires:Date.now()+60000}));}
   catch{status.textContent='This browser blocks the local handoff. Copy the first and last pull frames into the sequence checker manually.';return;}
   location.assign('/tools/sequence-gap-list/');
  });
 }
 if(!expected||!picker)return;
 try{
  const payload=sessionStorage.getItem(storageKey);
  if(payload!==null){
   sessionStorage.removeItem(storageKey);
   const {range,expires}=JSON.parse(payload);
   if(!location.hash&&!location.search&&Number.isSafeInteger(expires)&&expires>=Date.now()&&expires<=Date.now()+60000&&
      typeof range==='string'&&/^\d{1,13},\d{1,13}$/.test(range)){
    const [first,last]=range.split(',').map(Number);
    if(last>=first&&last-first<=100000&&last<=1000000000000){
     expected.value=range;
     status.textContent='Pull range carried over in this tab. Select files or paste filenames, then Run.';
    }
   }
  }
 }catch{ /* Storage is optional; manual entry still works. */ }
 picker.disabled=false;
 picker.addEventListener('change',()=>{
  if(!picker.files?.length)return;
  const text=el('f-src');
  const names=[];
  let total=0,problem='';
  for(const {name} of picker.files){
   if(!name||name!==name.trim()||/[\r\n]/.test(name)){
    problem='A selected filename has a line break or edge whitespace. Rename it before checking the sequence.';break;
   }
   total+=name.length+(names.length?1:0);
   if(total>160000){problem='The selected names exceed 160,000 characters. Select a smaller range.';break;}
   names.push(name);
  }
  picker.value='';
  text.value=problem?'':names.join('\n');
  text.dispatchEvent(new Event('input',{bubbles:true}));
  status.textContent=problem||names.length+' filename'+(names.length===1?'':'s')+' loaded. File contents were not read. Select Run.';
 });
})();
