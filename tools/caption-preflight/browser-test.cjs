'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),os=require('node:os'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const base=path.resolve(__dirname,'../../public/caption-preflight'),q=require(path.join(base,'checker.js')),browser=process.argv[2];
if(!browser)throw Error('Supply a Chromium executable path.');
const server=http.createServer((req,res)=>{
 const key=req.url.replace(/^\//,'').split('?')[0];
 if(key==='kit-events.js'){res.setHeader('Content-Type','application/javascript');return res.end("window.calls=[];window.kitUsed=tool=>calls.push(tool)");}
 const file=key||'index.html';if(!['index.html','checker.js','ui.js'].includes(file)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',file.endsWith('js')?'application/javascript':'text/html');res.end(fs.readFileSync(path.join(base,file)));
});
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'caption-qa-')), proc=spawn(browser,['--remote-debugging-pipe','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--user-data-dir='+temp,'about:blank'],{stdio:['ignore','ignore','ignore','pipe','pipe']});
 const tasks=new Map();let buf='',counter=0;
 proc.stdio[4].on('data',chunk=>{buf+=chunk;let ix;while((ix=buf.indexOf('\0'))>=0){let msg=JSON.parse(buf.slice(0,ix));buf=buf.slice(ix+1);if(msg.id&&tasks.has(msg.id)){const t=tasks.get(msg.id);tasks.delete(msg.id);t(msg);}}});
 const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++counter;tasks.set(id,msg=>msg.error?reject(Error(msg.error.message)):resolve(msg.result));proc.stdio[3].write(JSON.stringify({method,params,sessionId,id})+'\0');});
 const wait=async f=>{for(let i=0;i<100;i++){if(await f())return;await new Promise(r=>setTimeout(r,25));}throw Error('Timed out');};
 try{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}),call=(m,p)=>send(m,p,sessionId);
 const js=async exp=>{const r=await call('Runtime.evaluate',{expression:exp,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
 await wait(()=>js("typeof CaptionPreflight!=='undefined' && typeof window.kitUsed==='function' && !!document.querySelector('#demo').onclick"));
 await js("document.querySelector('#demo').click()");assert.equal(await js("document.querySelectorAll('tbody tr').length"),3);assert.equal(await js("calls.length"),0);
 await js(`Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error("denied")}}});document.querySelector('#copy-handoff').click()`);
 await wait(()=>js("!document.querySelector('#handoff-fallback').hidden"));
 assert.match(await js("document.querySelector('#handoff-text').value"),/Long line; Fast reading; Time overlap/);
 assert.equal(await js("document.querySelector('#handoff-text').selectionEnd===document.querySelector('#handoff-text').value.length"),true);
 await js("document.querySelector('#chars').value=100;document.querySelector('#chars').dispatchEvent(new Event('input'))");assert.equal(await js("document.querySelectorAll('tbody tr').length"),2);
 assert.equal(await js("document.querySelector('#handoff-text').value"),'');
 await js("document.querySelector('#paste').value=CaptionPreflight.sample.replace('quiet','quiet winter');document.querySelector('#run').click()");assert.deepEqual(await js("calls"),['caption-preflight']);
 await js("document.querySelector('#paste').value='bad';document.querySelector('#run').click()");assert.ok(await js("document.querySelector('#results').hidden"));assert.equal(await js("calls.length"),1);
 const actual=q.encodingSample.replace('£12','£18');fs.writeFileSync(path.join(temp,'test.srt'),Buffer.from('\uFEFF'+actual,'utf16le'));const {root}=await call('DOM.getDocument');const {nodeId}=await call('DOM.querySelector',{nodeId:root.nodeId,selector:'#file'});await call('DOM.setFileInputFiles',{nodeId,files:[path.join(temp,'test.srt')]});await wait(()=>js("calls.length===2"));assert.equal(await js("document.querySelector('#title').textContent"),'File: test.srt');
 await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:temp});await js("document.querySelector('#download').click()");const dest=path.join(temp,'caption-preflight-qa.csv');await wait(()=>fs.existsSync(dest));assert.equal(fs.readFileSync(dest,'utf8'),q.report(q.check(actual,100,20,'UTF-16LE (BOM)')));
 await call('DOM.setFileInputFiles',{nodeId,files:[path.join(base,'example-utf16le.srt')]});await wait(()=>js("document.querySelector('#title').textContent==='Fictional example results'"));assert.match(await js("document.querySelector('#encoding').textContent"),/UTF-16LE.*does not convert/);assert.equal(await js("calls.length"),2);assert.match(await js("document.querySelector('#summary').textContent"),/2 cues checked · 0 findings/);
 await call('DOM.setFileInputFiles',{nodeId,files:[path.join(base,'checklist-sample.srt')]});await wait(()=>js("document.querySelector('#encoding').textContent.startsWith('Source bytes: UTF-8.')"));assert.equal(await js("document.querySelector('#title').textContent"),'Fictional example results');assert.equal(await js("calls.length"),2);
 const legacy=path.join(temp,'legacy.srt');fs.writeFileSync(legacy,require(path.join(base,'utf8/convert.js')).example('windows-1252'));
 await call('DOM.setFileInputFiles',{nodeId,files:[legacy]});
 await wait(()=>js("!document.querySelector('#encoding-help').hidden"));
 assert.equal(await js("document.querySelector('#encoding-help a').getAttribute('href')"),'utf8/#convert-title');
 assert.equal(await js("document.querySelector('#results').hidden"),true);
 assert.equal(await js("calls.length"),2);
 await js("document.querySelector('#demo').click()");
 assert.equal(await js("document.querySelector('#encoding-help').hidden"),true);
 // Results are reproducible; failed runs and explicit clearing cannot leave an old exportable result.
 await js("document.querySelector('#gap').value=150;document.querySelector('#gap').dispatchEvent(new Event('input'))");
 assert.match(await js("document.querySelector('#summary').textContent"),/100 characters\/line · 20 CPS · min. 150 ms gap/);
 await js("document.querySelector('#gap').value='';document.querySelector('#gap').dispatchEvent(new Event('input'))");
 assert.equal(await js("document.querySelector('#summary').textContent"),'');
 assert.equal(await js("document.querySelector('#title').textContent"),'Results');
 await js("document.querySelector('#gap').value=0;document.querySelector('#gap').dispatchEvent(new Event('input'))");
 assert.match(await js("document.querySelector('#summary').textContent"),/gap check off/);
 await js("document.querySelector('#clear-input').click();document.querySelector('#gap').value=250;document.querySelector('#gap').dispatchEvent(new Event('input'))");
 assert.equal(await js("document.querySelector('#results').hidden && !document.querySelector('#paste').value && !document.querySelector('#handoff-text').value"),true);
 assert.equal(await js("document.querySelector('#chars').value"),'100');
 await js("document.querySelector('#reset-limits').click()");
 assert.deepEqual(await js("['chars','speed','gap'].map(id=>document.getElementById(id).value)"),['42','20','0']);
 assert.equal(await js("document.querySelector('#results').hidden"),true);
 assert.equal(await js("calls.length"),2);
 await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?example=delivery-gap'});
 await wait(()=>js("document.querySelector('#summary')?.textContent.includes('min. 150 ms gap')"));
 await js("document.querySelector('#reset-limits').click()");
 assert.match(await js("document.querySelector('#summary').textContent"),/42 characters\/line · 20 CPS · gap check off/);
 assert.match(await js("document.querySelector('#title').textContent"),/Fictional delivery brief example/);
 assert.equal(await js("calls.length"),0);
 await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?example=delivery-shortened'});
 await wait(()=>js("document.querySelector('#summary')?.textContent.includes('entered video end')"));
 assert.match(await js("document.querySelector('#rows').textContent"),/200 ms after the entered video end/);
 await js("document.querySelector('#video-end').value='00:00:12,100';document.querySelector('#video-end').dispatchEvent(new Event('input'))");
 assert.match(await js("document.querySelector('#summary').textContent"),/0 findings/);
 await js("document.querySelector('#video-end').value='11.9';document.querySelector('#video-end').dispatchEvent(new Event('input'))");
 assert.equal(await js("document.querySelector('#results').hidden"),true);
 await js("document.querySelector('#clear-input').click()");
 assert.equal(await js("document.querySelector('#video-end').value"),'');
 assert.equal(await js("calls.length"),0);
 console.log('Browser passed: example, rule edit, paste, invalid input, file, private event split and exact CSV.');
 }finally{proc.kill();await new Promise(r=>proc.once('close',r));fs.rmSync(temp,{recursive:true,force:true});server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
