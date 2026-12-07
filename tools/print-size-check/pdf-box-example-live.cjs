'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net',tool='/tools/pdf-production-box-audit/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3],timeout:10000});
  try{
    const context=await browser.newContext({viewport:{width:360,height:780},extraHTTPHeaders:{DNT:'1'}}),blocked=[];
    await context.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await context.route('**/*',r=>{
      const q=r.request(),u=new URL(q.url());
      if(q.method()==='GET'&&u.origin===origin&&!u.pathname.startsWith('/api/')){
        const stage=process.env.KIT_PORTAL_OUT;
        const file=stage&&path.join(stage,u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);
        return file&&fs.existsSync(file)?r.fulfill({path:file}):r.continue();
      }
      blocked.push(u.pathname);return r.abort();
    });
    const p=await context.newPage();
    await p.goto(origin+'/invitations/');
    await p.locator('a[href="/print-size-check/asymmetric-bleed-guide.html#bound-page"]').click();
    await p.getByRole('link',{name:'Build a one-page pdfinfo command'}).click();
    await p.waitForURL('**'+tool+'#pdfinfo-one-page');
    assert.equal(await p.locator('#pdfinfo-one-page').getAttribute('open'),'');
    await p.getByLabel('Physical PDF page number').fill('7');
    assert.equal(await p.getByLabel('Command to run on your computer').inputValue(),'pdfinfo -f 7 -l 7 -box "file.pdf"');
    await p.getByLabel('Physical PDF page number').fill('0');
    assert.equal(await p.getByLabel('Command to run on your computer').inputValue(),'');
    await p.getByRole('status').filter({hasText:'Enter a whole physical page number'}).waitFor();
    await p.goBack();
    await p.getByRole('link',{name:'Open the short-top PDF-box example'}).click();
    await p.waitForURL('**'+tool+'#worked-example');
    await p.waitForFunction(()=>document.getElementById('f-minimum')?.value==='0,9,9,9');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
    assert.equal(await p.locator('#tool-result').isHidden(),true);
    await p.locator('#tool-run').click();
    const expected='Nested media / bleed / trim: yes\nTrim-to-bleed L/B/R/T: 0 / 9 / 9 / 7 pt\nBox check: review\nBelow minimum: Top';
    assert.equal(await p.locator('#tool-output').inputValue(),expected);
    assert.deepEqual(await p.locator('#pdf-box-edge-preview li').allTextContents(),[
      'Left: 0 pt clearance / 0 pt required. Meets entered limits.',
      'Bottom: 9 pt clearance / 9 pt required. Meets entered limits.',
      'Right: 9 pt clearance / 9 pt required. Meets entered limits.',
      'Top: 7 pt clearance / 9 pt required. Review: 2 pt below minimum.'
    ]);
    const [edges]=await Promise.all([p.waitForEvent('download'),p.locator('#pdf-box-review-download').click()]);
    assert.equal(edges.suggestedFilename(),'pdf-page-box-edge-review.csv');
    assert.match(fs.readFileSync(await edges.path(),'utf8'),/Right,9,9,0,yes,yes,no,\r\nTop,7,9,2,yes,yes,yes,\r\n$/);
    const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#tool-download').click()]);
    assert.equal(download.suggestedFilename(),'pdf-production-box-audit-result.txt');
    assert.equal(fs.readFileSync(await download.path(),'utf8'),expected);
    await p.locator('#f-bleed').fill('0,0,441,666');
    assert.equal(await p.locator('#pdf-box-edge-preview').isHidden(),true);
    await p.locator('#tool-run').click();
    assert.match(await p.locator('#tool-output').inputValue(),/0 \/ 9 \/ 9 \/ 9 pt\nBox check: passes$/);
    await p.locator('#f-media').fill('0,0,440,666');
    await p.locator('#tool-run').click();
    assert.match(await p.locator('#pdf-box-edge-preview li').nth(2).innerText(),/9 pt required\. Review: BleedBox extends 1 pt past MediaBox\./);
    await p.goto(origin+tool);
    assert.equal(await p.locator('#f-minimum').inputValue(),'');
    const shortcut=p.getByRole('link',{name:'Run the fictional example'});
    const bounds=await shortcut.boundingBox();
    assert.ok(bounds.y>=0&&bounds.y+bounds.height<=780);
    await shortcut.click();
    assert.equal(await p.locator('#tool-output').inputValue(),expected);
    assert.equal(await p.evaluate(()=>document.activeElement.id),'tool-result');
    await p.locator('#f-bleed').fill('0,0,441,666');
    await p.locator('#tool-run').click();
    const draft=await p.locator('#tool-output').inputValue();
    assert.notEqual(draft,expected);
    const [worked]=await Promise.all([p.waitForEvent('popup'),p.getByRole('link',{name:'Open fictional example (new tab)'}).click()]);
    await worked.waitForURL('**'+tool+'#worked-example');
    await worked.waitForFunction(()=>document.getElementById('f-minimum')?.value==='0,9,9,9');
    await worked.close();
    assert.equal(await p.locator('#f-bleed').inputValue(),'0,0,441,666');
    assert.equal(await p.locator('#tool-output').inputValue(),draft);
    await p.locator('#tool-example').click();
    await p.locator('#tool-run').click();
    assert.match(await p.locator('#tool-output').inputValue(),/9 \/ 9 \/ 9 \/ 9 pt\nBox check: passes$/);
    await p.goto(origin+tool+'#pdfinfo-one-page');
    await p.reload();
    await p.locator('#pdfinfo-output').fill('Page 7 MediaBox: 0 0 441 666\nPage 7 BleedBox: 0 0 441 664\nPage 7 TrimBox: 0 9 432 657');
    await p.locator('#pdfinfo-import').click();
    assert.match(await p.locator('#pdfinfo-page-source').innerText(),/physical PDF page 7/);
    await p.locator('#f-minimum').fill('0,9,9,9');
    await p.locator('#tool-run').click();
    const [numbered]=await Promise.all([p.waitForEvent('download'),p.locator('#pdf-box-review-download').click()]);
    assert.equal(numbered.suggestedFilename(),'pdf-page-7-box-edge-review.csv');
    assert.match(fs.readFileSync(await numbered.path(),'utf8'),/Top,7,9,2,yes,yes,yes,7\r\n$/);
    await p.locator('#f-bleed').fill('0,0,441,666');
    assert.match(await p.locator('#pdfinfo-page-source').innerText(),/No physical page number/);
    await p.locator('#tool-run').click();
    const [edited]=await Promise.all([p.waitForEvent('download'),p.locator('#pdf-box-review-download').click()]);
    assert.equal(edited.suggestedFilename(),'pdf-page-box-edge-review.csv');
    assert.match(fs.readFileSync(await edited.path(),'utf8'),/Top,9,9,0,yes,yes,no,\r\n$/);
    assert.deepEqual(blocked,[]);
    console.log('Live 360 px: invitation, one-page command, and one-edge example; CSV / exact TXT; original tab unchanged; no API or cross-site requests.');
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1});
