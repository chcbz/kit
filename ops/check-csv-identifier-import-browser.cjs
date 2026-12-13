'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), paths=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const host='https://kit.chcbz.net',path='/tools/csv-identifier-roundtrip-review/';
const stage=process.env.KIT_TEST_PORTAL_OUT;
const before='key,id\nredacted-test,0042',after='id,key\n42,redacted-test';

(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  if(!stage){
   const guide=await browser.newPage({viewport:{width:320,height:568},javaScriptEnabled:false,serviceWorkers:'block'});
   await guide.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===host&&route.request().method()==='GET'&&!url.pathname.startsWith('/api/')
     ?route.continue():route.abort();
   });
   for(const [source,anchor,label] of [
    ['spreadsheet-export-readback.html','#csv-identifier-roundtrip','Compare the original and re-exported CSV files'],
    ['csv-blank-records-pandas.html','#pandas-append-readback','Compare your saved before and after files']
   ]){
    await guide.goto(host+'/collections/commerce/'+source+anchor);
    const link=guide.getByRole('link',{name:label,exact:true});
    assert.equal(await link.getAttribute('href'),path);
    await Promise.all([guide.waitForURL(host+path),link.press('Enter')]);
    await guide.getByRole('link',{name:'Original file',exact:true}).waitFor();
   }
   await guide.close();
  }
  const page=await browser.newPage({viewport:{width:360,height:640},serviceWorkers:'block'});
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await page.route('**/*',route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin!==host||request.method()!=='GET'||url.pathname.startsWith('/api/'))return route.abort();
   if(!stage)return route.continue();
   const relative=url.pathname.slice(1)+(url.pathname.endsWith('/')?'index.html':'');
   const file=paths.join(stage,relative);
   return fs.existsSync(file)?route.fulfill({path:file}):route.abort();
  });
  const status=page.locator('#tool-status'),result=page.locator('#tool-result'),output=page.locator('#tool-output');
  const open=async(side,text,message=/loaded locally/)=>{
   await page.locator('#identifier-'+side).setInputFiles({name:'local-test.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
   await status.getByText(message).waitFor();
  };
  const run=()=>page.locator('#tool-run').click();
  await page.goto(host+path);
  await page.context().setOffline(true);
  await page.locator('#tool-example').click();
  await run();
  assert.match(await output.inputValue(),/Findings: 2/);
  await open('before',before);
  assert.equal(await page.locator('#f-after').inputValue(),'','An untouched demo must not serve as the after export');
  await open('after',after);
  await page.locator('#f-key').fill('key');
  await page.locator('#f-code').fill('id');
  await run();
  assert.match(await output.inputValue(),/Findings: 1/);
  assert.match(await output.inputValue(),/Leading zeros removed/);
  assert.doesNotMatch(await output.inputValue(),/redacted-test|0042/);

  await open('after',[0xff],/Use UTF-8/);
  assert.equal(await page.locator('#f-after').inputValue(),after,'Keep the old text available to edit');
  await run();
  assert.equal(await result.isHidden(),true,'A rejected replacement cannot authorize re-running the old pair');
  await open('before',before,/replace or edit the re-exported CSV/);
  await run();
  assert.equal(await result.isHidden(),true,'Replacing the other CSV cannot clear the failed selection');
  await page.locator('#f-after').fill('id,key\n0042,redacted-test');
  await run();
  assert.match(await output.inputValue(),/Findings: 0/);
  await open('after',[0xff],/Use UTF-8/);
  await open('after',after);
  await run();
  assert.match(await output.inputValue(),/Findings: 1/);

  page.once('dialog',dialog=>dialog.dismiss());
  await page.locator('[data-kit-demo="dbtSeedInferred"]').click();
  assert.equal(await page.locator('#f-after').inputValue(),after,'Declining the demo preserves the user’s export');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[data-kit-demo="dbtSeedInferred"]').click();
  assert.match(await output.inputValue(),/Findings: 4/);
  await open('after',after);
  assert.equal(await page.locator('#f-before').inputValue(),'','An untouched dbt demo must not serve as the original export');
  await page.locator('#f-before').fill(before);
  await open('after','row_key,code\nrow_c,0012\nrow_b,7\nrow_a,0007');
  assert.equal(await page.locator('#f-before').inputValue(),before,'Keep the intentionally supplied peer even when the replacement is a known sample');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[data-kit-demo="dbtSeedTyped"]').click();
  assert.match(await output.inputValue(),/Findings: 0/);
  await page.locator('[data-kit-demo="scientificIdentifiers"]').click();
  assert.match(await output.inputValue(),/same numeric value/);
  assert.match(await output.inputValue(),/numeric value changed/);
  assert.match(await output.inputValue(),/15 significant digits/);

  await open('before','" SKU, text ",stable,ignore,ignore\n0042,record-xyz,x,y');
  await open('after','stable," SKU, text ",ignore\nrecord-xyz,42,x');
  const picker=page.locator('#identifier-heading-picker'), choices=picker.locator('[data-heading-choices]');
  const lookup=()=>picker.getByRole('button',{name:'Find shared headings'}).click();
  await page.locator('#f-delimiter').selectOption('tab');
  await lookup();
  assert.equal(await choices.isHidden(),true);
  await page.locator('#f-delimiter').selectOption('comma');
  await lookup();
  const code=picker.getByLabel('Use as identifier');
  assert.deepEqual(await code.locator('option').evaluateAll(options=>options.map(option=>option.value)),['',' SKU, text ','stable']);
  await picker.getByLabel('Use as stable key').selectOption('stable');
  await code.selectOption(' SKU, text ');
  assert.equal(await page.locator('#f-code').inputValue(),' SKU, text ');
  await run();
  assert.match(await output.inputValue(),/Leading zeros removed/);
  assert.doesNotMatch(await output.inputValue(),/record-xyz|0042/);
  await open('after',[0xff],/Use UTF-8/);
  assert.equal(await choices.isHidden(),true,'Replacing a file invalidates the picker');
  await run();
  assert.equal(await result.isHidden(),true,'Choosing headings cannot bypass a failed import');
  await open('before','code\tkey\n0005\tfixture-tsv',/replace or edit the re-exported CSV/);
  await open('after','key\tcode\nfixture-tsv\t5');
  await page.locator('#f-delimiter').selectOption('tab');
  await lookup();
  await picker.getByLabel('Use as stable key').selectOption('key');
  await code.selectOption('code');
  await run();
  assert.match(await output.inputValue(),/Leading zeros removed/);
  assert.doesNotMatch(await output.inputValue(),/fixture-tsv|0005/);
  const second=page.locator('#f-afterDelimiter');
  assert.equal(await second.inputValue(),'same');
  await open('after','key;code\nfixture-tsv;5');
  await lookup();
  assert.equal(await choices.isHidden(),true);
  await second.selectOption('semicolon');
  await lookup();
  assert.equal(await choices.isVisible(),true);
  await run();
  assert.match(await output.inputValue(),/Leading zeros removed/);
  const download=page.waitForEvent('download');
  await page.locator('#tool-review-csv').click();
  assert.match(fs.readFileSync(await (await download).path(),'utf8'),/\r\n2,2,2,2,2,2,leading_zero_loss\r\n$/);
  await second.selectOption('comma');
  assert.equal(await choices.isHidden(),true);
  assert.equal(await result.isHidden(),true);
  await page.locator('#tool-example').click();
  assert.equal(await second.inputValue(),'same');
  console.log('360px identifier comparison: sample/replacement regressions and offline exact-heading picker.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
