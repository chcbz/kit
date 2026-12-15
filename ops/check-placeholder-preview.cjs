'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const site='https://kit.chcbz.net',base='/tools/wcag-placeholder-alpha-contrast-readback/',stage=process.argv[4];
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:568},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(5500);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|^\/api\//.test(u.pathname)||r.request().method()!=='GET')return r.abort();
   if(stage&&(u.pathname.startsWith(base)||u.pathname.includes('/kit-free-accessibility-handoff-')))
    return r.fulfill({path:path.join(stage,u.pathname===base?base+'index.html':u.pathname)});
   return r.continue();
  });
  await p.goto(site+base);
  await p.context().setOffline(true);
  const demo=p.locator('#tool-quick-example'),preview=p.locator('#opacity-preview'),alt=p.locator('#opacity-alternative');
  const box=await demo.boundingBox();assert.ok(box.y+box.height<=568,JSON.stringify(box));
  await p.evaluate(()=>{window.runs=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.runs++);});
  await demo.press('Enter');
  assert.ok(await preview.isVisible());
  assert.match(await preview.innerText(),/50% · 2\.233884:1[\s\S]*84% · 4\.547924:1/);
  assert.equal(await p.evaluate(()=>window.runs),0);
  assert.equal(await p.getAttribute('#opacity-current text','fill'),'rgb(173,173,173)');
  assert.equal(await p.getAttribute('#opacity-alternative text','fill'),'rgb(118,118,118)');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  async function inspectFixture(count){
   const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#opacity-save')]);
   const html=require('fs').readFileSync(await dl.path(),'utf8');
   assert.doesNotMatch(html,/<script|https?:|<form|<iframe|@import|url\(/i);
   const q=await b.newPage({viewport:{width:320,height:568},offline:true});
   try{
    const tmp=require("node:fs").mkdtempSync(path.join(require("node:os").tmpdir(),"kit-placeholder-"));
    try{const file=path.join(tmp,"sample.html");require("node:fs").writeFileSync(file,html);await q.goto(require("node:url").pathToFileURL(file).href);}finally{require("node:fs").rmSync(tmp,{recursive:true});}
    assert.equal(await q.locator('input').count(),count);
    assert.equal(await q.evaluate(()=>document.documentElement.scrollWidth),320);
    const styles=await q.locator('input').evaluateAll(xs=>xs.map(x=>{
     const ph=getComputedStyle(x,'::placeholder');
     return [ph.opacity,ph.color,getComputedStyle(x).backgroundColor];
    }));
    await q.fill('#case0','abc');assert.equal(await q.locator('input:placeholder-shown').count(),count-1);
    return styles;
   }finally{await q.close();}
  }
  assert.deepEqual(await inspectFixture(2),[['0.5','rgba(0, 0, 0, 0.64)','rgb(255, 255, 255)'],['0.84','rgba(0, 0, 0, 0.64)','rgb(255, 255, 255)']]);
  await p.fill('#f-ink','#777');
  assert.ok(await preview.isHidden());
  await p.click('#tool-run');
  assert.match(await alt.innerText(),/100% · 4\.478089:1 · Below/);
  await p.fill('#f-ink','#fff');await p.fill('#f-back','#000');await p.click('#tool-run');
  assert.ok(await alt.isHidden());assert.ok(await preview.isVisible());
  assert.equal(await p.getAttribute('#opacity-current rect','fill'),'rgb(0,0,0)');
  assert.equal((await inspectFixture(1))[0][2],'rgb(0, 0, 0)');
  await p.fill('#f-opacity','200%');await p.click('#tool-run');
  assert.ok(await preview.isHidden());assert.deepEqual(errors,[]);
  console.log('320px offline: alpha preview, full opacity failure, dark background, stale clearing and demo exclusion passed.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
