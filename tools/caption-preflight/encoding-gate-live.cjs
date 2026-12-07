'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3],args:['--no-zygote']});
 try{
  const page=await browser.newPage({viewport:{width:360,height:780},extraHTTPHeaders:{DNT:'1'}});
  const blocked=[];
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await page.route('**/*',route=>{
   const r=route.request(),u=new URL(r.url());
   if(u.origin===origin&&r.method()==='GET'&&!u.pathname.startsWith('/api/'))return route.continue();
   blocked.push(u.href);return route.abort();
  });
  await page.goto(origin+'/caption-preflight/checklist-sample.html#byte-check');
  const sample=await page.request.get(origin+'/caption-preflight/checklist-revised.srt');
  assert.equal(sample.ok(),true);
  const bytes=await sample.body();
  await page.getByRole('link',{name:'Run the revised file with the same limits'}).click();
  const gate=page.getByRole('checkbox',{name:'Require UTF-8 without BOM'});
  await gate.check();
  const encoding=page.locator('#encoding');
  assert.match(await encoding.innerText(),/Not checked — select the original file/);
  const input=page.locator('#file');
  await input.setInputFiles({name:'revised-bom.srt',mimeType:'text/plain',buffer:Buffer.concat([Buffer.from([239,187,191]),bytes])});
  await page.getByText(/Fail — UTF-8 \(BOM\)/).waitFor();
  assert.match(await page.locator('#summary').innerText(),/0 findings/);
  const [doc]=await Promise.all([page.waitForEvent('download'),page.locator('#download').click()]);
  const csv=fs.readFileSync(await doc.path(),'utf8');
  assert.match(csv,/utf8_without_bom_gate.*\r\n.*No cue findings.*Fail — UTF-8 \(BOM\)/);
  assert.doesNotMatch(csv,/Beacon Gate|revised-bom.srt/);
  await input.setInputFiles({name:'revised.srt',mimeType:'text/plain',buffer:bytes});
  await page.getByText(/Pass — UTF-8 without BOM/).waitFor();
  await page.getByRole('button',{name:'Restore starting limits'}).click();
  assert.equal(await gate.isChecked(),false);
  assert.doesNotMatch(await encoding.innerText(),/Required UTF-8/);

  await page.goto(origin+'/caption-preflight/checklist-sample.html#encoding-lab');
  await page.getByRole('link',{name:'Open the actual-file encoding exercise'}).click();
  await page.getByText(/Fictional classroom limits loaded/).waitFor();
  assert.equal(await gate.isChecked(),true);
  assert.equal(await page.locator('#results').isHidden(),true);
  assert.deepEqual(await Promise.all(['chars','speed','gap'].map(id=>page.locator('#'+id).inputValue())),['30','16','150']);
  async function download(linkName){
    const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:linkName,exact:true}).click()]);
    const path=await download.path();
    return {path,bytes:fs.readFileSync(path)};
  }
  const [bomSource,plainSource]=[await download('copy with a BOM'),await download('copy without a BOM')];
  const bom=bomSource.bytes,plain=plainSource.bytes;
  assert.deepEqual(bom.subarray(0,3),Buffer.from([0xef,0xbb,0xbf]));
  assert.deepEqual(bom.subarray(3),plain);
  assert.deepEqual(plain,bytes);
  await page.evaluate(()=>{
    window.realRuns=0;
    document.querySelector('main[data-kit-id]').addEventListener('kit:real-tool-run',()=>window.realRuns++);
  });
  await page.context().setOffline(true);
  await input.setInputFiles(bomSource.path);
  await page.getByText(/Fail — UTF-8 \(BOM\)/).waitFor();
  assert.match(await page.locator('#summary').innerText(),/0 findings/);
  await input.setInputFiles(plainSource.path);
  await page.getByText(/Pass — UTF-8 without BOM/).waitFor();
  assert.match(await page.locator('#summary').innerText(),/0 findings/);
  assert.equal(await page.evaluate(()=>window.realRuns),0);
  await page.getByText('Or paste SRT text',{exact:true}).click();
  await page.locator('#paste').fill(plain.toString('utf8').replace('Check Bay 4.','Check Bay 3.'));
  await page.locator('#run').click();
  assert.equal(await page.evaluate(()=>window.realRuns),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(blocked,[]);
  console.log('Live 360px: original-byte gate, text not checked, byte-identical downloads after removing BOM, two offline runs with zero cue findings, sample event exclusion, safe CSV and reset.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
