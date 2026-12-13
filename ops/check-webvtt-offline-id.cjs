'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.argv[2]||'playwright');
const base='https://kit.chcbz.net/caption-preflight/';
(async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'kit-id-check-'));
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:660},acceptDownloads:true,serviceWorkers:'block'});
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  const errors=[],external=[];
  let offline=false;
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/,r=>{
   const req=r.request(),u=new URL(req.url());
   if(offline){external.push(u.origin);return r.abort();}
   if(!u.href.startsWith(base)||req.method()!=='GET')return r.abort();
   if(process.argv[4]&&/\/(webvtt-for-html-video.html|webvtt-native-text-smoke-test.txt)$/.test(u.pathname))
    return r.fulfill({path:process.argv[4]+'/public'+u.pathname});
   return r.continue();
  });
  await p.goto(base+'webvtt-for-html-video.html#find-all-cue-matches');
  const link=p.getByRole('link',{name:'Download the offline cue ID check (HTML)'});
  const local=path.join(tmp,'webvtt-native-text-smoke-test.html');
  const href='webvtt-native-text-smoke-test.txt';
  assert.equal(await link.getAttribute('href'),href);
  assert.equal(await link.getAttribute('download'),path.basename(local));
  if(process.argv[4]){
   // Native downloads bypass interception. Exercise the staged artifact directly.
   await fs.copyFile(path.join(process.argv[4],'public/caption-preflight',href),local);
  }else{
   const [download]=await Promise.all([p.waitForEvent('download'),link.click()]);
   assert.equal(download.suggestedFilename(),path.basename(local));
   await download.saveAs(local);
   assert.deepEqual(await fs.readFile(local),await fs.readFile(path.join(__dirname,'../public/caption-preflight',href)));
  }
  const fixtures=[];
  for(const type of ['repeated','renumbered']){
   const response=await p.request.get(base+'joined-webvtt-'+type+'-cue-ids.vtt');
   assert.equal(response.status(),200);fixtures.push(await response.body());
  }
  offline=true;await p.context().setOffline(true);await p.goto(pathToFileURL(local).href);
  await p.click('#id-demo');
  await p.waitForSelector('#id-demo:enabled');
  const demo=await p.textContent('#result');
  assert.match(demo,/IDs 1 and 1 — lookup "1"[\s\S]*Matching positions: 1, 2\./);
  assert.match(demo,/IDs 1 and 2 — lookup "2"[\s\S]*returned cue position 2\./);
  const inspect=async(buffer,id)=>{
   await p.setInputFiles('#file',{name:'PRIVATE.vtt',mimeType:'text/vtt',buffer});
   assert.match(await p.textContent('#result'),/Inputs changed/);
   await p.fill('#cue-id',id);
   await p.click('#lookup');
   await p.waitForFunction(()=>!document.querySelector('#lookup').disabled);
   assert.equal(await p.locator('video').count(),0);
   const result=await p.textContent('#result');
   assert.doesNotMatch(result,/PRIVATE|caption|Secret|script/i);
   return result;
  };
  assert.match(await inspect(fixtures[0],'1'),/matching IDs: 2\.\ngetCueById returned cue position 1\.\nMatching positions: 1, 2\./);
  assert.match(await inspect(fixtures[1],'1'),/matching IDs: 1\.\ngetCueById returned cue position 1\./);
  assert.match(await inspect(fixtures[1],'2'),/returned cue position 2/);
  assert.match(await inspect(fixtures[0],'2'),/matching IDs: 0\.\ngetCueById returned null/);
  const many=Buffer.from('WEBVTT\n\n'+('Secret\n00:00.000 --> 00:01.000\nPRIVATE\n\n').repeat(51));
  assert.match(await inspect(many,'Secret'),/matching IDs: 51\.[\s\S]*First 50 matching positions: .*49, 50\.$/);
  assert.match(await inspect(many,'secret'),/returned null/);
  assert.match(await inspect(many,''),/nonempty cue ID/);
  assert.match(await inspect(Buffer.from('WEBVTT\n\n'),'1'),/No native cues loaded/);
  assert.match(await inspect(Buffer.from([255]),'1'),/UTF-8/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS offline native lookup: duplicate, unique, missing, case, 51 matches, empty track, encoding, no HTTP.');
 }finally{await b.close();await fs.rm(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
