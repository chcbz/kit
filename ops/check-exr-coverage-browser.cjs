'use strict';
// Pass Playwright, Chromium, the DisplayWindow fixture directory and optional staged public root.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const [pw,exe,fixtures,stage]=process.argv.slice(2);
const site='https://kit.chcbz.net';
(async()=>{
 const browser=await require(pw).chromium.launch({executablePath:exe});
 try{
  const p=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block'});
  p.setDefaultTimeout(6000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||u.pathname.includes('analytics')||r.request().method()!=='GET')return r.abort();
   const f=stage&&path.join(stage,u.pathname,u.pathname.endsWith('/')?'index.html':'');
   return f&&fs.existsSync(f)?r.fulfill({path:f}):r.continue();
  });
  await p.goto(site+'/tools/openexr-display-data-window-check/#exr-trace');
  await p.waitForSelector('#exr-file:enabled');
  await p.context().setOffline(true);
  const names=Array.from({length:16},(_,i)=>path.join(fixtures,'t'+String(i+1).padStart(2,'0')+'.exr'));
  async function get(sel){
   const [dl]=await Promise.all([p.waitForEvent('download'),p.click(sel)]);
   return fs.readFileSync(await dl.path(),'utf8').replace(/\r\n/g,'\n');
  }
  const pick=files=>p.setInputFiles('#exr-file',files);
  await pick(names[1]);
  await p.waitForSelector('#exr-coverage');
  for(const sel of ['#exr-position','label[for="exr-position"]','#exr-csv'])assert(await p.isHidden(sel),sel);
  assert.match(await p.innerText('#exr-summary'),/119301.*699.*699/);
  const expected=fs.readFileSync(path.join(__dirname,'../docs/exr-coverage.csv'),'utf8').replace(/\r\n/g,'\n');
  assert.equal(await get('#exr-coverage'),expected.split('\n').slice(0,1).concat('1,read,119301,699,699').join('\n')+'\n');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=320));
  await pick(names);
  await p.waitForSelector('#exr-position');
  assert.equal(await get('#exr-coverage'),expected);
  assert.match(await get('#exr-csv'),/^position,status,display_window,data_window,pixel_aspect\n/);
  await pick(names[12]);
  await p.waitForSelector('#exr-coverage');
  assert.match(await get('#exr-coverage'),/\n1,read,1,10200,119999\n$/);
  await p.fill('#f-display','0,0,1,1');
  assert(await p.isHidden('#exr-group'));
  await pick(names[0]);
  await p.waitForSelector('#exr-coverage');
  await pick({name:'bad.exr',mimeType:'image/x-exr',buffer:Buffer.from('bad')});
  await p.getByText('Choose an OpenEXR file.').waitFor();
  assert(await p.isHidden('#exr-group'));
  console.log('320px offline: one, sixteen, one, manual edit and invalid replacement passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
