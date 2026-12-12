'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net',stage=process.argv[4];

(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    for(const [kind,slug] of [
      ['layer','tilejson-vector-layer-zoom-check'],
      ['view','tilejson-start-view-coverage-check'],
    ]){
      const c=await browser.newContext({viewport:{width:320,height:640},serviceWorkers:'block'});
      await c.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
      await c.route('**/*',route=>{
        const u=new URL(route.request().url());
        if(u.origin!==origin||route.request().method()!=='GET'||u.pathname.startsWith('/api/'))return route.abort();
        const pathname=u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname;
        return stage?route.fulfill({path:path.join(stage,pathname)}):route.continue();
      });
      const p=await c.newPage();
      p.setDefaultTimeout(8000);
      assert.equal((await p.goto(origin+'/tools/'+slug+'/')).status(),200);
      const file=p.locator('#tilejson-'+kind+'-file:enabled');
      const status=p.locator('#tilejson-'+kind+'-status');
      const run=p.locator('#tool-run'), report=p.locator('#tool-result'), csv=p.locator('#tool-review-csv');
      const select=body=>file.setInputFiles({name:'private.json',mimeType:'application/json',buffer:Buffer.from(body)});
      const check=async body=>{
        await select(body);
        await status.getByText(/Local structure loaded/).waitFor();
        await run.press('Enter');
        assert.match(await p.locator('#tool-output').inputValue(),/Findings: 0/);
        assert.ok(await csv.isVisible());
      };
      const good='{"tilejson":"3.0.0","maxzoom":12,"center":[0,0,8],"vector_layers":[{"maxzoom":10}]}';
      await c.setOffline(true);
      await check(good);
      if(kind==='layer'){
        await p.locator('#tilejson-layer-paste').fill('{"tilejson":"3.0.0","vector_layers":[{"id":"private","maxzoom":20,"maxzo\\u006fm":8}]}');
        await p.getByRole('button',{name:'Read pasted JSON',exact:true}).press('Enter');
        await status.getByText(/Layer position 1 repeats maxzoom/).waitFor();
      }else{
        await select('{"tilejson":"3.0.0","maxzoom":4,"maxzoom":12,"center":[0,0,8]}');
        await status.getByText(/tileset repeats maxzoom/).waitFor();
      }
      assert.doesNotMatch(await status.innerText(),/private/);
      assert.ok(await report.isHidden());
      assert.ok(await csv.isHidden());
      await check(good);
      await c.close();
    }
  }finally{await browser.close();}
  console.log('320px offline: duplicate root and escaped layer keys rejected; stale exports hidden and clean checks recover.');
})().catch(e=>{console.error(e);process.exitCode=1;});
