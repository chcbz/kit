const {chromium}=require(process.argv[2]),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const site='https://kit.chcbz.net',url=site+'/redirect-desk/check.html';
 for(const width of [320,390,1024]){
 const p=await b.newPage({viewport:{width,height:640},serviceWorkers:'block'});
 p.setDefaultTimeout(4000);
 await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
 await p.route('**/*',r=>{
 const req=r.request(),u=new URL(req.url());
 if(req.method()!=='GET'||u.origin!==site||/analytics|^\/api\//.test(u.pathname))return r.abort();
 if(req.url()===url&&process.argv[4])return r.fulfill({path:process.argv[4]});
 return r.continue()});
 await p.goto(url);await p.click('#demo');
 const gap=await p.evaluate(()=>Math.round(document.querySelector('#result-title').getBoundingClientRect().top-document.querySelector('#paste-csv').getBoundingClientRect().bottom));assert.ok(gap<400, width+"px: "+gap);
 const check=async expected=>{
 assert.deepEqual(await p.locator('#result-jumps a:visible').evaluateAll(as=>as.map(a=>a.hash)),expected);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 };
 const apply=async rows=>{
 await p.setInputFiles('#file',{name:'test.csv',mimeType:'text/csv',buffer:Buffer.from('Redirect from,Redirect to\n'+rows)});
 await p.waitForFunction(n=>document.querySelector('#summary').textContent.includes(n+' record'),rows.split('\n').length);
 };
 const f='#finding-tools',s='#signoff-download',o='#offer';
 await check([f,s]);
 await apply('/a,/b\n/a,/c');await check([f,s,o]);
 for(const hash of [s,f,o]){
 await p.locator('#result-jumps a[href="'+hash+'"]').press('Enter');
 await p.waitForFunction(h=>document.activeElement.id===h.slice(1),hash);
 }
 await apply('/a,/b\n/b,/c\n/c,/d');await check([f,o]);
 await apply('/x,/y');await check([]);
 await p.click('#import-help summary');assert.equal(await p.locator('#import-help a:visible').count(),5);
 await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
