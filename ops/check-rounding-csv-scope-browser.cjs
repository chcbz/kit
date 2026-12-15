'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const [playwright,executablePath,stage]=process.argv.slice(2);
const host='https://kit.chcbz.net', tool='/tools/billing-time-entry-rounding-scope/';
const repo=path.resolve(__dirname,'../public');
const header='Description,Task,Project,Client,User,Start,End,Duration,Duration (decimal),Billable,Break,Tags';
const input=[header,...[['05','09:00','09:10'],['05','10:00','10:10'],['06','09:00','09:10']]
 .map(([date,start,end])=>'Fictional memo,,Fictional project,Fictional client,Fictional user,2026-01-'+date+' '+start+':00,2026-01-'+date+' '+end+':00,0:10:00,0.1667,Yes,No,')].join('\r\n')+'\r\n';
(async()=>{
 const browser=await require(playwright).chromium.launch({executablePath});
 try {
  const page=await browser.newPage({viewport:{width:360,height:780},acceptDownloads:true});
  const errors=[];
  const taskSample=tool+'fictional-solidtime-task-report.csv';
  await page.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   window.realRuns=0;
   document.addEventListener('DOMContentLoaded',()=>document.querySelector('main')
    .addEventListener('kit:real-tool-run',()=>window.realRuns++));
  });
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url()), rel=url.pathname===tool?tool+'index.html':url.pathname;
   if(url.origin!==host || route.request().method()!=='GET' ||
     !(url.pathname===tool || url.pathname===taskSample || /^\/portal-assets\/(?:kit-free-billing-rounding-scope-[0-9a-f]+\.js|tool-runner\.js|tool\.css)$/.test(url.pathname)))
    return route.abort();
   if(!stage)return route.continue();
   const fresh=path.join(stage,rel), local=path.join(repo,rel);
   const asset=url.pathname.endsWith('/tool-runner.js')?local:await fs.access(fresh).then(()=>fresh,()=>local);
   return route.fulfill({path:asset});
  });
  await page.goto(host+tool,{waitUntil:'domcontentloaded'});
  const grouping=page.getByLabel('Solidtime CSV grouping');
  assert.equal(await grouping.inputValue(),'day');
  const file=page.getByLabel('Open local CSV or TSV');
  await file.setInputFiles({name:'fictional-report.csv',mimeType:'text/csv',buffer:Buffer.from(input)});
  await page.waitForFunction(()=>document.querySelector('#f-entries').value.includes('Fictional project'));
  await page.getByLabel('Rounding step (whole minutes)').fill('30');
  await page.getByLabel('Rounding direction').selectOption('up');
  const run=page.getByRole('button',{name:'Run',exact:true}), output=page.getByLabel('Result',{exact:true});
  await run.click();
  assert.match(await output.inputValue(),/each entry: 90m 00s; after grouping: 60m 00s/);
  await grouping.selectOption('project');
  await run.click();
  assert.match(await output.inputValue(),/each entry: 90m 00s; after grouping: 30m 00s/);
  assert.doesNotMatch(await output.inputValue(),/Fictional|2026-01/);
  const pending=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download rounding comparison CSV'}).click();
  const download=await pending;
  assert.match(await fs.readFile(await download.path(),'utf8'),/^first_csv_line[^\r]+\r\n2,3,1800,5400,1800,3600\r\n$/);
  const row=(note,task,day,minutes)=>`${note},${task},Private project,Private client,User,2026-01-${day} 09:00:00,2026-01-${day} 09:${String(minutes).padStart(2,'0')}:00,0:${String(minutes).padStart(2,'0')}:00,0.2,Yes,No,`;
  const taskCsv=[header,row('First','Internal phase','05',7),row('Second','Internal phase','05',22),
   row('Third','Internal phase','06',41),row('Fourth','Other phase','06',16)].join('\r\n');
  await file.setInputFiles({name:'task-report.csv',mimeType:'text/csv',buffer:Buffer.from(taskCsv)});
  await page.waitForFunction(()=>document.querySelector('#f-entries').value.includes('Other phase'));
  await page.getByLabel('Rounding step (whole minutes)').fill('15');
  await grouping.selectOption('task');
  await run.click();
  assert.match(await output.inputValue(),/each entry: 120m 00s; after grouping: 105m 00s/);
  assert.match(await output.inputValue(),/day: 90m 00s\ntask: 105m 00s\nproject: 90m 00s\ndescription: 120m 00s\nDetails and CSV: task grouping only/);
  assert.doesNotMatch(await output.inputValue(),/Internal phase|Other phase|Private|2026-01/);
  const [taskDownload]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Download rounding comparison CSV'}).click()]);
  assert.match(await fs.readFile(await taskDownload.path(),'utf8'),/^first_csv_line[^\r]+\r\n2,3,4200,5400,4500,900\r\n5,1,960,1800,1800,0\r\n$/);
  await page.locator('#f-entries').fill(taskCsv.replace('Fourth,Other phase','Fourth,'));
  await run.click();
  assert.match(await page.locator('#tool-status').textContent(),/CSV line 5 has a blank Task/);
  assert.ok(await page.locator('#tool-result').isHidden());
  page.once('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'Run the Solidtime CSV example'}).click();
  assert.equal(await grouping.inputValue(),'day');
  assert.match(await output.inputValue(),/Excluded 1 non-billable and 1 break/);
  assert.match(await output.inputValue(),/Entry lines: 2, 3, 5\./);
  const [positions]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-detail-csv').click()]);
  assert.equal(positions.suggestedFilename(),'billing-time-entry-rounding-scope-example-positions.csv');
  assert.equal(await fs.readFile(await positions.path(),'utf8'),
    'source_line,first_csv_line,raw_seconds,per_entry_seconds,per_entry_minus_raw_seconds\r\n'+
    '2,2,600,1800,1200\r\n3,2,600,1800,1200\r\n5,2,600,1800,1200\r\n6,6,1800,1800,0\r\n');
  await page.goto(host+tool+'#task-rounding-example',{waitUntil:'domcontentloaded'});
  await page.reload({waitUntil:'domcontentloaded'});
  const example=page.getByRole('button',{name:'Run the task rounding example',exact:true});
  const sampleLink=page.getByRole('link',{name:'Download the fictional task CSV',exact:true});
  assert.equal(await sampleLink.getAttribute('href'),'fictional-solidtime-task-report.csv');
  let bytes;
  if(stage)bytes=await fs.readFile(path.join(stage,taskSample));
  else{
   const [sampleDownload]=await Promise.all([page.waitForEvent('download'),sampleLink.press('Enter')]);
   assert.equal(sampleDownload.suggestedFilename(),'fictional-solidtime-task-report.csv');
   bytes=await fs.readFile(await sampleDownload.path());
  }
  assert.match(bytes.toString(),/^Description,Task,.*Tags\r\nPlan,Build page,/);
  await page.context().setOffline(true);
  await example.press('Enter');
  assert.equal(await grouping.inputValue(),'task');
  assert.equal(await page.getByLabel('Rounding step (whole minutes)').inputValue(),'15');
  assert.match(await output.inputValue(),/each entry: 120m 00s; after grouping: 105m 00s/);
  assert.match(await output.inputValue(),/day: 90m 00s\ntask: 105m 00s\nproject: 90m 00s\ndescription: 120m 00s\nDetails and CSV: task grouping only/);
  await file.setInputFiles({name:'renamed-task-example.csv',mimeType:'text/csv',buffer:bytes});
  await page.waitForFunction(()=>document.querySelector('#f-entries').value.includes('Package files'));
  // Select another valid policy; the downloaded fixture is still not real usage.
  await grouping.selectOption('project');
  await run.click();
  assert.match(await output.inputValue(),/after grouping: 90m 00s/);
  assert.equal(await page.evaluate(()=>window.realRuns),0);
  await page.locator('#f-entries').fill(bytes.toString().replace('0:16:00','0:17:00'));
  await run.click();
  assert.equal(await page.evaluate(()=>window.realRuns),1);
  assert.deepEqual(errors,[]);
  console.log((stage?'Staged':'Live')+' 360px: CSV 90/60/30, task result 120/105, blank task rejection, redacted downloads and sample reset; analytics blocked.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
