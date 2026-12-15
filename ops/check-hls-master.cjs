'use strict';
// Arguments: Playwright module, Chromium executable, optional built public directory.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]),stage=process.argv[4],site='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:690},serviceWorkers:'block'});
  p.setDefaultTimeout(4500);
  const media=[];
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.pathname.endsWith('.m3u8'))media.push(u.pathname);
   if(u.origin!==site||r.request().method()!=='GET'||!/^\/(tools|portal-assets)\//.test(u.pathname))return r.abort();
   return stage?r.fulfill({path:stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'')}):r.continue();
  });
  await p.addInitScript(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  const files=[];
  for(const [slug,id] of [['rendition-default-audit','default-file'],['variant-rendition-group-check','hls-variant-file'],['variant-bandwidth-aggregate','rate-file']]){
    await p.context().setOffline(false);
    await p.goto(site+'/tools/hls-'+slug+'/');
    await p.waitForSelector('#'+id+':enabled');
    if(!files.length){
      for(const link of await p.locator('#master-load a[download]').evaluateAll(ls=>ls.map(l=>l.href))){
        assert(link.startsWith(p.url()+'fictional-'));
        const buffer=stage?fs.readFileSync(stage+new URL(link).pathname):await (await p.request.get(link)).body();
        files.push({name:link.split('/').pop(),mimeType:'application/vnd.apple.mpegurl',buffer});
      }
      assert.equal(files.length,2);
    }
    await p.context().setOffline(true);
    const run=async()=>{
      await p.click('#tool-run');
      await p.waitForSelector('#tool-output:visible');
      assert.equal(await p.evaluate(()=>window.runs),0);
      return p.inputValue('#tool-output');
    };
    if(id==='rate-file'){
      await p.setInputFiles('#rate-file',files[1]);
      await p.selectOption('#rate-choice','2150000');
      await p.fill('#f-groups','2000000,96000\n2000000,192000');
      assert.match(await run(),/-42000 bps/);
      await p.selectOption('#rate-choice','1850000');
      assert.equal(await p.inputValue('#f-groups'),'');
      assert.equal(await p.inputValue('#f-declared'),'1850000');
    }else for(const [i,file] of files.entries()){
      await p.setInputFiles('#'+id,file);
      await p.waitForFunction(s=>document.querySelector('#f-playlist').value.trim()===s,file.buffer.toString().trim());
      assert.match(await run(),id==='default-file'?(i?/No duplicate/:/conflicts with AUTOSELECT/):/Findings: 0/);
      if(id==='default-file'&&!i){
        await p.evaluate(()=>{const create=URL.createObjectURL;URL.createObjectURL=b=>{window.csv=b.text();return create(b);};});
        await p.click('#tool-review-csv');
        assert.match(await p.evaluate(()=>window.csv),/3,AUDIO,duplicate_default,2/);
      }
    }
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
    console.log(slug,'OK');
  }
  assert.deepEqual(media,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
