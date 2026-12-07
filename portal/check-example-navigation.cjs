'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require(process.argv[2]);
const manifest=require(path.resolve(process.env.KIT_PORTAL_OUT||path.join(__dirname,'../public'),'portal-assets/tools-manifest.json'));
const origin=new URL(process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net').origin;
const groups={commerce:'route',print:'print',media:'caption'};
const cases=[
 ['commerce','stock-count-variance','zero net variance','库位差异相抵'],
 ['commerce','purchase-order-receiving','damaged on arrival','到货破损'],
 ['print','pdf-production-box-audit','top bleed short','顶部出血不足'],
 ['print','cmyk-coverage-audit','swatches over ink limit','色样墨量超限'],
 ['media','bilingual-cue-pairer','cue boundary mismatch','双语字幕时间错位']
];

(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3],args:['--no-zygote','--disable-gpu','--js-flags=--jitless']});
 try {
  const page=await browser.newPage({viewport:{width:360,height:780},extraHTTPHeaders:{DNT:'1'}});
  await page.context().addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
  page.setDefaultTimeout(5000);
  const blocked=[];
  await page.context().route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin&&route.request().method()==='GET'&&!url.pathname.startsWith('/api/'))return route.continue();
   blocked.push(url.href);return route.abort();
  });
  for(const lang of ['','/zh'])for(const group of ['all',...Object.keys(groups)]){
   const path=lang+(group==='all'?'/':`/collections/${group}/`);
   assert.equal((await page.goto(origin+path)).status(),200);
   const list=manifest.filter(tool=>group==='all'||tool.theme===groups[group]);
   const links=await page.locator('.card').evaluateAll(cards=>cards.flatMap(card=>{
    const example=card.querySelector('.try-example');
    return example?[[card.dataset.tool,card.querySelector('.go').getAttribute('href'),example.getAttribute('href')]]:[];
   }));
   assert.deepEqual(links.sort(),list.map(({slug,exampleFragment})=>[slug,`/${slug}/`,`/${slug}/#${exampleFragment}`]).sort(),path);
   assert.equal(await page.locator('.try-example').first().textContent(),lang?'试用示例':'Try example');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${path} fits mobile`);
  }
  for(const lang of ['', '/zh'])for(const slug of ['weighted-mat-borders','poster-tube-clearance','lyric-lrc-subtitles']){
   await page.goto(origin+lang+'/');
   const card=page.locator(`[data-tool="tools/${slug}"]`);
   await page.getByRole('searchbox').fill(await card.locator('h3').textContent());
   await card.locator('.try-example').click();
   await page.waitForURL(`**/${slug}/#worked-example`);
   const fields=page.locator('#tool-form [data-field]');
   assert.ok(await fields.evaluateAll(nodes=>nodes.length>0&&nodes.every(node=>node.value===node.dataset.guideValue)),slug);
   await page.locator('#tool-run').click();
   await page.locator('#tool-result').waitFor();
   const [sample]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-download').click()]);
   assert.match(sample.suggestedFilename(),/-example\.(txt|srt)$/);
  }
  for(const [path,slug] of [['/','inventory-available-units'],['/zh/collections/print/','booklet-sheet-pairs'],['/collections/media/','srt-webvtt-export']]){
   await page.goto(origin+path);
   const card=page.locator(`[data-tool="tools/${slug}"]`);
   await page.getByRole('searchbox').fill(await card.locator('h3').textContent());
   const defaultExample=manifest.find(tool=>tool.slug===`tools/${slug}`).exampleFragment==='example';
   if(defaultExample)await card.locator('.try-example').click();
   else await page.goto(origin+`/tools/${slug}/#example`);
   await page.waitForURL(`**/${slug}/#example`);
   await page.waitForFunction(()=>!document.querySelector('#tool-run')?.disabled);
   const fields=page.locator('#tool-form [data-field]');
   assert.ok(await fields.count(),slug);
   assert.ok(await fields.first().inputValue(),`${slug} example populated`);
   assert.equal(await page.locator('#tool-result').isVisible(),false);
   await page.locator('#tool-run').click();
   await page.locator('#tool-result').waitFor();
   await page.goBack();
   await page.getByRole('searchbox').fill(await card.locator('h3').textContent());
   await card.locator('.go').click();
   await page.waitForURL(`**/${slug}/`);
   assert.equal(await fields.first().inputValue(),'');
  }
  for(const lang of ['','/zh'])for(const [group,slug,en,zh] of cases){
   await page.goto(origin+lang+(lang?`/collections/${group}/`:'/'));
   await page.getByRole('searchbox').fill(lang?zh:en);
   const card=page.locator(`[data-tool="tools/${slug}"]`);
   assert.equal(await page.locator('.card:visible').first().getAttribute('data-tool'),`tools/${slug}`);
   const example=card.locator('.try-example');
   const mismatch=slug==='bilingual-cue-pairer';
   assert.equal(await example.textContent(),mismatch?(lang?'试用错位示例':'Try mismatch example'):(lang?'试用示例':'Try example'));
   await example.click();
   await page.waitForURL(`**/${slug}/#worked-example`);
   await page.waitForFunction(()=>!document.querySelector('#tool-run')?.disabled);
   const fields=page.locator('#tool-form [data-field]');
   assert.ok(await fields.count(),slug);
   assert.ok(await fields.evaluateAll(nodes=>nodes.every(node=>node.value===node.dataset.guideValue)),slug+' loaded worked inputs');
   await page.locator('#tool-run').click();
   if(mismatch){
    const status=await page.locator('#tool-status').textContent();
    assert.match(status,/cue position 2/i);
    assert.match(status,/00:00:06,000/);
    assert.match(status,/00:00:06,200/);
    assert.equal(await page.locator('#tool-download').isVisible(),false);
    const translation=page.locator('#f-other');
    await translation.fill((await translation.inputValue()).replace('00:00:06,200','00:00:06,000'));
    await page.locator('#tool-run').click();
   }
   await page.locator('#tool-download').waitFor();
  }
  for(const [group,slug,expected] of [
   ['commerce','pick-wave-totals',/A1.*PEN.*5/s],
   ['commerce','catalog-price-direction',/^Compared 2 of 3 rows; blank comparison prices skipped: 1\.\nData row 2 · CAP: comparison price is not higher$/],
   ['commerce','variant-option-collisions',/^Product "Camp \/ Trail" · Color "Blue" · Size "M": "001" \[data row 1\]; "002" \[data row 2\]\nProduct "Camp" · Color "Trail \/ Blue" · Size "M": "003" \[data row 3\]; "004" \[data row 4\]$/],
   ['commerce','catalog-gtin-check',/^Checksum only; GTIN assignment and ownership not checked\.\nData row 1 · "DEMO-A": checksum matches\nData row 2 · "DEMO-B": last digit 6; expected 5\nData row 3 · "DEMO-C": enter 8, 12, 13 or 14 digits; keep leading zeros$/],
   ['commerce','product-feed-enum-audit',/^Data row 2 · "DEMO-B": invalid availability date; use YYYY-MM-DDThh:mmZ or a signed HHMM \/ HH:MM offset\nData row 3 · "DEMO-C": missing availability date$/],
   ['commerce','warehouse-transfer-check',/^Data row 1 · Transfer "T1" · SKU "001": 4d overdue; 6 units not received$/],
   ['commerce','order-packaging-materials',/^"tissue": 17 pieces\n"ribbon": 5 pieces$/],
   ['commerce','refund-unit-ceiling',/^Data row 1 · "ORDER1-L1": within quantity limit \(requested 3; available 3; remaining if accepted 0\)\nData row 2 · "ORDER1-L2": exceeds limit by 1 \(requested 1; available 0\)$/],
   ['commerce','supplier-lead-time',/^"Oak": median 7 days · observed 2–10 days across 3 completed POs\n"Elm": median 0 days · 1 completed PO; no range with one observation$/],
   ['print','print-run-paper-mass',/^One sheet: 0\.2 g\nNet run: 0\.2 g$/],
   ['print','paper-roll-length',/^Estimated total web: 75\.4 m\nEstimated usable: 73\.4 m\nRun comparison: short by 0\.6 m$/],
   ['print','paper-gsm-sample',/^Measured: 155 g\/m²\nDifference from label: 3\.33%\nResult: outside tolerance\nThe displayed difference is rounded; the unrounded difference is above the limit\.\nNet sample mass after tare: 7\.75 g\.$/],
   ['print','label-pitch-drift',/^First-label shift: 0 mm\nPitch correction: -0\.0004 mm per interval\nTest pitch: 31\.9996 mm$/],
   ['print','duplex-card-back-map',/^Back view, matching IDs \(left-right flip\):\nRow 1: "C" \| "A \| B"\nRow 2: "E" \| "D"$/],
   ['print','roll-fold-score-positions',/^Left \/ middle \/ tuck: 100\.001 \/ 100\.001 \/ 99\.998 mm\nScore from left: 100\.001 mm and 200\.002 mm$/],
   ['print','press-colour-station-count',/^Process: 4; distinct spot inks: 2\nStations needed: 6\nSingle-pass capacity: short by 1\nConfirm case variants \(counted separately\): "Gold", "gold"$/],
   ['print','turntable-frame-plan',/^Step: 30°\nViews: 0°, 30°, 60°, 90°, 120°, 150°, 180°, 210°, 240°, 270°, 300°, 330°\nOne loop: 0\.5 s$/],
   ['print','raw-card-exposure-budget',/^After reserve: 0 MB\nPer exposure: 30 MB\nEstimated whole exposures: 0$/],
   ['print','photo-gallery-upload-window',/^Payload: 240 MB\nEstimated window: 4 min 30 s$/],
   ['media','voiceover-read-estimate',/0\.5\s*s/i],
   ['media','prompter-card-breaks',/^CARD 1\nWelcome back everyone\.\n\nCARD 2\nOur next story begins\.$/],
   ['media','sample-loop-points',/^Start 4001; inclusive end 8000; length 4000 samples$/],
   ['media','music-usage-cue-sheet',/^Night Walk \| Lee \| 2 use\(s\) \| 40 s$/],
   ['media','shot-handle-pull',/^Pull 1001–1092 \(92 frames\); handles 2 head \/ 12 tail\nSource limit: 10 head \/ 0 tail requested handle frames unavailable\.$/],
   ['media','sequence-gap-list',/^Expected inclusive range: 1001–1005\nMissing at start \(1\):\nshot\.1001\.exr\nMissing inside delivery \(1\):\nshot\.1003\.exr\nMissing at end \(1\):\nshot\.1005\.exr$/],
   ['media','broadcast-backtime',/^18:26:00 Headlines \(45 s\)\n18:26:45 Interview \(180 s\)\n18:29:45 Credits \(15 s\)\nHard out: 18:30:00 · Total listed runtime: 00:04:00$/],
   ['media','mix-minus-routing',/^Return to "A \+ B" · other mics: "A", "B" · playback bus: "Playback"\nReturn to "A" · other mics: "A \+ B", "B" · playback bus: "Playback"\nReturn to "B" · other mics: "A \+ B", "A" · playback bus: "Playback"$/],
   ['commerce','parcel-billable-weight',/above the displayed 4\.5 kg boundary\.\nChargeable estimate: 5 kg$/]
  ]){
   await page.goto(origin+`/collections/${group}/`);
   const card=page.locator(`[data-tool="tools/${slug}"]`);
   await page.getByRole('searchbox').fill(await card.locator('h3').textContent());
   await card.locator('.try-example').click();
   await page.waitForURL(`**/${slug}/#worked-example`);
   const fields=page.locator('#tool-form [data-field]');
   assert.ok(await fields.evaluateAll(nodes=>nodes.length>0&&nodes.every(node=>node.hasAttribute('data-guide-value')&&node.value===node.dataset.guideValue)),slug);
   await page.locator('#tool-run').click();
   await page.locator('#tool-result').waitFor();
   assert.match(await page.locator('#tool-output').inputValue(),expected);
   if(slug==='sample-loop-points'){
    await page.locator('#f-s').fill('499.999999999');
    await page.locator('#tool-run').click();
    assert.equal(await page.locator('#tool-output').inputValue(),'Start 4000; inclusive end 8000; length 4001 samples');
   }
   if(slug==='product-feed-enum-audit'){
    const csv=page.locator('#f-csv');
    await csv.fill((await csv.inputValue()).replace('2027-02-29','2027-02-28').replace('DEMO-C,used,preorder,','DEMO-C,used,preorder,2027-03-01T12:00Z'));
    await page.locator('#tool-run').click();
    assert.equal(await page.locator('#tool-output').inputValue(),'No flags in the supported fields. Feed approval not checked.');
   }
   if(slug==='duplex-card-back-map'){
    await page.locator('#f-flip').fill('top-bottom');
    await page.locator('#tool-run').click();
    assert.equal(await page.locator('#tool-output').inputValue(),'Back view, matching IDs (top-bottom flip):\nRow 1: "D" | "E"\nRow 2: "A | B" | "C"');
   }
   if(slug==='paper-roll-length'){
    await page.locator('#f-required').fill('73.4');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),/short by <0\.05 m$/);
    await page.locator('#f-required').fill('');
    await page.locator('#f-leader').fill('0');
    for(const [diameter,length] of [['80.01','<0.05'],['80','0.0']]){
     await page.locator('#f-outer').fill(diameter);
     await page.locator('#tool-run').click();
     assert.equal(await page.locator('#tool-output').inputValue(),`Estimated total web: ${length} m\nEstimated usable: ${length} m`);
    }
   }
   if(slug==='photo-gallery-upload-window'){
    await page.locator('#f-overhead').fill('0');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),/Estimated window: 4 min 0 s$/);
    await page.locator('#f-files').fill('1');
    await page.locator('#f-size').fill('0.001');
    await page.locator('#tool-run').click();
    assert.equal(await page.locator('#tool-output').inputValue(),'Payload: 0.001 MB\nEstimated window: 0 min 1 s');
   }
   if(slug==='raw-card-exposure-budget'){
    for(const [free,count] of [['0.099999999999',2],['0.1',3]]){
     await page.locator('#f-free').fill(free);
     await page.locator('#tool-run').click();
     assert.match(await page.locator('#tool-output').inputValue(),new RegExp('Estimated whole exposures: '+count+'$'));
    }
   }
   if(slug==='prompter-card-breaks'){
    await page.locator('#f-limit').fill('3');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-status').textContent(),/Input line 3 has 4 words; limit is 3/);
    assert.equal(await page.locator('#tool-download').isVisible(),false);
    await page.locator('#f-limit').fill('5');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),expected);
   }
   if(slug==='press-colour-station-count'){
    await page.locator('#f-spots').fill('Gold\nGold');
    await page.locator('#tool-run').click();
    assert.equal(await page.locator('#tool-output').inputValue(),'Process: 4; distinct spot inks: 1\nStations needed: 5\nSingle-pass capacity: fits');
   }
   if(slug==='warehouse-transfer-check'){
    const pending=page.waitForEvent('download');
    await page.locator('#transfer-queue-download').click();
    const transferCsv=[];
    for await(const chunk of await (await pending).createReadStream())transferCsv.push(chunk);
    const csv=Buffer.concat(transferCsv).toString('utf8');
    assert.match(csv,/"1","T1","001","2026-06-01","2026-06-08","3","10","4","4","6",""/);
    assert.doesNotMatch(csv,/"T2"|"T3"/);
    await page.locator('#f-asof').fill('2026-06-09');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),/Data row 2 · Transfer "T2" · SKU "002": 1d overdue; 5 units not received/);
   }
   if(slug==='order-packaging-materials'){
    const input=page.locator('#f-csv'), original=await input.inputValue();
    const button=page.locator('#packing-supplies-download'), pending=page.waitForEvent('download');
    await button.click();
    const download=await pending, chunks=[];
    assert.equal(download.suggestedFilename(),'packing-supplies-pick-list.csv');
    for await(const chunk of await download.createReadStream())chunks.push(chunk);
    assert.equal(Buffer.concat(chunks).toString('utf8'),'\uFEFF"supply","pieces_needed","contributing_data_rows","picked_pieces","notes"\r\n"tissue","17","1; 2","",""\r\n"ribbon","5","3","",""\r\n');
    await input.fill(original+'\nplain,1,"box\nribbon: 999 pieces",1');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-status').textContent(),/Supply at data row 5 must be on one line/);
    assert.equal(await page.locator('#tool-result').isVisible(),false);
    assert.equal(await button.isVisible(),false);
    await input.fill(original);
    await page.locator('#tool-run').click();
    assert.equal(await button.isVisible(),true);
   }
   if(slug==='refund-unit-ceiling'){
    const input=page.locator('#f-csv'), original=await input.inputValue();
    await input.fill(original+'\nORDER1-L1,5,2,1');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-status').textContent(),/Duplicate order-line ID at data rows 1 and 3/);
    assert.equal(await page.locator('#tool-result').isVisible(),false);
    await input.fill(original);
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),expected);
   }
   if(slug==='supplier-lead-time'){
    const input=page.locator('#f-csv'), original=await input.inputValue();
    await input.fill(original.replace('Elm,2026-01-05,2026-01-05','Elm,2026-01-05,'));
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-status').textContent(),/Data row 4: Use YYYY-MM-DD/);
    assert.equal(await page.locator('#tool-result').isVisible(),false);
    await input.fill(original);
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),expected);
   }
   if(slug==='print-run-paper-mass'){
    for(const [sheets,total] of [['4999','999.8 g'],['5000','1 kg']]){
     await page.locator('#f-sheets').fill(sheets);
     await page.locator('#tool-run').click();
     assert.equal(await page.locator('#tool-output').inputValue(),'One sheet: 0.2 g\nNet run: '+total);
    }
   }
   if(slug==='paper-gsm-sample'){
    await page.locator('#f-tol').fill('3.34');
    await page.locator('#tool-run').click();
    const output=await page.locator('#tool-output').inputValue();
    assert.match(output,/^Result: within tolerance$/m);
    assert.match(output,/\nNet sample mass after tare: 7\.75 g\.$/);
    const gsm=output.match(/^Measured: ([\d.]+) g\/m²/)[1];
    await page.locator('a[href="/tools/print-run-paper-mass/"]').click();
    for(const [id,value] of [['w','500'],['h','700'],['gsm',gsm],['sheets','1000']])
     await page.locator('#f-'+id).fill(value);
    await page.locator('#tool-run').click();
    assert.equal(await page.locator('#tool-output').inputValue(),'One sheet: 54.25 g\nNet run: 54.25 kg');
   }
   if(slug==='turntable-frame-plan'){
    const pending=page.waitForEvent('download');
    await page.locator('#turntable-plan-download').click();
    const chunks=[];
    for await(const chunk of await (await pending).createReadStream())chunks.push(chunk);
    const lines=Buffer.concat(chunks).toString('utf8').trimEnd().split(/\r?\n/);
    assert.equal(lines.length,13);
    assert.equal(lines.at(-1),'12,330,0.458333,,');
    assert.ok(!lines.some(line=>line.split(',')[1]==='360'));
   }
   if(slug==='music-usage-cue-sheet'){
    const cue=page.locator('#f-src'), original=await cue.inputValue();
    await cue.fill(original.replace('2:20','2:10'));
    await page.locator('#tool-run').click();
    assert.equal(await page.locator('#tool-status').textContent(),'Line 3: Cue out must follow in.');
    assert.equal(await page.locator('#tool-result').isVisible(),false);
    await cue.fill(original);
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),expected);
   }
   if(slug==='shot-handle-pull'){
    await page.locator('a[href="/tools/sequence-gap-list/"]').click();
    await page.waitForURL('**/tools/sequence-gap-list/');
    const names=Array.from({length:92},(_,i)=>1001+i).filter(n=>![1001,1050,1092].includes(n)).map(n=>'shot.'+n+'.exr').join('\n');
    await page.locator('#f-src').fill(names);
    await page.locator('#tool-run').click();
    assert.equal(await page.locator('#tool-output').inputValue(),'shot.1050.exr');
    await page.locator('#f-expected').fill('1001,1092');
    await page.locator('#tool-run').click();
    assert.equal(await page.locator('#tool-output').inputValue(),
      'Expected inclusive range: 1001–1092\nMissing at start (1):\nshot.1001.exr\nMissing inside delivery (1):\nshot.1050.exr\nMissing at end (1):\nshot.1092.exr');
   }
   if(slug==='broadcast-backtime'){
    const script=page.locator('#f-src'),original=await script.inputValue();
    await script.fill(original.replace('Credits','Break | 30\nCredits'));
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),/^18:25:30 Headlines.*\n18:29:45 Credits \(15 s\)\nHard out: 18:30:00 · Total listed runtime: 00:04:30$/s);
    const pending=page.waitForEvent('download');
    await page.locator('#tool-download').click();
    const rundown=[];
    for await(const chunk of await (await pending).createReadStream())rundown.push(chunk);
    assert.match(Buffer.concat(rundown).toString('utf8'),/18:29:15 Break \(30 s\)\n18:29:45 Credits/);
   }
   if(slug==='parcel-billable-weight'){
    const pending=page.waitForEvent('download');
    await page.locator('#tool-download').click();
    const stream=await (await pending).createReadStream();
    const chunks=[];
    for await (const chunk of stream) chunks.push(chunk);
    const text=Buffer.concat(chunks).toString('utf8');
    assert.match(text,/Packed dimensions: 30\.000001 × 30 × 25 cm\nActual: 4\.5 kg; divisor 5000 cm³\/kg\./);
    assert.match(text,/Chargeable estimate: 5 kg/);
    await page.locator('#f-l').fill('30');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),/both weights \(equal\); increment 0\.5 kg\.\nChargeable estimate: 4\.5 kg$/);
   }
  }
  await page.goto(origin+'/tools/clip-subtitle-extract/');
  assert.equal(await page.locator('#f-src').inputValue(),'');
  await page.locator('#f-src').fill('Draft not to be overwritten');
  assert.equal(await page.locator('#tool-example-link').getAttribute('href'),origin+'/tools/clip-subtitle-extract/#worked-example');
  const [clipDemo]=await Promise.all([
   page.waitForEvent('popup',{timeout:10000}),page.locator('#tool-quick-example').click()
  ]);
  await clipDemo.waitForURL('**/clip-subtitle-extract/#worked-example');
  await clipDemo.locator('#tool-run').click();
  const srt=await clipDemo.locator('#tool-output').inputValue();
  assert.equal(srt,'1\n00:00:00,000 --> 00:00:01,000\nOpening line.\n\n2\n00:00:06,000 --> 00:00:07,000\nCafé closing soon.\n咖啡馆即将关门。');
  const clipDownload=clipDemo.waitForEvent('download'), clipBytes=[];
  await clipDemo.locator('#tool-download').click();
  const clipFile=await clipDownload;
  for await(const chunk of await clipFile.createReadStream())clipBytes.push(chunk);
  assert.equal(Buffer.concat(clipBytes).toString('utf8'),srt+'\n');
  await clipDemo.locator('#clip-workflow a[href="/tools/srt-webvtt-export/"]').click();
  await clipDemo.waitForURL('**/srt-webvtt-export/');
  await clipDemo.close();
  assert.equal(await page.locator('#f-src').inputValue(),'Draft not to be overwritten');
  const fixture='1\r\n00:00:02,000 --> 00:00:04,000\r\nCafé 字幕';
  const picker=page.locator('#clip-srt-file');
  for(const bytes of [Buffer.from(fixture,'utf8'),Buffer.concat([Buffer.from([255,254]),Buffer.from(fixture,'utf16le')])]){
   await picker.setInputFiles({name:'local.srt',mimeType:'application/x-subrip',buffer:bytes});
   await page.waitForFunction(()=>document.getElementById('tool-status').textContent.startsWith('SRT opened locally'));
   assert.equal(await page.locator('#f-src').inputValue(),fixture.replaceAll('\r',''));
   await page.locator('#f-start').fill('00:00:03,000');
   await page.locator('#f-end').fill('00:00:05,000');
   await page.locator('#tool-run').click();
   assert.equal(await page.locator('#tool-output').inputValue(),'1\n00:00:00,000 --> 00:00:01,000\nCafé 字幕');
  }
  await picker.setInputFiles({name:'bad.srt',mimeType:'application/x-subrip',buffer:Buffer.from([0xc3,0x28])});
  await page.waitForFunction(()=>document.getElementById('tool-status').textContent.includes('Existing caption text was kept.'));
  assert.equal(await page.locator('#f-src').inputValue(),fixture.replaceAll('\r',''));
  const feedbackOpening=page.waitForEvent('popup');
  await page.locator('#clip-feedback').click();
  const clipFeedback=await feedbackOpening;
  await clipFeedback.waitForURL('**/inquire/?tool=caption-preflight&purpose=feedback&topic=clip-subtitles');
  assert.equal(await clipFeedback.locator('select[name="tool"]').inputValue(),'caption-preflight');
  assert.match(await clipFeedback.locator('#scope-hint').textContent(),/finding the clip boundaries/);
  assert.equal(await clipFeedback.locator('textarea[name="note"]').inputValue(),'');
  await clipFeedback.close();
  assert.equal(await page.locator('#f-src').inputValue(),fixture.replaceAll('\r',''));
  await page.goto(origin+'/tools/srt-webvtt-export/');
  const vttPicker=page.locator('#webvtt-srt-file');
  const expectedVtt='WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nOpening line.\n\n00:00:06.000 --> 00:00:07.000\nCafé closing soon.\n咖啡馆即将关门。';
  for(const [name,buffer] of [[clipFile.suggestedFilename(),Buffer.concat(clipBytes)],['utf16be.srt',Buffer.concat([Buffer.from([254,255]),Buffer.from(srt,'utf16le').swap16()])]]){
   await vttPicker.setInputFiles({name,mimeType:'application/x-subrip',buffer});
   await page.waitForFunction(()=>document.getElementById('tool-status').textContent.startsWith('SRT opened locally'));
   await page.locator('#tool-run').click();
   assert.equal(await page.locator('#tool-output').inputValue(),expectedVtt);
  }
  const vttDownload=page.waitForEvent('download'), vttBytes=[];
  await page.locator('#tool-download').click();
  const vttFile=await vttDownload;
  assert.equal(vttFile.suggestedFilename(),'captions.vtt');
  for await(const chunk of await vttFile.createReadStream())vttBytes.push(chunk);
  assert.equal(Buffer.concat(vttBytes).toString('utf8'),expectedVtt+'\n');
  await page.locator('#f-src').fill(srt.replace(/^.+ --> .+$/gm,line=>' \t'+line+'\t '));
  await page.locator('#tool-run').click();
  assert.equal(await page.locator('#tool-output').inputValue(),expectedVtt);
  await page.goto(origin+'/redirect-desk/sku-audit-guide.html');
  await page.locator('a[href="/tools/variant-option-collisions/#worked-example"]').click();
  await page.waitForURL('**/variant-option-collisions/#worked-example');
  await page.locator('#tool-run').click();
  assert.match(await page.locator('#tool-output').inputValue(),/"004" \[data row 4\]/);
  await page.goto(origin+'/tools/pick-wave-totals/#worked-example');
  await page.locator('a[href="/tools/bin-replenishment-moves/#worked-example"]').click();
  await page.waitForURL('**/bin-replenishment-moves/#worked-example');
  await page.goto(origin+'/collections/commerce/inventory-handoff.html');
  await page.locator('a[href="/tools/bin-replenishment-moves/#worked-example"]').click();
  await page.waitForURL('**/bin-replenishment-moves/#worked-example');
  const repair=page.locator('#f-csv');
  await repair.fill('sku,pick_stock,target,reserve\n0001,1,3,2\n"WARE\nBIN",1,3,1');
  await page.locator('#tool-run').click();
  assert.match(await page.locator('#tool-status').textContent(),/SKU at data row 2 must be on one line/);
  assert.equal(await page.locator('#bin-move-review-download').isVisible(),false);
  await repair.fill('sku,pick_stock,target,reserve\n0001,1,3,2\n"WARE, BIN",1,3,1');
  await page.locator('#tool-run').click();
  assert.match(await page.locator('#tool-output').inputValue(),/WARE, BIN: move 1; still short 1/);
  const replenishmentDownload=page.waitForEvent('download');
  await page.locator('#bin-move-review-download').click();
  const replenishmentCsv=[];
  for await(const chunk of await (await replenishmentDownload).createReadStream())replenishmentCsv.push(chunk);
  assert.match(Buffer.concat(replenishmentCsv).toString('utf8'),/"2","WARE, BIN","1","3","1","1","2","0","1"/);
  await page.goto(origin+'/tools/press-paper-order/#worked-example');
  await page.locator('a[href="/tools/print-run-paper-mass/#worked-example"]').click();
  await page.waitForURL('**/print-run-paper-mass/#worked-example');
  assert.deepEqual(blocked,[]);
  console.log('Eight bilingual directory pages, thirty-eight worked paths, legacy defaults, paper weight and SKU handoffs, VFX delivery boundaries and multilingual clip-to-WebVTT handoff passed.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
