'use strict';
const A=require('node:assert/strict'),path=require('node:path');
const origin='https://kit.chcbz.net';
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  const requests=[];
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());requests.push(u.href);
   if(u.origin!==origin||req.method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv.includes('--local')&&u.pathname==='/portal-assets/filter.js')return r.fulfill({path:path.join(__dirname,'filter.js')});
   return r.continue();
  });
  p.setDefaultTimeout(6000);
  const q=p.getByRole('searchbox'),focus=()=>p.evaluate(()=>document.activeElement.getAttribute('href')||document.activeElement.tagName);
  const step=async href=>{
   const url=p.url(),n=requests.length;
   await q.press('Enter');
   A.equal(await focus(),href);
   A.equal(p.url(),url);
   await p.keyboard.press('Escape');
   A.equal(await focus(),'INPUT');
   A.equal(requests.length,n);
  };
  for(const locale of ['/','/zh/'])for(const part of ['','collections/commerce/','collections/media/','collections/print/']){
   await p.goto(origin+locale+part);
   const href=await p.locator('.grid [data-tool]:visible h3 a').first().getAttribute('href');
   await q.fill(href+'?private=NEVER_SEND#example');
   await q.press('Control+Enter');A.equal(await focus(),'INPUT');
   await q.dispatchEvent('compositionstart');await q.press('Enter');A.equal(await focus(),'INPUT');
   await q.dispatchEvent('compositionend');
   await step(href);
   A.equal(await q.inputValue(),href+'?private=NEVER_SEND#example');
   await q.fill('');await q.press('Enter');A.equal(await focus(),'INPUT');
   if(!part){await q.fill('no-match-ZZZXX9912');await q.press('Enter');A.equal(await focus(),'INPUT')}
   if(part==='collections/media/'){
    await q.fill(locale==='/'?'type=srt returns WebVTT':'网址标 SRT 却返回 WebVTT');
    await step('/caption-preflight/webvtt-for-html-video.html#served-format-not-url');
    const remote='/tools/csv-record-physical-line-locator/';
    await q.fill(remote);await p.locator('#other-directory-results a').first().waitFor();await step(remote);
   }
  }
  await p.goto(origin+'/');
  const dest='/tools/geojson-antimeridian-bbox-readback/';
  await q.fill('GeoJSON bbox scientific notation');await q.press('Enter');A.equal(await focus(),dest);
  await p.keyboard.press('Enter');await p.waitForURL(origin+dest);
  A.ok(!requests.some(url=>url.includes('NEVER_SEND')));
  console.log('Eight directories: focus and return, IME, modifiers, empty input, no hits, guides, cross-category and native link navigation.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
