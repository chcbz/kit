'use strict';
(()=>{
  const main=document.querySelector('main[data-kit-id="google-noindex-header-meta-check"]');
  const tool=globalThis.KitPack?.find(x=>x.id===main?.dataset.kitId);
  const el=id=>document.getElementById(id),run=el('tool-run'),pending=new Map();
  if(!tool||!run||run.disabled)return;
  function project(key,source){
    if(key==='headers'){
      // Validate original line boundaries, then omit unrelated headers such as Set-Cookie.
      tool.run({headers:source,meta:''});
      const [status,...rest]=source.trimEnd().split(/\r?\n/);
      return [status,...rest.filter(line=>/^x-robots-tag:/i.test(line))].join('\n');
    }
    // Template contents never enter the live document. Scripts, styles and URLs are not loaded.
    const template=document.createElement('template');
    template.innerHTML=source;
    const values=[];
    for(const tag of template.content.querySelectorAll('meta[name][content]')){
      if(tag.namespaceURI!=='http://www.w3.org/1999/xhtml'||tag.closest('noscript'))continue;
      const name=tag.getAttribute('name').toLowerCase(),value=tag.getAttribute('content').trim().replace(/[ \t\r\n]+/g,' ');
      if(/^(robots|googlebot(?:-[a-z]+)?)$/.test(name)&&value)values.push(name+': '+value);
    }
    const meta=values.join('\n');
    tool.run({headers:'HTTP/2 200',meta});
    return meta;
  }
  for(const key of ['headers','meta']){
    const picker=el('robots-file-'+key),target=el('f-'+key),status=el('robots-status-'+key);
    target.addEventListener('input',()=>{
      if(pending.delete(key))status.textContent='';
    });
    picker.addEventListener('change',async()=>{
      const file=picker.files?.[0];if(!file)return;
      picker.value='';
      const flag={};
      pending.set(key,flag);
      run.disabled=true;
      el('tool-result').hidden=true;
      status.textContent='Reading locally…';
      try{
        if(!file.size||file.size>(key==='headers'?160003:2097152))
          throw Error(key==='headers'?'Choose a nonempty UTF-8 header file with up to 40,000 characters.':'Choose a nonempty HTML file no larger than 2 MiB.');
        let text;
        try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
        catch{throw Error('Choose a UTF-8 text file.');}
        if(pending.get(key)!==flag)return;
        const result=project(key,text);
        pending.delete(key);
        target.value=result;
        target.dispatchEvent(new Event('input',{bubbles:true}));
        status.textContent=key==='headers'?'Loaded the status and X-Robots-Tag lines only. Report line numbers refer to the extract shown below.':
          result?'Loaded robots and Googlebot Meta values only.':'No explicit robots or Googlebot Meta values in the saved HTML.';
      }catch(error){
        if(pending.get(key)===flag)status.textContent=error.message+' Existing input was kept.';
      }finally{
        if(pending.get(key)===flag)pending.delete(key);
        run.disabled=pending.size>0;
      }
    });
    picker.disabled=false;
  }
  for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',()=>{
    pending.clear();run.disabled=false;
    for(const key of ['headers','meta'])el('robots-status-'+key).textContent='';
  });
})();
