'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.route('**/*',r=>new URL(r.request().url()).origin===site&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 await p.goto(site+'/caption-preflight/srt-upload-troubleshooting.html#zero-duration-srt');
 await p.click('a[href$="#one-ms-tie"]');
 await p.locator('#one-ms-tie').waitFor();
 const [download]=await Promise.all([p.waitForEvent("download"),p.click("#one-ms-tie a[download]")]);
 const raw=await require("node:fs/promises").readFile(await download.path(),"utf8");
 await p.evaluate(()=>{window.real=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.real++)});
 await p.context().setOffline(true);
 const paste=await p.locator('#tie-tsv').innerText();
 assert.equal(paste,raw.trimEnd());
 await p.click('#one-ms-tie a[href="#f-source"]');
 assert(await p.locator('#f-source').evaluate(el=>el===document.activeElement));
 await p.fill('#f-source',paste);
 await p.selectOption('#f-mode','half-even');
 await p.click('#tool-run');
 assert.match(await p.inputValue('#tool-output'),/Line 3: .*same even millisecond/);
 assert.equal(await p.evaluate(()=>window.real),0);
 await p.fill('#f-source','');
 await p.setInputFiles('#subtitle-rounding-file',{name:'trial.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.from(raw)});
 await p.locator('#tool-status').filter({hasText:'loaded locally'}).waitFor();
 for(const mode of ['half-even','half-up','floor']){
  await p.selectOption('#f-mode',mode);await p.click('#tool-run');
  const out=await p.inputValue('#tool-output');
  assert(out.includes(mode==='half-even'?'same even millisecond':'findings: 0'),out);
 }
 assert.equal(await p.evaluate(()=>window.real),0);
 console.log('Guide to TSV: three rounding modes and demo exclusion passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
