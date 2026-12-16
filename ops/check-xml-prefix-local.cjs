'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await browser.newPage({viewport:{width:320,height:700},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  page.setDefaultTimeout(4500);
  await page.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(route.request().method()!=='GET'||u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const file=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(file)?route.fulfill({path:file}):route.continue();
  });
  await page.goto(host+'/tools/xml-encoding-prefix-declaration-review/');
  await page.context().setOffline(true);
  const select=buffer=>page.setInputFiles('#xml-prefix-file:enabled',{name:'PRIVATE.xml',mimeType:'text/xml',buffer});
  const status=page.locator('#xml-prefix-status');
  const xml=label=>'\ufeff<?xml version="1.0" encoding="'+label+'"?><r>PRIVATE</r>';
  for(const [label,encoding,match] of [['ISO-8859-1','utf8',/differs/],['UTF-8','utf8',/consistent/],['UTF-16','utf16le',/consistent/]]){
    await select(Buffer.from(xml(label),encoding));
    await status.filter({hasText:'label found'}).waitFor();
    assert.equal(await page.inputValue('#f-declared'),label);
    await page.click('#tool-run');
    assert.match(await page.inputValue('#tool-output'),match);
    assert.doesNotMatch(await page.inputValue('#tool-output'),/PRIVATE/);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await select(Buffer.from('zip'));
  await status.filter({hasText:'Could not'}).waitFor();
  assert(await page.isDisabled('#tool-run'));
  for(const id of ['f-hex','f-declared','tool-output'])assert.equal(await page.inputValue('#'+id),'');
  await page.fill('#f-hex','3c 3f 78 6d');
  assert(await page.isEnabled('#tool-run'));
  await page.evaluate(()=>{const read=Blob.prototype.arrayBuffer;Blob.prototype.arrayBuffer=function(){return new Promise(resolve=>{window.resumeFile=()=>resolve(read.call(this));});};});
  await select(Buffer.from(xml('UTF-8')));
  await page.waitForFunction(()=>!!window.resumeFile);
  await page.fill('#f-hex','fe ff 00 3c');
  await page.evaluate(()=>window.resumeFile());
  await page.waitForTimeout(100);
  assert.equal(await page.inputValue('#f-hex'),'fe ff 00 3c');
  console.log('XML offline: conflicting, matching, invalid and stale reads passed');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
