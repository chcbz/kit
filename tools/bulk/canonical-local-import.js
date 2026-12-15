'use strict';
(()=>{
  const id='canonical-header-html-conflict-check';
  const main=document.querySelector('main[data-kit-id="'+id+'"]'),tool=globalThis.KitPack?.find(x=>x.id===id);
  const el=id=>document.getElementById(id),run=el('tool-run'),pending=new Map();
  if(!main||!tool||!run||run.disabled)return;
  const dummy='https://example.invalid/';
  function headers(source){
    // Reuse the final-response and physical header line validation. Never keep cookies or unrelated fields.
    globalThis.KitPack.find(x=>x.id==='google-noindex-header-meta-check').run({headers:source,meta:''});
    const out=source.trimEnd().split(/\r?\n/).slice(1).filter(line=>/^link:/i.test(line)).join('\n');
    tool.run({url:dummy,html:'',links:out});
    return {value:out,notice:out?'Loaded Link header lines only. Report positions use the extract below.':'No Link header in the supplied response.'};
  }
  function html(source){
    // The owner document of template contents has no browsing context. Parse with an HTML
    // element as context so the start/end of the head are interpreted according to HTML rules.
    const inert=document.createElement('template').content.ownerDocument,root=inert.createElement('html');
    root.innerHTML=source;
    const head=root.querySelector(':scope > head'),values=[];
    let skipped=0;
    for(const tag of head?.querySelectorAll('link[rel]')??[]){
      if(tag.namespaceURI!=='http://www.w3.org/1999/xhtml'||tag.closest('noscript')||
         !tag.getAttribute('rel').toLowerCase().split(/[ \t\r\n\f]+/).includes('canonical'))continue;
      const value=tag.getAttribute('href')?.trim();
      if(!value||['hreflang','lang','media','type'].some(attr=>tag.hasAttribute(attr))){skipped++;continue;}
      if(/[\r\n]/.test(value))throw Error('A canonical href spans multiple lines. Check the source or paste the corrected value manually.');
      values.push(value);
    }
    if(head?.querySelector('base[href]')&&values.some(v=>!/^https?:\/\//i.test(v)))
      throw Error('The HTML has a base URL and a relative canonical. Resolve the href against the effective base and paste an absolute URL.');
    const out=values.join('\n');
    tool.run({url:dummy,html:out,links:''});
    return {value:out,notice:(out?'Loaded HTML head canonical hrefs only. Report positions use the extract below.':'No comparable canonical href in the supplied HTML head.')+
      (skipped?' Ignored '+skipped+' canonical tag(s) with an empty href or alternate-style attributes.':'')};
  }
  for(const key of ['html','links']){
    const picker=el('canonical-file-'+key),target=el('f-'+key),status=el('canonical-status-'+key);
    target.addEventListener('input',()=>{
      pending.delete(key);run.disabled=pending.size>0;status.textContent='';
    });
    // Only inspect user-initiated plain-text pastes. Never read the clipboard in the background.
    target.addEventListener('paste',event=>{
      const text=event.clipboardData?.getData('text/plain')||'';
      const markup=/^\s*<(?:!doctype\s+html\b|!--|(?:html|head|link|meta|title|base|script)\b)/i.test(text);
      const response=/^\s*HTTP\//i.test(text);
      if(!markup&&!response&&/^[ \t]*(?:set-cookie|cookie|authorization|proxy-authorization|content-type|cache-control|server|date):/im.test(text)){
        event.preventDefault();el('tool-result').hidden=true;
        status.textContent='Paste only Link lines or include the final HTTP 200 status line. Remove sensitive headers first.';
        return;
      }
      if(!markup&&!response)return; // ordinary href or Link value: native paste
      event.preventDefault();
      el('tool-result').hidden=true;
      if(pending.has(key)){status.textContent='Wait for the file to finish loading, then paste again.';return;}
      if(target.value&&(target.selectionStart!==0||target.selectionEnd!==target.value.length)){
        status.textContent='Select all or clear this field before replacing it with a capture.';return;
      }
      if((key==='html')!==markup){
        status.textContent='Paste HTML into the HTML field and the final HTTP response into the Link field.';return;
      }
      try{
        if(markup&&new TextEncoder().encode(text).length>2097152)throw Error('Paste at most 2 MiB of HTML.');
        if(response&&text.length>40000)throw Error('Paste at most 40,000 characters of headers.');
        const {value,notice}=(markup?html:headers)(text.trimStart());
        target.value=value;
        target.dispatchEvent(new Event('input',{bubbles:true}));
        status.textContent=notice;
      }catch(error){status.textContent=error.message+' Existing input was kept.';}
    });
    picker.addEventListener('change',async()=>{
      const file=picker.files?.[0];if(!file)return;
      picker.value='';
      const job={};pending.set(key,job);
      run.disabled=true;el('tool-result').hidden=true;
      status.textContent='Reading locally…';
      try{
        if(!file.size||file.size>(key==='html'?2097152:160003))throw Error(key==='html'?'Choose a nonempty HTML file up to 2 MiB.':'Choose a nonempty final response header file up to 40,000 characters.');
        let source;
        try{source=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw Error('Choose a UTF-8 text file.');}
        if(pending.get(key)!==job)return;
        const {value,notice}=(key==='html'?html:headers)(source);
        pending.delete(key);
        target.value=value;target.dispatchEvent(new Event('input',{bubbles:true}));
        status.textContent=notice;
      }catch(error){
        if(pending.get(key)===job)status.textContent=error.message+' Existing input was kept.';
      }finally{
        if(pending.get(key)===job)pending.delete(key);
        run.disabled=pending.size>0;
      }
    });
    picker.disabled=false;
  }
  for(const demo of main.querySelectorAll('[data-kit-demo]')){
    demo.addEventListener('click',event=>{
      if(pending.size){event.preventDefault();event.stopImmediatePropagation();}
    },true);
  }
  function resetImport(){
    pending.clear();run.disabled=false;
    for(const key of ['html','links'])el('canonical-status-'+key).textContent='';
  }
  main.addEventListener('kit:example-loaded',resetImport);
  el('tool-clear-example')?.addEventListener('click',resetImport);
})();
