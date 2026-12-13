'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',landing=site+'/print-size-check/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
  p.setDefaultTimeout(5500);
  const rss=await p.request.get(site+'/invitations/field-notes.rss');
  const url=landing+'?example=frame-shortfall#crop-preview-title';
  assert.ok((await rss.text()).includes('<link>'+url+'</link>'));
  const outside=[];
  await p.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url());
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return r.fulfill({body:'/* intercepted */',contentType:'application/javascript'});
   if(q.method()==='GET'&&(u.origin===site&&!u.pathname.startsWith('/api/')||u.origin==='https://metrics.chcbz.net'&&u.pathname.startsWith('/kit/')))return r.continue();
   outside.push(u.origin+u.pathname);return r.abort();
  });
  await p.goto(url);
  const relay=p.frames().find(f=>f.url().startsWith('https://metrics.chcbz.net/kit/'));
  assert.ok(relay);
  const wait=count=>relay.waitForFunction(n=>window.dataLayer?.filter(e=>e[0]==='event').length===n,count,{polling:50});
  await wait(1);
  await p.waitForFunction(()=>{const b=document.querySelector('#crop-preview-title').getBoundingClientRect();return b.top>=-1&&b.bottom<innerHeight;});
  const reply=await p.inputValue('#frame-reply');
  assert.match(reply,/SAMPLE ONLY[\s\S]*285 PPI.*75 source px[\s\S]*120 px in width[\s\S]*0.2 in on each side/);
  await p.context().setOffline(true);
  await p.click('#crop-mode-toggle');
  assert.match(await p.innerText('#crop-note'),/No crop/);
  await p.click('#own-artwork');
  await p.fill('#width','2401x3000');
  await p.press('#width','Enter');
  await wait(2);
  const rows=await relay.evaluate(()=>window.dataLayer.filter(e=>e[0]==='event').map(e=>[e[1],e[2].page_location]));
  assert.deepEqual(rows,[['page_view',landing],['kit_tool_run',landing]]);
  assert.deepEqual(outside,[]);
  console.log('RSS link to 8 × 10, sample crop vs borders, one non-demo check, canonical page, no collector.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
