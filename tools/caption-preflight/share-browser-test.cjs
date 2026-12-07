'use strict';
const fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const browser=process.argv[2];
if(!browser)throw Error('Supply a Chromium executable.');
const origin='https://kit.chcbz.net';
const dir=fs.mkdtempSync(os.tmpdir()+'/kit-share-');
const p=spawn(browser,['--no-sandbox','--disable-dev-shm-usage','--remote-debugging-pipe','--user-data-dir='+dir,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe']});
let id=0,buffer='';
const pending=new Map(),events=[];
const timeout=setTimeout(()=>{console.error('Browser timed out');p.kill();process.exitCode=1;},15000);
p.on('close',()=>{clearTimeout(timeout);fs.rmSync(dir,{recursive:true,force:true});});
p.stdio[4].on('data',chunk=>{
  buffer+=chunk;let k;
  while((k=buffer.indexOf('\0'))>=0){
    const m=JSON.parse(buffer.slice(0,k));buffer=buffer.slice(k+1);
    if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}
    if(m.method==='Network.requestWillBeSent'&&m.params.request.url.startsWith(origin+'/api/'))events.push(m.params.request.url);
  }
});
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
  pending.set(++id,m=>m.error?reject(Error(m.error.message)):resolve(m.result));
  p.stdio[3].write(JSON.stringify({method,params,sessionId,id})+'\0');
});
async function poll(fn){for(let i=0;i<100;i++){if(await fn())return;await new Promise(r=>setTimeout(r,50));}throw Error('No expected browser state');}
(async()=>{try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}),call=(m,d)=>send(m,d,sessionId);
  const ev=async expression=>(await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})).result.value;
  await call('Page.enable');
  await call('Network.enable');
  // Production smoke tests must never increment real counters even if the privacy fixture fails.
  await call('Network.setBlockedURLs',{urls:[origin+'/api/*']});
  const {identifier:privacyFixture}=await call('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(window.navigator,'doNotTrack',{get:()=> '1'})"});
  await send('Browser.grantPermissions',{origin,permissions:['clipboardReadWrite','clipboardSanitizedWrite']});
  await call('Page.navigate',{url:origin+'/caption-preflight/worked-example.html'});
  await poll(()=>ev('!!document.querySelector("a[href*=utf16]")'));
  assert.equal(await ev('navigator.doNotTrack'),'1');
  await ev('document.querySelector("a[href*=utf16]").click()');
  await poll(()=>ev('document.querySelector("#status")?.textContent.includes("2 cues. Your copy is ready")'));
  assert.equal(await ev('navigator.doNotTrack'),'1');
  await call('Page.bringToFront');await ev('document.querySelector("#copy-example").click()');
  await poll(()=>ev('document.querySelector("#share-status")?.textContent.startsWith("Example link copied.")'));
  assert.equal(await ev('navigator.clipboard.readText()'),origin+'/caption-preflight/utf8/?example=utf16');
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dir});
  await ev('document.querySelector("#download").click()');
  await poll(()=>fs.existsSync(dir+'/sample-captions-utf8.srt'));
  assert.deepEqual(fs.readFileSync(dir+'/sample-captions-utf8.srt'),Buffer.from(require('./build/checker.js').encodingSample));
  fs.unlinkSync(dir+'/sample-captions-utf8.srt'); // Delete only this temporary QA download before testing the second download.
  await call('Page.navigate',{url:origin+'/caption-preflight/worked-example.html'});
  await poll(()=>ev('!!document.querySelector("a[href*=utf8-bom]")'));
  await ev('document.querySelector("a[href*=utf8-bom]").click()');
  await poll(()=>ev('document.querySelector("#status")?.textContent.includes("UTF-8 (BOM) → UTF-8 (no BOM)")'));
  await ev('document.querySelector("#copy-example").click()');
  await poll(()=>ev('document.querySelector("#share-status")?.textContent.startsWith("Example link copied.")'));
  assert.equal(await ev('navigator.clipboard.readText()'),origin+'/caption-preflight/utf8/?example=utf8-bom');
  await ev('document.querySelector("#download").click()');
  await poll(()=>fs.existsSync(dir+'/sample-captions-utf8.srt'));
  assert.deepEqual(fs.readFileSync(dir+'/sample-captions-utf8.srt'),Buffer.from(require('./build/checker.js').encodingSample));
  fs.unlinkSync(dir+'/sample-captions-utf8.srt');
  await call('Page.navigate',{url:origin+'/caption-preflight/worked-example.html'});
  await poll(()=>ev('!!document.querySelector("a[href*=renamed-vtt]")'));
  await ev('document.querySelector("a[href*=renamed-vtt]").click()');
  await poll(()=>ev('document.querySelector("#status")?.textContent.includes("starts with a WEBVTT header")'));
  assert.equal(await ev('document.querySelector("#download").hidden'),true);
  await ev('document.querySelector("#copy-example").click()');
  await poll(()=>ev('document.querySelector("#share-status")?.textContent.startsWith("Example link copied.")'));
  assert.equal(await ev('navigator.clipboard.readText()'),origin+'/caption-preflight/utf8/?example=renamed-vtt');
  for(const [fragment,message] of [['windows-1252','Check the preview'],['renamed-vtt','starts with a WEBVTT header'],['bad-timecode','Cannot parse block 1']]){
    await call('Page.navigate',{url:origin+'/caption-preflight/srt-upload-troubleshooting.html'});
    await poll(()=>ev('!!document.querySelector("a[href*=bad-timecode]")'));
    await ev('document.querySelector("a[href*= '+fragment+']").click()');
    await poll(()=>ev('document.querySelector("#status")?.textContent.includes('+JSON.stringify(message)+')'));
    if(fragment==='windows-1252'){
      assert.match(await ev('document.querySelector("#preview-text").textContent'),/Café — €5/);
      assert.equal(await ev('document.querySelector("#download").disabled'),true);
    }else assert.equal(await ev('document.querySelector("#download").hidden'),true);
  }
  await call('Page.navigate',{url:origin+'/caption-preflight/worked-example.html'});
  await poll(()=>ev('!!document.querySelector("a[href*=qa-handoff]")'));
  await ev('document.querySelector("a[href*=qa-handoff]").click()');
  await poll(()=>ev('document.querySelector("#summary")?.textContent.includes("3 findings")'));
  await ev('document.querySelector("#copy-handoff").click()');
  await poll(()=>ev('document.querySelector("#copy-status")?.textContent.startsWith("Summary copied.")'));
  const handoff=await ev('navigator.clipboard.readText()');
  assert.match(handoff,/Block 2 \(cue 2, 00:00:02,750\): Long line; Fast reading; Time overlap/);
  assert.doesNotMatch(handoff,/camera pans|quiet street/);
  await call('Page.navigate',{url:origin+'/caption-preflight/'});
  await poll(()=>ev('!!document.querySelector("#gap-help a")'));
  assert.equal(await ev('document.querySelector("#gap").value'),'0');
  await ev('document.querySelector("#gap-help a").click()');
  await poll(()=>ev('location.hash==="#frame-gap" && !!document.querySelector("#frame-gap")'));
  assert.match(await ev('document.querySelector("#frame-gap").innerText'),/either 83 or 84 ms after rounding/);
  assert.match(await ev('document.querySelector("#frame-gap").innerText'),/Keep the frame-gap check pending/);
  const round=n=>Math.round(n*1000/24);
  assert.deepEqual([round(2)-round(0),round(3)-round(1)],[83,83]);
  assert.equal(round(4)-round(2),84);
  await poll(()=>ev('!!document.querySelector("a[href*=delivery-gap]")'));
  await ev('document.querySelector(\'a[href="srt-delivery-review.txt"]\').click()');
  await poll(()=>fs.existsSync(dir+'/srt-delivery-review.txt'));
  assert.deepEqual(fs.readFileSync(dir+'/srt-delivery-review.txt'),fs.readFileSync(require('node:path').resolve(__dirname,'../../public/caption-preflight/srt-delivery-review.txt')));
  await ev('document.querySelector("a[href*=delivery-gap]").click()');
  await poll(()=>ev('document.querySelector("#summary")?.textContent.includes("min. 150 ms gap")'));
  assert.match(await ev('document.querySelector("#results").innerText'),/120 ms after block 1 \(cue 1\); minimum 150 ms/);
  await ev('document.querySelector("#gap").value="120"; document.querySelector("#gap").dispatchEvent(new Event("input"))');
  assert.match(await ev('document.querySelector("#summary").textContent'),/2 findings/);
  assert.doesNotMatch(await ev('document.querySelector("#results").innerText'),/Short cue gap/);
  await ev('document.querySelector("#reset-limits").click()');
  assert.match(await ev('document.querySelector("#summary").textContent'),/42 characters\/line · 20 CPS · gap check off/);
  assert.match(await ev('document.querySelector("#limits-status").textContent'),/Starting limits restored/);
  await ev('document.querySelector("#clear-input").click()');
  await ev('document.querySelector("#reset-limits").click()');
  assert.equal(await ev('document.querySelector("#results").hidden'),true);
  assert.deepEqual(events,[]);

  // Re-enable measurement only in a new document whose fetch is intercepted in-memory.
  await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:privacyFixture});
  await call('Page.addScriptToEvaluateOnNewDocument',{source:`
    Object.defineProperty(navigator,'doNotTrack',{value:'0'});
    window.captured=[];
    const originalFetch=window.fetch.bind(window);
    window.fetch=(url,options)=>{
      if(url==='/api/event'){
        captured.push([new URLSearchParams(options.body).toString(),options.credentials,options.referrerPolicy]);
        return Promise.resolve(new Response(null,{status:204}));
      }
      return originalFetch(url,options);
    };
  `});
  await call('Page.navigate',{url:origin+'/caption-preflight/utf8/?example=windows-1252&via=subtle#convert-title'});
  await poll(()=>ev('document.querySelector("#preview-text")?.textContent.includes("Café — €5.")'));
  assert.equal(await ev('document.querySelector("#download").disabled'),true);
  await ev('document.querySelector("#download").click()');
  assert.equal(fs.existsSync(dir+'/sample-captions-utf8.srt'),false);
  await ev('document.querySelector("#reviewed").click(); document.querySelector("#download").click()');
  await poll(()=>fs.existsSync(dir+'/sample-captions-utf8.srt'));
  assert.deepEqual(fs.readFileSync(dir+'/sample-captions-utf8.srt'),Buffer.from('1\r\n00:00:00,000 --> 00:00:02,000\r\nCafé — €5.\r\n'));
  fs.unlinkSync(dir+'/sample-captions-utf8.srt');
  const example=['tool=srt-utf8&kind=example_entry','omit','no-referrer'];
  const subtle=['tool=srt-utf8&kind=subtle_example_open','omit','no-referrer'];
  assert.deepEqual(await ev('window.captured'),[example,subtle]);
  await ev(`window.chooseFile=text=>{
    const input=document.getElementById('source'), files=new DataTransfer();
    files.items.add(new File([text],'private-client-name.srt'));
    input.files=files.files;input.dispatchEvent(new Event('change'));
  }; chooseFile('not an srt')`);
  await poll(()=>ev('document.querySelector("#download").hidden && !document.querySelector("#status").textContent.includes("Reading")'));
  assert.deepEqual(await ev('window.captured'),[example,subtle]);
  assert.equal(await ev('document.querySelector("#source-encoding").value'),'unicode');
  assert.equal(await ev('document.querySelector("#example-handoff").hidden'),true);
  await ev(`const select=document.querySelector('#source-encoding');
    select.value='windows-1252';select.dispatchEvent(new Event('change'));
    chooseFile(SrtUtf8.example('windows-1252'))`);
  await poll(()=>ev('document.querySelector("#preview-text").textContent.includes("Café — €5.")'));
  assert.equal(await ev('document.querySelector("#download").disabled'),true);
  assert.deepEqual(await ev('window.captured'),[example,subtle]);
  await ev('document.querySelector("#reviewed").click(); document.querySelector("#download").click()');
  await poll(()=>fs.existsSync(dir+'/sample-captions-utf8.srt'));
  assert.deepEqual(await ev('window.captured'),[example,subtle]);
  await ev(`const nonSampleBytes=SrtUtf8.example('windows-1252');
    nonSampleBytes[nonSampleBytes.length-4]=0x37;chooseFile(nonSampleBytes)`);
  await poll(()=>ev('document.querySelector("#preview-text").textContent.includes("Café — €7.")'));
  assert.equal(await ev('document.querySelector("#download").disabled'),true);
  assert.deepEqual(await ev('window.captured'),[example,subtle]);
  await ev('document.querySelector("#reviewed").click(); document.querySelector("#download").click()');
  await poll(()=>ev('window.captured.length===4'));
  assert.deepEqual(await ev('window.captured'),[example,subtle,['tool=srt-utf8&kind=use','omit','no-referrer'],['tool=srt-utf8&kind=subtle_file_run','omit','no-referrer']]);
  await ev(`const mode = document.querySelector("#source-encoding");mode.value='unicode';chooseFile('1\\n00:00:01,000 --> 00:00:02,000\\nAnother caption\\n')`);
  await poll(()=>ev('!document.querySelector("#download").hidden'));
  assert.equal(await ev('window.captured.length'),4);

  // Verify the Designer News guide propagates only its fixed label, and
  // a demo-ready result is not counted until a real local image is read.
  await call('Page.navigate',{url:origin+'/print-size-check/crop-guide.html?via=designer-news'});
  await poll(()=>ev('document.querySelector("#crop-guide-demo")?.href.endsWith("&via=designer-news#result")'));
  await ev(`const link=document.querySelector('#crop-guide-demo'); link.addEventListener('click',e=>e.preventDefault());link.click();`);
  assert.deepEqual((await ev('window.captured')).map(a=>a[0]),['tool=print-size-check&kind=guide','tool=print-size-check&kind=designer_guide_open','tool=print-size-check&kind=guide_click','tool=print-size-check&kind=designer_demo_click']);
  await call('Page.navigate',{url:await ev('document.querySelector("#crop-guide-demo").href')});
  await poll(()=>ev('document.querySelector("#summary")?.textContent.includes("Sample: 8 × 10")'));
  assert.deepEqual((await ev('window.captured')).map(a=>a[0]),['tool=print-size-check&kind=visit']);
  await ev(`new Promise(resolve=>{const canvas=document.createElement('canvas');canvas.width=20;canvas.height=30;canvas.toBlob(blob=>{
    const input=document.getElementById('file'), transfer=new DataTransfer();
    transfer.items.add(new File([blob],'test.png',{type:'image/png'})); input.files=transfer.files;input.dispatchEvent(new Event('change'));resolve();
  },'image/png');})`);
  await poll(()=>ev('window.captured.length===3'));
  assert.deepEqual((await ev('window.captured')).map(a=>a[0]),['tool=print-size-check&kind=visit','tool=print-size-check&kind=use','tool=print-size-check&kind=designer_file_run']);
  await call('Page.navigate',{url:origin+'/caption-preflight/utf8/?example=windows-1256#convert-title'});
  await poll(()=>ev('document.querySelector("#preview-text")?.textContent.includes("مرحبًا بالعالم.")'));
  assert.equal(await ev('document.querySelector("#source-encoding").value'),'windows-1256');
  assert.equal(await ev('document.querySelector("#download").disabled'),true);
  const arabicDir=dir+'/arabic';
  fs.mkdirSync(arabicDir);
  await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:arabicDir});
  await ev('document.querySelector("#reviewed").click(); document.querySelector("#download").click()');
  await poll(()=>fs.existsSync(arabicDir+'/sample-captions-utf8.srt'));
  assert.deepEqual(fs.readFileSync(arabicDir+'/sample-captions-utf8.srt'),Buffer.from('1\r\n00:00:00,000 --> 00:00:02,000\r\nمرحبًا بالعالم.\r\n'));
  assert.deepEqual((await ev('window.captured')).map(a=>a[0]),['tool=srt-utf8&kind=example_entry']);
  const freshCue='1\n00:00:00,000 --> 00:00:02,000\nCafé et marché.\n';
  await ev(`(() => {
    const input=document.querySelector('#source'), files=new DataTransfer();
    files.items.add(new File([${JSON.stringify(freshCue)}],'fixture.srt'));
    input.files=files.files;input.dispatchEvent(new Event('change'));
  })()`);
  await poll(()=>ev('document.querySelector("#status")?.textContent.includes("UTF-8 → UTF-8")'));
  assert.equal(await ev('document.querySelector("#legacy-preview").hidden'),true);
  await ev('document.querySelector("#download").click()');
  await poll(()=>fs.existsSync(arabicDir+'/fixture-utf8.srt'));
  assert.deepEqual(fs.readFileSync(arabicDir+'/fixture-utf8.srt'),Buffer.from(freshCue));
  await ev('document.querySelector("#legacy-example").click();document.querySelector("#own-srt").click()');
  assert.deepEqual(await ev('[document.activeElement.id,document.querySelector("#source-encoding").value,document.querySelector("#download").hidden,document.querySelector("#example-handoff").hidden]'),['source','unicode',true,true]);
  assert.deepEqual(events,[]);
  console.log('Live SRT examples, Windows preview gate, exact downloads and privacy verified. Production API blocked.');
}finally{p.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
