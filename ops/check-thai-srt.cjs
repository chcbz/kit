'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../public/caption-preflight');
const qa=require(root+'/checker.js'),converter=require(root+'/utf8/convert.js');
const fixture=fs.readFileSync(root+'/fictional-glyph-probe.srt');
const bytes=converter.example('windows-874');
const result=converter.convert(bytes,'windows-874');
assert.throws(()=>converter.convert(bytes),/Cannot decode as UTF-8/);
assert.throws(()=>converter.convert(converter.example('utf16'),'windows-874'),/Unicode BOM/);
assert.deepEqual(Buffer.from(result.bytes),fixture);
assert(result.review && result.synthetic && qa.isExample(fixture.toString()));
assert.equal(result.count,2);
assert.match(result.preview,/ทดสอบภาษาไทย/);
const altered=Buffer.from(bytes);
altered[altered.indexOf('123')]=52;
assert(!converter.convert(altered,'windows-874').synthetic);
if(!process.argv[2]) {console.log('Thai encoding checks passed.');process.exit(0);}
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const base='https://kit.chcbz.net/caption-preflight/';
  const p=await browser.newPage({viewport:{width:320,height:640}});
  p.setDefaultTimeout(5000);
  const unexpected=[];
  let offline=false;
  await p.route('**/*',r=>{
   const url=r.request().url();
   if(offline)unexpected.push(url);
   if(offline||!url.startsWith(base)&&!url.endsWith('/pilot.css'))return r.abort();
   return r.continue();
  });
  await p.addInitScript(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  await p.goto(base+'srt-upload-troubleshooting.html#thai-font-test');
  await p.click('a[href*="example=windows-874"]');
  await p.waitForURL(base+'utf8/?example=windows-874#convert-title');
  await p.waitForLoadState('load');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  offline=true;
  const download=async()=>{
   assert.match(await p.innerText('#preview-text'),/ทดสอบภาษาไทย/);
   assert(await p.isDisabled('#download'));
   await p.check('#reviewed');
   const [file]=await Promise.all([p.waitForEvent('download'),p.click('#download')]);
   assert.deepEqual(fs.readFileSync(await file.path()),fixture);
  };
  await download();
  await p.setInputFiles('#source',{name:'private.srt',mimeType:'application/octet-stream',buffer:Buffer.from(bytes)});
  await p.locator('#status').filter({hasText:'Cannot decode as UTF-8'}).waitFor();
  assert(await p.isHidden('#download'));
  await p.selectOption('#source-encoding','windows-874');
  await p.locator('#status').filter({hasText:'Fictional example file'}).waitFor();
  await download();
  assert.equal(await p.evaluate(()=>window.runs),0);
  assert.deepEqual(unexpected,[]);
  console.log('PASS: live Thai preview, manual encoding, offline review and exact UTF-8 copy; examples excluded.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
