'use strict';
const {chromium}=require(process.argv[2]||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net',stage=process.argv[4],dir='/caption-preflight/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({viewport:{width:360,height:760},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
 p.setDefaultTimeout(6000);
 await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   const file=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(file)?r.fulfill({path:file}):r.continue();
 });
 await p.goto(site+dir+'srt-upload-troubleshooting.html#reversed-srt-time');
 const link=p.locator('a[href="fictional-same-start-reversed.srt"]');
 let buffer;
 if(stage)buffer=fs.readFileSync(stage+dir+await link.getAttribute('href'));
 else{
   const [download]=await Promise.all([p.waitForEvent('download'),link.click()]);
   buffer=fs.readFileSync(await download.path());
 }
 await p.getByRole('link',{name:'check the extracted subtitles',exact:true}).click();
 await p.waitForURL(site+dir+'#caption-input-heading');
 await p.context().setOffline(true);
 await p.evaluate(()=>{window.real=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.real++)});
 const load=buffer=>p.setInputFiles('#file',{name:'private-test.srt',mimeType:'text/plain',buffer});
 await load(buffer);
 await p.getByText(/Block 2 \(timing line 6\) starts at the same time/).first().waitFor();
 const [report]=await Promise.all([p.waitForEvent('download'),p.click('#download')]);
 const csv=fs.readFileSync(await report.path(),'utf8');
 assert.match(csv,/Compare both source end times/);assert.doesNotMatch(csv,/First voice|Second voice|private-test/);
 assert.equal(await p.evaluate(()=>window.real),0);
 await p.locator('#srt-paste summary').click();await p.fill('#paste',buffer.toString());await p.click('#run');assert.equal(await p.evaluate(()=>window.real),0);await p.fill('#paste',buffer.toString().replace('01,999','05,000'));await p.click('#run');
 await p.waitForFunction(()=>window.real===1);
 assert(!/exporter cut/.test(await p.innerText('body')));
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
 console.log('360px offline check, linked lines, redacted CSV, sample exclusion and changed input passed.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
