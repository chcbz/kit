'use strict';
// Usage: node ops/check-ifc-offline.cjs PLAYWRIGHT CHROMIUM EXTRACTED_FOLDER
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 const root=path.resolve(process.argv[4]);
 const sample=key=>path.join(root,'public/collections/print/ifc-id-'+key+'.csv');
 const data=txt=>({name:'private-project.csv',mimeType:'text/csv',buffer:Buffer.from(txt)});
 try{
  const page=await browser.newPage({viewport:{width:320,height:640},offline:true,acceptDownloads:true});
  const errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});
  page.setDefaultTimeout(4000);
  await page.goto(pathToFileURL(path.join(root,'index.html')).href);
  const before=page.locator('#before'),after=page.locator('#after'),compare=page.locator('#compare');
  const download=async()=>{
   const wait=page.waitForEvent('download');await page.click('#download');
   const file=await wait;
   return fs.readFileSync(await file.path(),'utf8').replaceAll('\r\n','\n');
  };
  const expected=fs.readFileSync(sample('findings'),'utf8').replaceAll('\r\n','\n');
  await page.click('#example');
  A.equal(await download(),expected);
  A.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  await before.setInputFiles(sample('before'));
  A.ok(await page.isHidden('#result'));A.ok(await compare.isDisabled());
  await after.setInputFiles(sample('after'));await compare.click();A.equal(await download(),expected);
  const clean=data(fs.readFileSync(sample('inventory-template'),'utf8').trimEnd()+'\n"private,element",IfcDoor,0000000000000000000009,unchanged\n');
  await before.setInputFiles(clean);await after.setInputFiles(clean);
  await compare.click();A.equal(await download(),expected.split('\n')[0]+'\n');
  A.doesNotMatch(await page.innerText('#result'),/private,element|private-project|000000000/);
  for(const bad of [data([255]),data('bad header'),data('x'.repeat(560001)),sample('after')]){
   await after.setInputFiles(bad);await compare.click();
   await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Incomplete'));
   A.ok(await page.isHidden('#result'));
  }
  await after.setInputFiles(clean);
  await page.evaluate(()=>{File.prototype.arrayBuffer=()=>new Promise(resolve=>{(window.release??=[]).push(resolve)})});
  await compare.click();await page.click('#clear');
  await page.evaluate(()=>window.release.forEach(resolve=>resolve(new ArrayBuffer(0))));
  A.ok(await page.isHidden('#result'));A.ok(await compare.isDisabled());
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  console.log('Offline IFC: 320px, five findings, stable pair, error cases, canceled read, no network requests.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
