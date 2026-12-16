const {readFileSync:read}=require('fs'),assert=require('assert/strict');
const config={playwright:process.argv[2]||'playwright',executable:process.argv[3]};
(async()=>{
const b=await require(config.playwright).chromium.launch({args:['--js-flags=--jitless','--disable-gpu'],executablePath:config.executable});
try{
 const page=await b.newPage({viewport:{width:320,height:632},extraHTTPHeaders:{DNT:'1'}});
 const path='/tools/webvtt-cue-payload-arrow-review/';
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.hostname!=='kit.chcbz.net'||u.pathname.includes('analytics')||!(/\.(css|js)$/.test(u.pathname)||u.pathname===path))return route.abort();
  if(process.env.KIT_VTT_LIVE==='1')return route.continue();
  const file=process.cwd()+'/public'+u.pathname+(u.pathname===path?'index.html':'');
  return route.fulfill({path:file});
 });
 await page.goto('https://kit.chcbz.net'+path);
 await page.context().setOffline(true);
 page.setDefaultTimeout(6500);
 const input=page.locator('#f-source');
 async function check(source,lines){
  await input.fill(source);
  await page.click('#tool-run');
  const result=await page.inputValue('#tool-output');
  for(const line of lines){
   await page.click('#arrow-next');
   const sel=await input.evaluate(f=>[f.value.slice(0,f.selectionStart).split('\n').length,f.value.slice(f.selectionStart,f.selectionEnd),document.activeElement===f]);
   assert.deepEqual(sel,[line,'-->',true]);
   assert.equal(await input.inputValue(),source);
   assert.equal(await page.inputValue('#tool-output'),result);
   assert.match(await page.textContent('#arrow-location'),new RegExp('Line '+line+' '));
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  return result;
 }
 async function trial(source,expected){
  assert.ok(await page.isHidden('#arrow-save'));
  await page.click('#arrow-simulate');
  assert.ok(await page.isVisible('#arrow-save'));
  assert.equal(await input.inputValue(),source);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const [copy]=await Promise.all([page.waitForEvent('download'),page.click('#arrow-save')]);
  assert.equal(copy.suggestedFilename(),'one-change-test.vtt');
  assert.equal(read(await copy.path(),'utf8'),expected);
  return page.textContent('#arrow-summary');
 }
 const missing=read('public/caption-preflight/webvtt-missing-cue-separator-example.vtt','utf8');
 assert.match(await check(missing,[5]),/Cue blocks scanned: 2. Payload lines with a raw arrow: 1/);
 assert.match(await page.textContent('#arrow-location'),/missing blank/);
 assert.match(await trial(missing,missing.replace('Head\n','Head\n\n')),/Test copy: Cue blocks scanned: 3[.] Payload lines with a raw arrow: 0/);
 assert.equal(await page.inputValue('#tool-output').then(x=>x.includes('Cue blocks scanned: 2')),true);

 assert.match(await check(missing.replace('Head\n','Head\n\n'),[]),/Cue blocks scanned: 3. Payload lines with a raw arrow: 0/);
 await page.click('#arrow-next');assert.match(await page.textContent('#arrow-location'),/No flagged/);
 const track='WEBVTT\n\n00:00.000 --> 00:02.000\nFirst --&gt; second --> third\nOnly --&gt; here\n';
 await check(track,[4,4]);
 assert.match(await trial(track,track.replace('second -->','second --&gt;')),/Test copy: Cue blocks scanned: 1[.] Payload lines with a raw arrow: 0/);
 await input.fill(track.replace('second','updated'));
 assert.ok(await page.isHidden('#arrow-save'));
 assert.equal(await page.textContent('#arrow-summary'),'');
 await check('WEBVTT\n\n00:00.000 --> 00:01.000\nTest\n00:75.000 --> 00:76.000\nMore',[5]);
 await page.click('#arrow-simulate');
 assert.match(await page.textContent('#arrow-summary'),/could not be checked/);
 assert.ok(await page.isHidden('#arrow-save'));

 const multiple='WEBVTT\n\nNOTE ignored -->\n\n00:00.000 --> 00:02.000\nA --&gt; 猫🎤 --> B --> C\nD --> E';
 const result=await check(multiple,[]);
 assert.match(result,/Payload lines with a raw arrow: 2\./);
 const start=multiple.indexOf('--> B'),middle=multiple.indexOf('--> C'),last=multiple.indexOf('--> E');
 for(const [direction,at] of [['prev',last],['next',start],['next',middle],['prev',start],['prev',last]]){
  await page.click('#arrow-'+direction);
  assert.deepEqual(await input.evaluate(f=>[f.selectionStart,f.selectionEnd]),[at,at+3]);
  assert.equal(await input.inputValue(),multiple);
 }
 await page.click('#arrow-next');
 assert.match(await trial(multiple,multiple.replace('--> B','--&gt; B')),/Test copy: Cue blocks scanned: 1[.] Payload lines with a raw arrow: 2/);
 await page.click('#arrow-next');
 await trial(multiple,multiple.replace('--> C','--&gt; C'));
 assert.equal(await page.inputValue('#tool-output'),result);
 const [file]=await Promise.all([page.waitForEvent('download'),page.click('#tool-review-csv')]);
 assert.deepEqual(read(await file.path(),'utf8').trim().split(/\r?\n/).slice(1),['5,6,raw_arrow_in_payload','5,7,raw_arrow_in_payload']);
 await input.fill(track);
 assert.equal(await page.textContent('#arrow-location'),'');
 await page.click('#tool-run');await page.click('#arrow-next');
 assert.equal(await input.evaluate(f=>f.selectionStart),track.indexOf('--> third'));
 await check(track+'猫🎤 --> word\n'.repeat(80),[4,6]);
 for(let i=0;i<79;i++)await page.locator('#arrow-next').evaluate(b=>b.click());
 assert.match(await page.textContent('#arrow-location'),/Line 85 \(81 of 81\)/);
 console.log('last selection scroll:',await input.evaluate(f=>[f.scrollTop,f.scrollHeight,f.clientHeight]));
 assert.deepEqual(errors,[]);console.log('PASS',process.env.KIT_VTT_LIVE==='1'?'live':'stage', '320px previous/next and line-only CSV, mixed escapes, missing separator, repaired, wrap, 81st line, text unchanged');
}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
