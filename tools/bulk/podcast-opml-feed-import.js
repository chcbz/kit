'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const picker=el('opml-file'),status=el('opml-file-status'),target=el('f-rows'),run=el('tool-run');
  const tool=globalThis.KitPack?.find(t=>t.id==='podcast-opml-feed-url-preflight');
  if(!picker||!status||!target||!tool)return;
  let generation=0;
  const cancel=()=>{generation++;run.disabled=false;status.textContent='';};
  target.addEventListener('input',cancel);
  el('tool-example').addEventListener('click',cancel);
  function extract(xml){
    if(/<!DOCTYPE|<!ENTITY|\u0000/i.test(xml))throw Error('Choose an OPML export without a DTD or custom entities.');
    const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
    const children=(parent,name)=>Array.from(parent.children).filter(n=>n.localName===name&&!n.namespaceURI);
    if(!root||root.localName!=='opml'||root.namespaceURI||!['1.0','1.1','2.0'].includes(root.getAttribute('version'))||doc.querySelector('parsererror'))
      throw Error('Choose a well-formed OPML 1.0, 1.1 or 2.0 export.');
    const body=children(root,'body');
    if(body.length!==1)throw Error('OPML needs one unnamespaced body.');
    const rows=[];
    let visited=0;
    function walk(parent,path,depth){
      children(parent,'outline').forEach((node,i)=>{
        if(++visited>5000||depth>32)throw Error('Use at most 5,000 outline nodes and 32 outline levels.');
        const here=path?path+'.'+(i+1):String(i+1);
        const raw=node.getAttribute('xmlUrl');
        if(node.getAttribute('type')?.trim().toLowerCase()==='rss'||raw!==null){
          const url=raw?.trim();
          let state=raw===null?'missing':!url?'blank':'invalid';
          if(url&&/^https?:\/\/[^/?]/i.test(url)&&!/[\s\\#]/u.test(url)){
            try{const parsed=new URL(url);if(parsed.hostname&&!parsed.username&&!parsed.password)state=parsed.protocol==='http:'?'http':'ready';}catch{}
          }
          rows.push(here+'\t'+state);
        }
        walk(node,here,depth+1);
      });
    }
    walk(body[0],'',1);
    return rows.join('\n')||'-';
  }
  picker.addEventListener('change',async()=>{
    const file=picker.files[0];
    if(!file)return;
    const token=++generation;
    picker.value='';
    run.disabled=true;
    status.textContent='Reading OPML locally…';
    try{
      if(!file.size||file.size>2*1024*1024)throw Error('Choose a nonempty OPML file of 2 MiB or less.');
      const bytes=await file.arrayBuffer();
      if(token!==generation)return;
      let xml;
      try{xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
      catch{throw Error('Choose a UTF-8 OPML export.');}
      const rows=extract(xml);
      tool.run({rows});
      target.value=rows;
      target.dispatchEvent(new Event('input',{bubbles:true}));
      status.textContent='OPML loaded locally. Select Run to review the outline positions.';
    }catch(error){if(token===generation)status.textContent=error.message+' Existing inputs were kept.';}
    finally{if(token===generation)run.disabled=false;}
  });
  picker.disabled=false;
  const inside=el('opml-nested'),beside=el('opml-siblings');
  if(!inside||!beside)return;
  function compare(nested){
    const a='<outline text="A" type="rss" xmlUrl="https://example.org/a">';
    const b='<outline text="B" type="rss" xmlUrl="https://example.org/b"/>';
    const xml=['<opml version="2.0">','  <head/>','  <body>','    '+a,
      ...(nested?['      '+b,'    </outline>']:['    </outline>','    '+b]),
      '  </body>','</opml>'].join('\n');
    const rows=extract(xml);
    const report=tool.run({rows});
    el('opml-layout').textContent=xml;
    el('opml-comparison').textContent=report.split('\n')[0]+' '+(
      tool.reviewCsv({rows}).includes(',nested_under_feed')
        ? 'B is at 1.1 under feed A. One nesting warning: a reader may skip B.'
        : 'B is at 2, alongside A. No nesting warning.');
    inside.setAttribute('aria-pressed',String(nested));
    beside.setAttribute('aria-pressed',String(!nested));
  }
  inside.addEventListener('click',()=>compare(true));
  beside.addEventListener('click',()=>compare(false));
  compare(true);
  inside.disabled=beside.disabled=false;
})();
