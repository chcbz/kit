'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const {chromium}=require(process.argv[2]||'playwright');
const origin=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
const book=require('./epub-opf-fixture.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:360,height:640},acceptDownloads:true});
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  let denied=0;
  await page.route('**/*',route=>{
   const req=route.request();
   if(new URL(req.url()).origin===origin&&req.method()==='GET')return route.continue();
   denied++;return route.abort();
  });
  await page.goto(origin+'/collections/print/epub-container-and-isbn-handoff.html');
  await page.getByRole('link',{name:'Open the extracted OPF locally'}).click();
  assert.equal(new URL(page.url()).hash,'#opf-identifier-input');
  const [download]=await Promise.all([page.waitForEvent('download'),
   page.getByRole('link',{name:'Download the fictional missing-reference OPF'}).click()]);
  const fixture=await fs.readFile(await download.path(),'utf8');
  await page.locator('main').evaluate(main=>{window.runs=0;main.addEventListener('kit:real-tool-run',()=>window.runs++);});
  const variants=[];
  for(const [prefix,variant,diagnostic] of [
    ['alternate Dublin Core prefix','<d:identifier',/other than dc: 2/],
    ['prefixed OPF package','<opf:package',/Package prefix: explicit/]
  ]){
   const link=page.getByRole('link',{name:prefix,exact:true});
   assert.ok(await link.evaluate(a=>a.hasAttribute('download')));
   const url=new URL(await link.getAttribute('href'),page.url());
   assert.equal(url.origin,origin);
   assert.match(url.pathname,/^\/tools\/epub-package-identifier-reference-readback\/fictional-[a-z-]+\.opf$/);
   // Use the test client, never relax the tool's connect-src policy.
   const response=await context.request.get(url.href,{maxRedirects:0});
   assert.equal(response.status(),200);
   const xml=await response.text();
   assert.ok(xml.includes(variant));
   variants.push([xml,diagnostic]);
  }
  const [archive]=await Promise.all([page.waitForEvent('download'),
   page.getByRole('link',{name:'Download the prefixed container example'}).click()]);
  const archived=await fs.readFile(await archive.path());
  await context.setOffline(true);
  const status=page.locator('#identifier-opf-status'),run=page.locator('#tool-run'),out=page.locator('#tool-output');
  const load=async(text,message)=>{
   await page.locator('#identifier-opf-file').setInputFiles({name:'PRIVATE.opf',mimeType:'application/xml',buffer:Buffer.from(text)});
   await status.getByText(message).waitFor();
  };
  const check=async(text,message)=>{
   await load(text,/loaded locally/);await run.click();
   assert.match(await out.inputValue(),message);
  };
  await check(fixture,/No supplied dc:identifier ID/);
  assert.equal(await page.evaluate(()=>window.runs),0);
  for(const [xml,diagnostic] of variants){
   await check(xml,/No supplied dc:identifier ID/);
   assert.match(await status.textContent(),diagnostic);
   assert.equal(await page.inputValue('#f-ids'),'vendor-id\npublication-id');
   assert.equal(await page.evaluate(()=>window.runs),0);
  }
  const openBook=async(buffer,message)=>{
   await page.locator('#identifier-opf-file').setInputFiles({name:'PRIVATE.epub',mimeType:'application/epub+zip',buffer});
   await status.getByText(message).waitFor();
   assert.doesNotMatch(await status.innerText(),/PRIVATE|urn:kit/);
  };
  await openBook(archived,/Container prefix: explicit.*Package prefix: explicit.*other than dc: 2/);
  await run.click();assert.match(await out.inputValue(),/No supplied/);
  assert.equal(await page.evaluate(()=>window.runs),0);
  for(const [data,message] of [
   [book(fixture,{duplicate:true}),/duplicate ZIP/],
   [book(fixture,{wrongCRC:true}),/CRC/],
   [book(fixture,{listed:'absent.opf'}),/absent/],
   [book(fixture,{listed:'../x.opf'}),/Invalid package path/],
   [book('x'.repeat(524289)),/oversized/],
   [book.zipMembers([['META-INF/container.xml','<container xmlns="urn:wrong"/>',0]]),/Invalid EPUB container/]
  ]){
   await openBook(data,message);
   assert.equal(await page.inputValue('#f-ids'),'');
   assert.equal(await page.inputValue('#f-ref'),'');
   assert.ok(await run.isDisabled());
   assert.ok(await page.locator('#tool-result').isHidden());
  }
  for(const stored of [false,true]){
   await openBook(book(fixture.replace('version="3.0"','version="2.0"'),{stored}),/Container prefix: default/);
   await run.click();assert.match(await out.inputValue(),/No supplied/);
  }
  assert.equal(await page.evaluate(()=>window.runs),0);
  await load(fixture.replace('http://purl.org/dc/elements/1.1/','urn:other'),/outside the Dublin Core namespace/);
  assert.equal(await page.inputValue('#f-ids'),'');
  assert.ok(await run.isDisabled());
  await check(fixture.replace('</metadata>','<identifier xmlns="urn:other" id="pub-id">PRIVATE</identifier></metadata>'),/No supplied/);
  assert.match(await status.textContent(),/skipped: 1/);
  const match=fixture.replace('unique-identifier="pub-id"','unique-identifier="publication-id"').replace('version="3.0"','version="2.0"');
  await check(match,/on line 2/);
  await check(match.replace('</metadata>','<dc:identifier id="publication-id">PRIVATE</dc:identifier><dc:title id="publication-id">Ignored</dc:title></metadata>'),/matching IDs on lines 2, 3/);
  for(const [bad,message] of [
   [match.replace('unique-identifier="publication-id"',''),/missing or is not one ID/],
   [match.replace('<package','<!DOCTYPE package SYSTEM "https://example.invalid/dtd"><package'),/DOCTYPE is not supported/],
   [match.replace('</package>',''),/not well-formed/]
  ]){
   await load(bad,message);assert.ok(await run.isDisabled());
   assert.ok(await page.locator('#tool-result').isHidden());
   assert.equal(await page.locator('#f-ids').inputValue(),'');
  }
  await page.locator('#tool-example').click();assert.ok(await run.isEnabled());
  await run.click();assert.match(await out.inputValue(),/No supplied dc:identifier ID/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.equal(denied,0);
  console.log('360px: prefixed OCF/OPF/DC, stored and compressed archives, ZIP failures, guide and specimen, offline missing/matched/ambiguous, rejected malformed/DOCTYPE/no IDREF, stale result cleared and example restored.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
