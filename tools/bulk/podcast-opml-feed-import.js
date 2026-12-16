'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const picker=el('opml-file'),status=el('opml-file-status'),target=el('f-rows'),run=el('tool-run');
  const tool=globalThis.KitPack?.find(t=>t.id==='podcast-opml-feed-url-preflight');
  if(!picker||!status||!target||!tool)return;
  const fixtures=['before','after'].map(side=>el('opml-demo-'+side).value.trim());
  let generation=0,fixtureRows=null;
  const isSample=tool.isFictionalRun.bind(tool);
  tool.isFictionalRun=input=>fixtureRows===input.rows||isSample(input);
  const cancel=()=>{fixtureRows=null;generation++;run.disabled=false;status.textContent='';};
  target.addEventListener('input',cancel);
  el('tool-example').addEventListener('click',cancel);
  function extract(xml,feeds){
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
          feeds?.push({here,url:state==='ready'||state==='http'?url:null});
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
      const {rows,fixture}=await readExport(file);
      if(token!==generation)return;
      tool.run({rows});
      target.value=rows;
      target.dispatchEvent(new Event('input',{bubbles:true}));
      if(fixture)fixtureRows=rows;
      status.textContent='OPML loaded locally. Select Run to review the outline positions.';
    }catch(error){if(token===generation)status.textContent=error.message+' Existing inputs were kept.';}
    finally{if(token===generation)run.disabled=false;}
  });
  // Match occurrences, not just distinct addresses. Never persist URLs in the DOM.
  async function readExport(file){
    if(!file||!file.size||file.size>2*1024*1024)throw Error('Choose a nonempty OPML file of 2 MiB or less.');
    const bytes=await file.arrayBuffer();
    let xml;
    try{xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
    catch{throw Error('Choose a UTF-8 OPML export.');}
    const feeds=[];
    const rows=extract(xml,feeds);
    return {rows,feeds,fixture:fixtures.includes(xml.trim().replace(/\r\n?/g,'\n'))};
  }
  function compareExports(before,after){
    const available=new Map(),issues=[];
    for(const feed of after)if(feed.url){
      if(!available.has(feed.url))available.set(feed.url,[]);
      available.get(feed.url).push(feed);
    }
    // Consume earlier occurrences first even when the feed repeats in several folders.
    for(const list of available.values())list.reverse();
    let matched=0,missing=0,added=0,excluded=0;
    for(const {here,url} of before){
      const match=available.get(url)?.pop();
      if(match){match.used=true;matched++;}
      else if(url){issues.push(['before',here,'not_in_after']);missing++;}
      else{issues.push(['before',here,'unusable']);excluded++;}
    }
    for(const {here,url,used} of after)if(!used){
      if(url){issues.push(['after',here,'not_in_before']);added++;}
      else{issues.push(['after',here,'unusable']);excluded++;}
    }
    const messages=['Outlines: '+before.length+' before, '+after.length+' after. Matched: '+matched+'.',
      'Before only: '+missing+'. After only: '+added+'. Unusable (excluded): '+excluded+'.'];
    if(!before.length||!after.length)messages.push('At least one export has no feed outlines. Check the selected files.');
    if(!matched&&!missing&&!added)messages.push('No usable feed addresses to compare.');
    for(const [side,here,code] of issues.slice(0,40))messages.push(side+' outline '+here+': '+code);
    if(issues.length>40)messages.push('First 40 shown. Download the CSV for all positions.');
    return {text:messages.join('\n'),csv:'export,outline_position,issue\r\n'+issues.map(([side,here,code])=>side+',outline '+here+','+code+'\r\n').join('')};
  }
  const before=el('opml-before'),after=el('opml-after'),diff=el('opml-diff'),report=el('opml-report'),save=el('opml-save');
  let version=0,csv='';
  function resetDiff(){
    version++;csv='';report.textContent='';save.hidden=true;
    diff.disabled=!(before.files.length&&after.files.length);
  }
  before.addEventListener('change',resetDiff);
  after.addEventListener('change',resetDiff);
  el('opml-reset').addEventListener('click',()=>{before.value=after.value='';resetDiff();});
  diff.addEventListener('click',async event=>{
    const current=++version;
    csv='';save.hidden=true;diff.disabled=true;report.textContent='Comparing locally…';
    let side='Before';
    try{
      const left=await readExport(before.files[0]);
      if(current!==version)return;
      side='After';
      const right=await readExport(after.files[0]);
      if(current!==version)return;
      const result=compareExports(left.feeds,right.feeds);
      report.textContent=result.text;csv=result.csv;save.hidden=false;
      if(event.isTrusted&&![left,right].every(x=>x.fixture||isSample({rows:x.rows})))
        diff.closest('main[data-ga4]')?.dispatchEvent(new Event('kit:real-tool-run'));
    }catch{
      if(current===version)report.textContent=side+': choose a valid UTF-8 OPML export up to 2 MiB. Run the single-file check for details.';
    }finally{if(current===version)diff.disabled=false;}
  });
  save.addEventListener('click',()=>{
    if(!csv)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    a.download='opml-comparison.csv';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  });
  const demo=el('opml-equal-demo');
  demo.addEventListener('click',()=>{
    const lists=fixtures.map(xml=>{const feeds=[];extract(xml,feeds);return feeds;});
    el('opml-demo-result').textContent=compareExports(...lists).text;
  });
  demo.disabled=false;
  function revealComparison(){
    if(location.hash==='#opml-compare')el('opml-compare').open=true;
  }
  window.addEventListener('hashchange',revealComparison);
  revealComparison();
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
