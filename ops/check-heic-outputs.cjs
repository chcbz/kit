'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  const buf=fs.readFileSync(process.argv[5]);
  assert.equal(require('node:crypto').createHash('sha256').update(buf).digest('hex'),'7f8b363e4936c0666a25f64f3a92fda10bd8e5453be4592530b65a55dd98f3f2');
  await p.goto(host+'/tools/heic-still-item-export-count-review/');
  await p.context().setOffline(true);
  const req=[];p.on('request',r=>req.push(r.url()));
  await p.click('#tool-example');
  const load=async()=>{
   await p.setInputFiles('#heic-item-file',{name:'fixture.heic',mimeType:'image/heic',buffer:buf});
   await p.waitForFunction(()=>document.querySelector('#heic-local-status').textContent.includes('loaded'));
   assert.equal(await p.inputValue('#f-exported'),'');
  };
  await load();
  await p.evaluate(()=>{
   window.reads=[];
   for(const key of ['slice','arrayBuffer','text','stream','bytes'])File.prototype[key]=function(){window.reads.push(key);throw Error('unexpected read');};
  });
  const files=names=>p.setInputFiles('#heic-output-files',names.map(name=>({name,mimeType:'application/octet-stream',buffer:Buffer.from(name==='empty.png'?'':'x')})));
  for(const [names,re] of [
   [['private.JPG','._private.JPG','empty.png','side.xmp','batch.zip'],/1 versus 2/],
   [['a.jpeg','b.png'],/matches; identity is not verified/],
   [['a.TIFF','b.avif','c.webp'],/3 versus 2/],
   [['skip.mov','empty.png'],/No output count supplied/]
  ]){
   await files(names);
   await p.click('#tool-run');
   assert.match(await p.inputValue('#tool-output'),re);
   assert.equal(await p.inputValue('#heic-output-files'),'');
   assert.doesNotMatch(await p.textContent('#heic-output-status'),/private/);
  }
  assert.deepEqual(await p.evaluate(()=>window.reads),[]);
  await p.fill('#f-exported','0');await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/0 versus 2/);
  assert.equal(await p.textContent('#heic-output-status'),'');
  await files(['private.jpg','b.png']);await p.click('#tool-example');
  assert.equal(await p.inputValue('#f-exported'),'1');
  assert.equal(await p.textContent('#heic-output-status'),'');
  assert.deepEqual(req,[]);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px offline: public HEIC, old count cleared, skipped files, count only, replacement, manual zero and example reset passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
