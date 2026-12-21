const fs=require('node:fs'),A=require('node:assert/strict'),cfg=JSON.parse(fs.readFileSync('.kit-dispatch/browser-runtime.json')),dir=process.argv[2];
(async()=>{
 const browser=await require(cfg.playwright).chromium.launch({executablePath:cfg.executable});
 try{
 const p=await browser.newPage({viewport:{width:320,height:660},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
 p.setDefaultTimeout(4000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!=='https://kit.chcbz.net'||u.pathname.includes('analytics')||u.pathname.startsWith('/api/')||r.request().method()!=='GET')return r.abort();
  const f=process.argv[3]+"/public"+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
  return process.argv[3]&&fs.existsSync(f)?r.fulfill({path:f}):r.continue();
 });
 await p.goto('https://kit.chcbz.net/tools/bagit-custom-tag-coverage/#worked-example');
 await p.waitForSelector('#tag-file-listed:enabled');
 await p.context().setOffline(true);
 const load=async(key,f)=>p.locator('#tag-file-'+key).setInputFiles(f);
 await load('listed',dir+'/A/tagmanifest-sha256.txt');
 await p.waitForFunction(()=>document.querySelector('#tag-status-listed').textContent.includes('loaded'));
 A.equal(await p.inputValue('#f-inventory'),'');
 await load('inventory',dir+'/inventory.txt');
 await p.waitForFunction(()=>document.querySelector('#tag-status-inventory').textContent.includes('loaded'));
 for(const letter of ['A','B']){
  if(letter==='B')await load('listed',dir+'/B/tagmanifest-sha256.txt');
  await p.waitForFunction(v=>document.querySelector('#f-listed').value.includes('rights.xml')===v,letter==='B');
  A.equal(await p.inputValue('#f-format'),'sha256');
  await p.click('#tool-run');
  const d=p.waitForEvent('download');await p.click('#tool-review-csv');
  A.equal(fs.readFileSync(await (await d).path(),'utf8').trim().replaceAll('\r',''),'inventory_line,issue'+(letter==='A'?'\n3,not_listed':''));
 }
 const saved=await p.inputValue('#f-listed');
 for(const [name,buf] of [['manifest-sha256.txt','bad'],['tagmanifest-sha256.txt',Buffer.from([255])],['tagmanifest-sha256.txt','bad'],['tagmanifest-sha256.txt','x'.repeat(480004)]]){
  await load('listed',{name,mimeType:'text/plain',buffer:Buffer.from(buf)});
  await p.locator('#tag-status-listed').filter({hasText:'Previous input kept'}).waitFor();
  A.equal(await p.inputValue('#f-listed'),saved);
 }
 await p.evaluate(()=>{const orig=File.prototype.arrayBuffer;File.prototype.arrayBuffer=function(){return new Promise(resolve=>window.finish=()=>resolve(orig.call(this)))}});
 await load('listed',dir+'/A/tagmanifest-sha256.txt');
 await p.fill('#f-listed','manual edit');
 await p.evaluate(()=>window.finish());
 await p.waitForTimeout(100);A.equal(await p.inputValue('#f-listed'),'manual edit');
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);A.deepEqual(errors,[]);
 console.log('320px offline: clearing sample, real A/B, redacted CSV, rejected files, edit race passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
