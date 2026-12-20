// After building: node ops/check-smil-batch.cjs [playwright] [chromium] [live|offline-directory]
'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const site='https://kit.chcbz.net',path='/tools/epub-smil-audio-clip-continuity-review/';
const mode=process.argv[4],offline=mode&&mode!=='live';
const sample='public'+path+'fictional-overlay-selection.epub';
const xml='<smil xmlns="http://www.w3.org/ns/SMIL" version="3.0"><body><seq>'+
 [1,2].map(n=>'<par><text src="doc.xhtml"/><audio src="a.mp3" clipBegin="'+n+'s" clipEnd="'+(n+1)+'s"/></par>').join('')+'</seq></body></smil>';
const names=Array.from({length:12},(_,i)=>'private-'+i+'.smil');
const opf='<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><manifest>'+
 names.map((name,i)=>'<item id="s'+i+'" href="'+name+'" media-type="application/smil+xml"/>').join('')+'</manifest><spine/></package>';
const buffer=require('./epub-opf-fixture.cjs')(opf,{members:names.map((x,i)=>['EPUB/'+x,i===2?'<broken>':i===3?xml.replace(/<par>.*<\/par>/,''):i===4?xml.replace(/<audio [^>]+>/g,''):xml,8])});
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3],args:['--disable-gpu','--js-flags=--jitless']});
 try{
  const p=await b.newPage({viewport:{width:320,height:720},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(offline&&u.protocol==='file:')return r.continue();
   if(offline||u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(mode==='live')return r.continue();
   return r.fulfill({path:'public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'')});
  });
  await p.goto(offline?pathToFileURL(mode+'/index.html').href:site+path);
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  const file='#epub-smil-continuity-file',batch='#smil-batch',status='#epub-smil-continuity-status';
  // Keep long guides below the controls. Test both shipped examples after
  // moving their buttons outside the form, including the sample exclusion.
  const positions=await p.evaluate(()=>['#epub-smil-continuity-file','#tool-run','#smil-examples']
    .map(key=>document.querySelector(key).getBoundingClientRect().top));
  assert.ok(positions[0]<positions[1]&&positions[1]<positions[2]);
  assert.ok(positions[0]<2*720,'File chooser is more than two screens down');
  for(const [key,expected] of [['smilContinuousControl',/findings: 0/],['smilUnverified',/unsupported boundaries: 1; findings: 0/]]){
    await p.click('[data-kit-demo="'+key+'"]');
    assert.match(await p.inputValue('#tool-output'),expected);
  }
  assert.equal(await p.evaluate(()=>window.runs),0);
  const open=async data=>{await p.setInputFiles(file,data);await p.waitForSelector(batch+':enabled')};
  const custom={name:'book.epub',mimeType:'application/epub+zip',buffer};
  const progress=()=>p.innerText('#smil-progress');
  const pairTotals=/Checked members only. Clips: 6; compared pairs: 4; gaps: 1; overlaps: 1/;
  const done=()=>p.locator(status).filter({hasText:'Batch complete'}).waitFor();
  await open('public'+path+'three-tones.epub');
  assert.match(await progress(),/Unchecked: 2\. Partial coverage\. No reports yet/);
  await p.click(batch);await done();
  assert.match(await progress(),pairTotals);
  assert.doesNotMatch(await progress(),/Partial coverage/);
  await p.click('#smil-revisit');await p.click('#tool-run');
  assert.match(await progress(),pairTotals);
  await open(sample);await p.click(batch);await done();
  assert.match(await p.innerText('#smil-progress'),/^2 of 2.*Flagged: 1 of 2/);
  assert.equal(await p.evaluate(()=>window.runs),0);
  await p.click('#smil-revisit');await p.click('#tool-run');assert.match(await p.inputValue('#tool-output'),/0\.2 s gap/);
  await open(custom);await p.click(batch);await done();
  assert.match(await p.innerText('#smil-progress'),/^9 of 12.*Read errors: 1/);
  assert.ok((await progress()).includes('Unchecked: 2. Partial coverage. Checked members only. Clips: 14; compared pairs: 7'));
  assert.equal(await p.evaluate(()=>window.runs),offline?0:1);
  assert(await p.isHidden('#tool-result'));assert(await p.isEnabled(batch));
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#smil-summary')]);
  const rows=fs.readFileSync(await dl.path(),'utf8').trim().split('\r\n');
  assert.equal(rows.length,13);assert(!rows.join('').includes('private'));
  assert.equal(rows[3],'3,read_error,,,,,,,');assert.equal(rows[11],'11,unchecked,,,,,,,');
  assert.equal(rows[4],'4,no_par,0,0,0,0,0,0,0');
  assert.equal(rows[5],'5,no_direct_audio,0,0,0,0,0,0,0');
  assert.match(await p.innerText('#smil-progress'),/Flagged: 2 of 9/);
  assert.equal(rows[10],'10,checked,2,1,0,0,0,0,0');
  await p.click(batch);await done();assert(await p.isDisabled(batch));
  assert.match(await p.innerText('#smil-progress'),/^11 of 12.*Read errors: 1/);
  assert.ok((await progress()).includes('Unchecked: 0. Partial coverage. Checked members only. Clips: 18; compared pairs: 9'));
  assert.equal(await p.evaluate(()=>window.runs),offline?0:2);
  for(const message of ['No SMIL par elements','No direct SMIL audio child']){
    await p.click('#smil-revisit');await p.click('#tool-run');
    assert.ok((await p.inputValue('#tool-output')).includes(message));
  }
  await open(custom);
  await p.evaluate(()=>{document.querySelector('#smil-batch').click();document.querySelector('#smil-stop').click()});
  await p.locator(status).filter({hasText:'Stopped.'}).waitFor();
  assert.match(await p.innerText('#smil-progress'),/^1 of 12/);
  await p.evaluate(()=>{document.querySelector('#smil-batch').click();document.querySelector('#tool-example').click()});
  await p.waitForSelector('#epub-smil-member',{state:'hidden'});
  await open(sample);await p.click(batch);await done();
  assert.match(await p.innerText('#smil-progress'),/^2 of 2.*Flagged: 1 of 2/);
  const variants=[xml.replace('clipEnd="2s"','clipEnd="1.5s"'),
    xml.replace('clipEnd="2s"','clipEnd="2.5s"'),xml.replace(' clipEnd="3s"',''),
    xml.replace(/<par>.*<\/par>/,''),xml.replace('clipEnd="2s"','clipEnd="2.1s"')];
  const mixed=require('./epub-opf-fixture.cjs')(opf,{members:names.map((x,i)=>['EPUB/'+x,variants[i]||xml,8])});
  await open({...custom,buffer:mixed});await p.click(batch);await done();
  const filter=p.locator('#smil-filter'),revisit=p.locator('#smil-revisit'),picker=p.locator('#epub-smil-member');
  const save=async()=>{
    const [d]=await Promise.all([p.waitForEvent('download'),p.click('#smil-summary')]);
    return fs.readFileSync(await d.path(),'utf8');
  };
  const before=await save();
  const jump=async index=>{
    await revisit.click();await p.waitForSelector('#tool-run:enabled');
    assert.equal(await picker.inputValue(),String(index));
  };
  await filter.selectOption('overlap');
  assert.match(await p.innerText('#smil-matches'),/Matching members: 2/);
  await jump(1);await jump(4);await jump(1);
  await filter.selectOption('gap');await jump(0);
  assert.ok(await revisit.isDisabled());
  assert.match(await p.innerText('#smil-matches'),/including current/);
  await filter.selectOption('end');await jump(2);
  await filter.selectOption('empty');await jump(3);
  await filter.selectOption('interval');assert.ok(await revisit.isDisabled());
  assert.match(await p.innerText('#smil-matches'),/Matching members: 0/);
  assert.equal(await save(),before);
  await open(sample);assert.equal(await filter.inputValue(),'all');assert.ok(await filter.isDisabled());
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=320));
  assert.deepEqual(errors,[]);
  console.log('Batch cap, errors, resume, stop, reset, privacy, sample and action count OK:',mode||'local');
 }finally{await b.close()}
})();
