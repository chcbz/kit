'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const origin='https://kit.chcbz.net',entry='/tools/webvtt-cue-identifier-uniqueness-review/';
const header='repeat_line,first_line\r\n';
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:640},serviceWorkers:'block'});
  p.setDefaultTimeout(6000);
  const errors=[],sent=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  let offline=false;
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(offline){sent.push(u.pathname);return r.abort();}
   if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&(u.pathname===entry||u.pathname.startsWith('/portal-assets/kit-free-stream-delivery-')))
    return r.fulfill({path:process.argv[4]+u.pathname+(u.pathname===entry?'index.html':'')});
   return r.continue();
  });
  await p.goto(origin+entry);
  await p.evaluate(()=>{window.runs=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.runs++);});
  offline=true;await p.context().setOffline(true);
  const field=p.locator('#f-source'),pos=p.locator('#tool-local-position');
  const run=()=>p.locator('#tool-run').press('Enter');
  async function csv(){
   const [file]=await Promise.all([p.waitForEvent('download'),p.locator('#tool-review-csv').press('Enter')]);
   return fs.readFileSync(await file.path(),'utf8');
  }
  const demo=p.locator('#tool-quick-example');
  for(const selector of ['#tool-vtt-file','a[href="#tool-vtt-file"]','a[href="#f-source"]','#tool-quick-example']){
   const box=await p.locator(selector).boundingBox();
   assert(box.y>=0&&box.y+box.height<=640,selector+' off first screen: '+JSON.stringify(box));
  }
  await p.locator('a[href="#tool-vtt-file"]').press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'tool-vtt-file');
  await p.locator('a[href="#f-source"]').press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'f-source');
  await demo.press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'tool-result');
  assert.equal(await csv(),header+'7,3\r\n');
  assert.equal(await p.evaluate(()=>runs),0);
  const cue='secret🦊\n00:00.000 --> 00:01.000\nPrivate line';
  const source='WEBVTT\n\nNOTE ignored\nprivate\n\n'+Array(63).fill(cue).join('\n\n');
  await p.locator('#tool-vtt-file').setInputFiles({name:'private.vtt',mimeType:'text/vtt',buffer:Buffer.from('\uFEFF'+source.replaceAll('\n','\r\n'))});
  await p.waitForFunction(()=>document.querySelector('#f-source').value.includes('Private line'));
  await run();
  assert.equal(await pos.locator('option').count(),120);
  assert.equal(await csv(),header+Array.from({length:62},(_,i)=>(10+i*4)+',6\r\n').join(''));
  assert.doesNotMatch(await p.inputValue('#tool-output'),/private|secret/i);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  for(const [index,line] of [[118,246],[119,6]]){
   await pos.selectOption(String(index));
   await p.locator('#tool-select-local-position').press('Enter');
   assert.deepEqual(await field.evaluate(x=>[x.value.slice(x.selectionStart,x.selectionEnd),x.value.slice(0,x.selectionStart).split('\n').length]),['secret🦊',line]);
  }
  assert.equal(await demo.getAttribute('target'),'_blank');
  assert.match(await demo.innerText(),/new tab/i);
  const [example]=await Promise.all([p.waitForEvent('popup'),demo.press('Enter')]);
  await example.close();
  assert.equal(await field.inputValue(),source);
  assert.equal(await p.evaluate(()=>runs),1);
  await field.fill('WEBVTT\n\n'+cue);
  assert(await p.isHidden('#tool-review-csv'));
  await run();
  assert(await pos.isHidden());
  assert.equal(await csv(),header);
  assert.deepEqual(errors,[]);assert.deepEqual(sent,[]);
  console.log('320px offline: 62 pairs exported; jumps, Unicode, CRLF, privacy, example exclusion and stale state passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
