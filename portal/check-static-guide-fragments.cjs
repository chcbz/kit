'use strict';
const assert=require('node:assert/strict');
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({javaScriptEnabled:false,viewport:{width:360,height:680},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 const root='https://kit.chcbz.net';
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==root||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
  if(process.argv[4]&&/^\/(zh\/)?collections\/(commerce|media)\/$/.test(u.pathname))
   return r.fulfill({path:process.argv[4]+u.pathname+'index.html',contentType:'text/html'});
  return r.continue();
 });
 for(const lang of ['/','/zh/'])for(const id of ['paste-csv','contact-import','csv-parser-fixtures','windows-zip-names','maximum-duration','ffprobe-srt-duration','reversed-srt-time','m4b-readback-example']){
  const section=['maximum-duration','ffprobe-srt-duration','reversed-srt-time','m4b-readback-example'].includes(id)?'media':'commerce';
  await p.goto(root+lang+'collections/'+section+'/');
  const a=p.locator('a.guide[href$="#'+id+'"]');
  assert.equal(await a.count(),1);
  for(const d of await a.locator('xpath=ancestor::details').all())if(!(await d.evaluate(x=>x.open)))await d.locator(':scope > summary').click();
  await a.click();await p.waitForURL(u=>u.hash==='#'+id);
  assert.equal(new URL(p.url()).hash,'#'+id);
  await p.locator('#'+id).waitFor({state:'visible'});
  console.log(lang,id);
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
