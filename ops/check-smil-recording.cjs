'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const site='https://kit.chcbz.net',path='/tools/epub-smil-audio-clip-continuity-review/';
const mode=process.argv[4],offline=mode&&mode!=='live';
const sample='public'+path+'fictional-overlay-selection.epub';
const audio=Buffer.alloc(6083,65);
const book=require('./epub-opf-fixture.cjs')(
 '<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><manifest>'+
 '<item id="s" href="ch.smil" media-type="application/smil+xml"/>'+
 '<item id="a" href="audio/Private%20name.opus" media-type="audio/ogg"/>'+
 '<item id="b" href="missing.mp3" media-type="audio/mpeg"/>'+
 '<item id="c" href="https://example.org/test" media-type="audio/mpeg"/>'+
 '<item id="d" href="encrypted.mp3" media-type="audio/mpeg"/></manifest><spine/></package>',
 {members:[['EPUB/ch.smil',fs.readFileSync('public'+path+'fictional-clip-contiguous.smil'),8],
 ['EPUB/audio/Private name.opus',audio,8],['EPUB/encrypted.mp3',audio,0,1]]});
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3],args:['--disable-gpu']});
 try{
  const p=await b.newPage({viewport:{width:320,height:720},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(r.request().method()!=='GET')return r.abort();
   if(offline&&u.protocol==='file:')return r.continue();
   if(offline||u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(mode==='live')return r.continue();
   return r.fulfill({path:'public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'')});
  });
  await p.goto(offline?pathToFileURL(mode+'/index.html').href:site+path);
  await p.context().setOffline(true);
  const input='#epub-smil-continuity-file',track='#smil-audio-member',report=p.locator('#smil-audio-status');
  await p.setInputFiles(input,{name:'test.epub',mimeType:'application/epub+zip',buffer:book});
  await p.click('#smil-audio-pair summary');
  await p.selectOption(track,'0');
  assert.equal(await p.locator(track+' option').count(),2);
  assert.match(await p.locator(track+' option').last().textContent(),/Private name/);
  for(const [buffer,pattern] of [[Buffer.alloc(40000),/33917 bytes smaller/],[audio,/CRC-32 match the directory/],[Buffer.alloc(audio.length,66),/different CRC-32/]]){
   await p.setInputFiles('#smil-audio-original',{name:'Private.opus',mimeType:'audio/ogg',buffer});
   await p.click('#smil-compare-audio');
   await report.filter({hasText:pattern}).waitFor();
   assert.doesNotMatch(await report.innerText(),/Private/);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.click('#smil-batch');await p.locator('#smil-progress').filter({hasText:'1 of 1'}).waitFor();
  assert.match(await report.innerText(),/different CRC-32/);
  await p.setInputFiles(input,sample);
  await report.filter({hasText:'No supported local audio'}).waitFor();
  assert(await p.isDisabled('#smil-compare-audio'));
  assert.equal(await p.inputValue('#smil-audio-original'),'');
  await p.setInputFiles(input,'public'+path+'three-tones.epub');
  await p.selectOption(track,'0');
  await p.setInputFiles('#smil-audio-original','ops/smil-tones.mp3');
  await p.click('#smil-compare-audio');
  await report.filter({hasText:'CRC-32 match the directory'}).waitFor();
  await p.click('#tool-example');
  assert(await p.isDisabled(track));
  assert.deepEqual(errors,[]);
  console.log('SMIL recording size, CRC, skipped entries, timing and resets passed');
 }finally{await b.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
