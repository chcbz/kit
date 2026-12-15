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
  await p.goto(host+'/tools/odf-root-media-type-agreement-review/');
  const path='/tools/odf-first-mimetype-zip-member-readback/';
  await p.click('a[href="'+path+'"]');
  await p.waitForURL(host+path);
  await p.context().setOffline(true);
  const requests=[];
  p.on('request',r=>requests.push(r.url()));
  const choose=buffer=>p.setInputFiles('#odf-file',{name:'sample.ods',mimeType:'application/vnd.oasis.opendocument.spreadsheet',buffer});
  // LibreOffice/core sc/qa/unit/data/ods/CommentTextHAlign.ods, Git blob 2132779cb76aaf1216b8ae48c0be41ccd88ce1b4
  const book=fs.readFileSync(process.argv[5]);
  for(const [offset,value,n,msg] of [[8,0,84,'Findings: 0'],[8,8,38,'not stored'],[28,4,38,'extra field'],[30,65,38,'not mimetype'],[6,8,38,'data-descriptor']]){
    const bytes=Buffer.from(book);bytes[offset]=value;
    await choose(bytes);
    await p.locator('#odf-status').filter({hasText:'Loaded '+n+' opening'}).waitFor();
    assert.equal((await p.inputValue('#f-data')).replaceAll(' ',''),bytes.subarray(0,n).toString('hex'));
    await p.click('#tool-run');
    const out=await p.inputValue('#tool-output');
    assert(out.includes(msg),out);
    if(n===84)assert(out.includes('application/vnd.oasis.opendocument.spreadsheet'));
  }
  const old=await p.inputValue('#f-data');
  await choose(book.subarray(0,83));
  await p.locator('#odf-status').filter({hasText:'Incomplete'}).waitFor();
  assert.equal(await p.inputValue('#f-data'),old);
  assert(await p.isDisabled('#tool-run'));
  assert(await p.isHidden('#tool-result'));
  await p.click('#tool-example');
  assert(await p.isEnabled('#tool-run'));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(requests,[]);
  console.log('320px offline: ODS prefix and four mutations, short file, reset, no network.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
