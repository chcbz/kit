'use strict';
(()=>{
  function encode(field,wire){
    const text=String(field).trim();
    if(!/^[1-9]\d{0,8}$/.test(text)||Number(text)>536870911)
      throw Error('Enter a decimal field number from 1 to 536870911 without leading zeros.');
    if(!/^[0-5]$/.test(String(wire)))throw Error('Choose wire type 0 through 5.');
    const number=Number(text),type=Number(wire),tag=number*8+type;
    let value=tag;
    const bytes=[];
    do{
      const low=value%128;
      value=Math.floor(value/128);
      bytes.push((low+(value?128:0)).toString(16).toUpperCase().padStart(2,'0'));
    }while(value);
    return {hex:bytes.join(' '),tag,reserved:number>=19000&&number<=19999};
  }
  if(typeof document==='undefined'){module.exports=encode;return;}
  const el=id=>document.getElementById(id);
  const form=el('encode-tag'),field=el('tag-number'),wire=el('tag-wire'),hex=el('tag-hex'),note=el('tag-note');
  if(!form)return;
  function clear(){hex.value='';note.textContent='';}
  form.addEventListener('input',clear);
  form.addEventListener('submit',event=>{
    event.preventDefault();clear();
    try{
      const result=encode(field.value,wire.value);
      hex.value=result.hex;
      note.textContent='Tag '+result.tag+' → '+result.hex+'.'+(result.reserved?' Reserved for implementations. Do not assign this number in a schema.':'')+
        (['3','4'].includes(wire.value)?' Legacy group marker only; it does not check group pairing.':'');
    }catch(error){note.textContent=error.message;}
  });
  el('encode-run').disabled=false;
})();
