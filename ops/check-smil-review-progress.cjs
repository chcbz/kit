'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',path='/tools/epub-smil-audio-clip-continuity-review/',stage=process.argv[4];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:720},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   const file=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(file)?r.fulfill({path:file}):r.continue();
  });
  await p.goto(site+path);
  const book=await p.request.get(site+path+'fictional-overlay-selection.epub');
  assert(book.ok());
  const buffer=await book.body();
  await p.context().setOffline(true);
  const pick=p.locator('#epub-smil-member'),next=p.locator('#smil-next'),progress=p.locator('#smil-progress');
  const summary=p.locator('#smil-summary');
  const checkRows=async rows=>{
   const [file]=await Promise.all([p.waitForEvent('download'),summary.click()]);
   assert.equal(file.suggestedFilename(),'smil-member-summary.csv');
   assert.equal(fs.readFileSync(await file.path(),'utf8'),[
    'manifest_position,status,audio_clips,compared_pairs,gaps,overlaps,nonpositive_intervals,unverified_boundaries,omitted_clip_ends',
    ...rows,''].join('\r\n'));
  };
  const open=async()=>{
   await p.setInputFiles('#epub-smil-continuity-file',{name:'local.epub',mimeType:'application/epub+zip',buffer});
   await pick.waitFor({state:'visible'});assert(await summary.isDisabled());assert.match(await progress.innerText(),/^0 of 2/);assert(await next.isDisabled());
  };
  await open();
  await pick.selectOption('1');await p.click('#tool-run');await p.click('#tool-run');
  assert.match(await progress.innerText(),/^1 of 2/);assert(await next.isEnabled());
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await checkRows(['1,unchecked,,,,,,,','2,checked,5,3,0,0,0,0,0']);
  await next.click();assert.equal(await pick.inputValue(),'0');assert(await p.isHidden('#tool-result'));assert(await next.isDisabled());
  await p.click('#tool-run');assert.match(await progress.innerText(),/^2 of 2/);assert(await next.isDisabled());
  assert.match(await p.inputValue('#tool-output'),/findings: 2/);
  await checkRows(['1,checked,5,3,1,1,0,0,0','2,checked,5,3,0,0,0,0,0']);
  await open();await pick.selectOption('0');await p.click('#tool-run');await next.click();
  assert.equal(await pick.inputValue(),'1');assert.match(await progress.innerText(),/^1 of 2/);
  await p.click('#tool-example');assert(await pick.isHidden());assert(await summary.isDisabled());
  await open();
  const opf='<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><manifest><item id="a" href="absent.smil" media-type="application/smil+xml"/><item id="b" href="private.smil" media-type="application/smil+xml"/></manifest><spine/></package>';
  const xml='<smil xmlns="http://www.w3.org/ns/SMIL" version="3.0"><body><seq>'+
   ['clipBegin="0s"','clipBegin="1s" clipEnd="1s"','clipBegin="2s" clipEnd="4s"'].map(t=>'<par><text src="doc.xhtml"/><audio src="a.mp3" '+t+'/></par>').join('')+'</seq></body></smil>';
  const custom=require('./epub-opf-fixture.cjs')(opf,{members:[['EPUB/private.smil',xml,8]]});
  await p.setInputFiles('#epub-smil-continuity-file',{name:'secret.epub',mimeType:'application/epub+zip',buffer:custom});
  await progress.filter({hasText:'0 of 1'}).waitFor();
  await pick.selectOption('0');await p.click('#tool-run');
  await checkRows(['2,checked,3,0,0,0,1,2,1']);
  console.log('Summary CSV: unchecked vs zero, duplicate run, skipped and unverified members, no paths.');
  console.log('Offline 320px: unique member progress, forward and wrap, report clearing, completion, book and sample reset.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
