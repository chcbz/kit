'use strict';
const {chromium}=require(process.argv[2]);
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const origin='https://kit.chcbz.net',stage=process.env.KIT_TEST_PORTAL_OUT;
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'kit-caption-review-'));
 const files=['cue.SRT','note.txt','large.srt'].map(name=>path.join(dir,name));
 try{
  const cue='1\n00:00:01,000 --> 00:00:03,000\nFictional drop check.\n';
  await Promise.all(files.map((f,i)=>fs.writeFile(f,i===2?Buffer.alloc(524289):cue)));
  const p=await browser.newPage({viewport:{width:1100,height:800},serviceWorkers:'block'});
  p.setDefaultTimeout(4000);
  await p.addInitScript(()=>{Object.defineProperty(navigator,'doNotTrack',{value:'1'});window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  const requests=[];let offline=false;
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(offline)requests.push(u.pathname);
   if(offline||req.method()!=='GET'||u.origin!==origin||u.pathname.includes('analytics')||u.pathname.startsWith('/api/'))return r.abort();
   if(stage&&u.pathname.startsWith('/caption-preflight/'))return r.fulfill({path:stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'')});
   return r.continue();
  });
  await p.goto(origin+'/caption-preflight/');
  await p.context().setOffline(true);offline=true;
  const client=await p.context().newCDPSession(p);
  const drop=async paths=>{
   const rect=await p.locator('#caption-input-heading').boundingBox();
   for(const type of ['dragEnter','dragOver','drop'])
    await client.send('Input.dispatchDragEvent',{type,x:rect.x+15,y:rect.y+10,data:{items:[],files:paths,dragOperationsMask:1}});
  };
  await drop([files[0]]);
  await p.waitForSelector('#results:visible');
  assert.match(await p.innerText('#encoding'),/UTF-8/);
  assert.match(await p.innerText('#title'),/cue.SRT/);
  const [report]=await Promise.all([p.waitForEvent('download'),p.click('#download')]);
  assert.match(await fs.readFile(await report.path(),'utf8'),/No findings/);
  for(const invalid of [[files[0],files[1]],[files[1]],[files[2]]]){
   await drop(invalid);
   assert.ok(await p.isHidden('#results'));
   assert.match(await p.innerText('#error'),invalid[0]===files[2]?/too large/:/one .srt/);
  }
  assert.equal(await p.evaluate(()=>window.runs),1);
  await p.setInputFiles('#file',files[0]);await p.waitForSelector('#results:visible');
  assert.equal(await p.evaluate(()=>window.runs),2);
  assert.equal(await p.locator('.dragging').count(),0);
  assert.deepEqual(requests,[]);
  console.log('Native Chromium file drop, CSV, rejection, picker recovery, local events and offline checks passed.');
 }finally{
  await browser.close();for(const f of files)await fs.rm(f,{force:true});await fs.rmdir(dir);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
