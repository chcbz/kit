'use strict';
(() => {
  const limitError='Enter a decimal MB cap from 0 to 1,000,000,000,000 with up to twelve decimal places.';
  function compareSize(rawCap, fileSize) {
    const cap=String(rawCap ?? '').trim();
    const m=cap.length<=80 && /^\+?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(cap);
    if(!m)throw Error(limitError);
    const whole=BigInt(m[1]||0), fraction=(m[2]??m[3]??'').replace(/0+$/,'');
    if(fraction.length>12 || whole>1000000000000n || (whole===1000000000000n && fraction))
      throw Error(limitError);
    if(!Number.isSafeInteger(fileSize) || fileSize<0)throw Error('This browser did not provide an exact file size.');
    const limit=whole*1000000n+BigInt(fraction.slice(0,6).padEnd(6,'0'));
    return {limit,delta:limit-BigInt(fileSize)};
  }
  function decimalCapFromBytes(raw) {
    const entered=String(raw??'').trim();
    if(!/^\d{1,19}$/.test(entered)||BigInt(entered)>1000000000000000000n)
      throw Error('Enter a whole byte count between 0 and 1,000,000,000,000,000,000, without separators.');
    const value=BigInt(entered), whole=value/1000000n, rest=value%1000000n;
    return String(whole)+(rest?'.'+String(rest).padStart(6,'0').replace(/0+$/,''):'');
  }
  if(typeof module==='object' && module.exports){module.exports={compareSize,decimalCapFromBytes};return;}
  const el=id=>document.getElementById(id);
  const file=el('encode-finished-file'), cap=el('f-cap'), mirror=el('encode-finished-cap');
  const clear=el('encode-file-clear'), demo=el('encode-file-demo'), status=el('encode-file-status');
  const byteCap=el('encode-byte-cap'), applyBytes=el('encode-apply-byte-cap'), byteStatus=el('encode-byte-status');
  const format=value=>value.toLocaleString('en-US');
  const bytes=value=>format(value)+(BigInt(value)===1n?' byte':' bytes');
  let fictional=false;
  function render() {
    const selected=file.files?.[0];
    const count=fictional?8000001:selected?.size;
    demo.disabled=Boolean(selected);
    clear.hidden=count===undefined;
    if(count===undefined){status.textContent='';return;}
    const prefix=fictional?'Fictional example: ':'';
    try{
      const {limit,delta}=compareSize(cap.value,count);
      const comparison=delta===0n?'At the limit':delta>0n
        ?bytes(delta)+' under the limit':bytes(-delta)+' over the limit';
      status.textContent=prefix+bytes(count)+'; '+comparison+' (maximum '+bytes(limit)+').';
    }catch(error){status.textContent=prefix+error.message;}
  }
  function sync() {mirror.value=cap.value;byteStatus.textContent='';render();}
  function setCap(value) {
    cap.value=value;
    cap.dispatchEvent(new Event('input',{bubbles:true}));
  }
  el('encode-file-form').addEventListener('submit',event=>event.preventDefault());
  cap.addEventListener('input',()=>{
    byteStatus.textContent='';
    // Avoid moving the caret or clearing an incomplete number while typing in the mirror.
    if(document.activeElement!==mirror)mirror.value=cap.value;
    render();
  });
  mirror.addEventListener('input',()=>setCap(mirror.value));
  file.addEventListener('change',()=>{fictional=false;render();});
  byteCap.addEventListener('input',()=>{byteStatus.textContent='';});
  applyBytes.addEventListener('click',()=>{
    try{
      const mb=decimalCapFromBytes(byteCap.value);
      setCap(mb);
      byteStatus.textContent='Applied '+mb+' decimal MB to both checks.';
    }catch(error){byteStatus.textContent=error.message+' The current cap was not changed.';}
  });
  el('tool-example').addEventListener('click',sync);
  demo.addEventListener('click',()=>{
    if(file.files?.length)return;
    fictional=true;
    setCap('8');
  });
  clear.addEventListener('click',()=>{
    file.value='';
    fictional=false;
    render();
    file.focus();
  });
  for(const input of [mirror,file,demo,byteCap,applyBytes])input.disabled=false;
  sync();
})();
