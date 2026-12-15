'use strict';
const {chromium}=require(process.argv[2]||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
 p.setDefaultTimeout(5000);
 const stage=process.argv[4],host='https://kit.chcbz.net';
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return r.abort();
  return stage?r.fulfill({path:stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'')}):r.continue();
 });
 await p.goto(host+'/tools/slate-take-filenames/');
 await p.click('#tool-quick-example');
 const example=(await p.inputValue('#tool-output')).split('\n').reverse().join('\n');
 await p.fill('#f-src','12A | B | 3 | A\n12A | B | 03 | A');
 await p.click('#tool-run');
 assert.match(await p.textContent('#tool-status'),/Duplicate take basename/);
 await p.goto(host+'/tools/concat-list-builder/');
 assert.equal(await p.textContent('#slate-assembly pre code'),example);
 await p.evaluate(()=>{window.real=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.real++);});
 for(const [src,name] of [[example,'assembly-example.ffconcat'],['A.mov\nB.mov\nA.mov','assembly.ffconcat']]){
  await p.fill('#f-src',src);await p.click('#tool-run');
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#tool-download')]);
  assert.equal(dl.suggestedFilename(),name);
  assert.equal(fs.readFileSync(await dl.path(),'utf8'),"ffconcat version 1.0\n"+src.split('\n').map(n=>"file '"+n+"'\n").join(''));
  assert.equal(await p.evaluate(()=>window.real),src===example?0:1);
 }
 await p.fill('#f-src','folder/clip.mov');await p.click('#tool-run');
 assert.match(await p.textContent('#tool-status'),/simple ASCII basenames/);
 assert.equal(await p.isVisible('#tool-download'),false);
 console.log('Slate collisions, sample attribution, ordered FFconcat bytes, repeats and path rejection passed.');
 }finally{await browser.close()}
})();
