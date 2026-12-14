'use strict';
// Run from the built site root. All responses come from public/; no analytics transport.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const root=path.resolve('public'),site='https://kit.chcbz.net';
const music='music-usage-cue-sheet',feed='podcast-rss-duplicate-enclosure-urls';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3],args:['--disable-gpu']});
 try{
  const jobs=fs.readdirSync(root+'/tools').filter(id=>{
   const file=root+'/tools/'+id+'/index.html';
   return fs.existsSync(file)&&(id===feed||fs.readFileSync(file,'utf8').includes('data-kit-demo='));
  });
  assert(jobs.includes(music)&&jobs.includes(feed));
  if(process.env.KIT_ONLY_AUDIO==='1')jobs.splice(0,jobs.length,music,feed);
  const pages=jobs.length, failures=[];
  let demos=0,controls=0,imports=0;
  async function worker(){
   const p=await b.newPage({viewport:{width:360,height:760},serviceWorkers:'block'});
   await p.route('**/*',r=>{
    const u=new URL(r.request().url()),file=path.join(root,u.pathname,u.pathname.endsWith('/')?'index.html':'');
    if(u.origin!==site||!file.startsWith(root+'/')||!fs.existsSync(file)||/analytics|\/api\//.test(u.pathname))return r.abort();
    return r.fulfill({path:file});
   });
   p.setDefaultTimeout(5000);
   p.on('dialog',d=>d.accept());
   await p.addInitScript(()=>{
    window.realRuns=0;
    document.addEventListener('kit:real-tool-run',()=>window.realRuns++,true);
   });
   const check=async(label,expected=0)=>{
    const count=await p.evaluate(()=>window.realRuns);
    if(count!==expected)failures.push(label+': expected '+expected+' run events, saw '+count);
    await p.evaluate(()=>window.realRuns=0);
   };
   while(jobs.length){
    const id=jobs.shift();
    await p.goto(site+'/tools/'+id+'/');
    assert.equal(await p.locator('main[data-ga4]').count(),1,id);
    for(const btn of await p.locator('[data-kit-demo]').all()){
     const key=await btn.getAttribute('data-kit-demo');
     assert(await btn.isEnabled(),id+': '+key);
     await btn.evaluate(e=>e.click());
     if(id==='protobuf-field-mask-json-path-preview'&&['underscoreDigit','doubleUnderscore'].includes(key)){
      assert.match(await p.textContent('#tool-status'),/round-trippable/);
     }else{
      assert(await p.isVisible('#tool-result'),id+': '+key);
     }
     await check(id+'/'+key);
     demos++;
    }
    if(id===feed){
     for(const file of ['tools/'+feed+'/fictional-enclosures.rss','collections/media/fictional-podcast-enclosures-corrected.rss']){
      await p.setInputFiles('#podcast-rss-file',path.join(root,file));
      await p.waitForFunction(()=>document.querySelector('#podcast-rss-file-status').textContent.includes('RSS loaded'));
      await p.click('#tool-run');
      assert((await p.inputValue('#tool-output')).includes('groups: '+(file.startsWith('tools/')?'1':'0')+'.'));
      await check(file);
      imports++;
     }
    }
    if(id===music||id===feed){
     const src=p.locator('#f-src');
     await src.fill((await src.inputValue()).replace(id===music?'0:50':'ep-003',id===music?'0:51':'ep-004'));
     await p.click('#tool-run');
     await check(id+' control',1);
     controls++;
    }
   }
  }
  await Promise.all([worker(),worker(),worker()]);
  assert.equal(controls,2);assert.equal(imports,2);assert(demos>0);
  console.log({pages,demos,imports,controls});
  assert.deepEqual(failures,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
