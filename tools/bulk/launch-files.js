'use strict';
(() => {
  const get=id=>document.getElementById(id);
  const panel=get('manifest-files'), data=get('f-data'), note=get('launch-note');
  const prepare=get('launch-prepare');
  let version=0, prepared=false;
  function reset(){
    version++;
    prepared=false;
    note.textContent='';
    panel.querySelectorAll('input').forEach(input=>{input.value='';});
  }
  function replace(value){
    data.value=value;
    data.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function invalidate(){
    version++;
    if(prepared)replace('');
    prepared=false;
    note.textContent='';
  }
  panel.addEventListener('input',invalidate);
  panel.addEventListener('change',invalidate);
  data.addEventListener('input',()=>{
    note.textContent=prepared?'Manual edit. Run uses the JSON below.':'';
    prepared=false;
    version++;
  });
  get('launch-clear').addEventListener('click',()=>{invalidate();reset();});
  for(const id of ['tool-example','tool-clear-example','tool-quick-example'])
    get(id)?.addEventListener('click',reset);
  function address(raw,base){
    const url=new URL(raw,base);
    if(!/^https?:$/.test(url.protocol)||url.username||url.password)throw Error();
    return url.href;
  }
  async function start(file,base){
    if(!file||file.size>1048576)throw Error();
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    const manifest=JSON.parse(text);
    if(!manifest||typeof manifest!=='object'||Array.isArray(manifest))throw Error();
    const value=manifest.start_url;
    // Explicit null prevents the comparison from inheriting the old start_url.
    if(typeof value!=='string'||!value)return null;
    let candidate;
    try{candidate=new URL(value,base);}catch{return value;}
    if(candidate.username||candidate.password)throw Error();
    return value;
  }
  prepare.disabled=false;
  prepare.addEventListener('click',async()=>{
    prepared=false;
    replace('');
    const ticket=version;
    note.textContent='Reading locally…';
    try{
      const doc=address(get('launch-doc').value), manifest=address(get('launch-base').value);
      const next=get('launch-next').value.trim(), other=get('launch-other').files[0];
      const result={document:doc,manifest};
      if(next)result.next_manifest=address(next);
      result.start_url=await start(get('launch-file').files[0],manifest);
      if(other)result.next_start_url=await start(other,result.next_manifest||manifest);
      const text=JSON.stringify(result,null,2);
      if(text.length>48000)throw Error();
      if(ticket!==version)return;
      replace(text);
      prepared=true;
      note.textContent='Ready. Null means missing, empty or non-string. Choose Run below.';
    }catch{
      if(ticket===version)note.textContent='Cannot prepare input. Check the current file, UTF-8 JSON object, file sizes and HTTP(S) addresses without credentials. Maximum prepared length: 48,000 characters.';
    }
  });
})();
