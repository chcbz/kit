'use strict';
(()=>{
  function split(raw){
    const s=raw.trim();
    if(!/^-?\d{1,21}$/.test(s))throw Error('Enter Unix nanoseconds as a signed decimal integer without separators.');
    const total=BigInt(s);
    if(total < -62135596800000000000n||total>253402300799999999999n)
      throw Error('Outside the Protobuf Timestamp range (UTC years 0001–9999).');
    const nanos=((total%1000000000n)+1000000000n)%1000000000n;
    const seconds=(total-nanos)/1000000000n;
    const remainder=nanos%1000000n;
    return {seconds:String(seconds),nanos:String(nanos),millis:String((total-remainder)/1000000n),remainder:String(remainder)};
  }
  if(typeof module!=='undefined'){module.exports=split;return;}
  const el=id=>document.getElementById(id);
  const input=el('epoch-ns'),read=el('epoch-split'),status=el('epoch-status');
  const seconds=el('f-seconds'),nanos=el('f-nanos');
  if(!input||!seconds||!nanos||el('tool-run').disabled)return;
  let updating=false;
  function clear(){
    if(updating)return;
    input.value='';
    status.textContent='';
  }
  function fill(parts){
    updating=true;
    try{
      seconds.value=parts?.seconds??'';
      nanos.value=parts?.nanos??'';
      seconds.dispatchEvent(new Event('input',{bubbles:true}));
    }finally{updating=false;}
  }
  for(const field of [seconds,nanos])field.addEventListener('input',clear);
  for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',clear);
  input.addEventListener('input',()=>{fill();status.textContent='';});
  input.addEventListener('keydown',event=>{
    if(event.key==='Enter'){event.preventDefault();read.click();}
  });
  read.addEventListener('click',()=>{
    try{
      const parts=split(input.value);
      fill(parts);
      status.textContent='Floor to Unix milliseconds: '+parts.millis+'. Remainder: '+parts.remainder+' ns. Select Run for the exact UTC timestamp.';
    }catch(error){fill();status.textContent=error.message;}
  });
  input.disabled=read.disabled=false;
})();
