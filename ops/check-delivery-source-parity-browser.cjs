'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require(process.argv[2] || 'playwright');
const root = path.resolve(process.argv[4] || 'public');
const origin = 'https://kit.chcbz.net';

(async () => {
  const browser = await chromium.launch({executablePath:process.argv[3]});
  try {
    const ctx = await browser.newContext({viewport:{width:360,height:640}});
    await ctx.addInitScript(() => {
      Object.defineProperty(navigator,'doNotTrack',{value:'1'});
      window.realRuns=0;
      document.addEventListener('kit:real-tool-run',() => window.realRuns++,true);
    });
    const missing=[];
    await ctx.route('**/*', async route => {
      const u = new URL(route.request().url());
      if(u.origin!==origin||route.request().method()!=='GET'||u.pathname.startsWith('/api/')) return route.abort();
      const file = path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
      assert.ok(file.startsWith(root+path.sep));
      try { await fs.access(file); }
      catch { missing.push(u.pathname); return route.abort(); }
      return route.fulfill({path:file});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(6000);
    const tool=slug => origin+'/tools/'+slug+'/';
    const open=async url=>assert.equal((await page.goto(url)).status(),200);
    const field=id=>page.locator('#'+id);
    const run=()=>field('tool-run').press('Enter');
    const output=()=>field('tool-output').inputValue();
    const load=async (id,slug,name)=>{
      const file=path.join(root,'tools',slug,name);
      await page.locator('#'+id+':enabled').setInputFiles(file);
      return JSON.stringify(JSON.parse(await fs.readFile(file,'utf8')));
    };
    const tile='tilejson-vector-layer-zoom-check';
    await open(tool(tile));
    const shortcut=page.getByRole('link',{name:'Open my TileJSON file',exact:true});
    assert.ok((await shortcut.boundingBox()).y<640);
    await shortcut.press('Enter');
    await page.waitForURL(tool(tile)+'#tilejson-layer-file');
    assert.equal(await field('f-capture').inputValue(),'');
    await ctx.setOffline(true);
    await load('tilejson-layer-file',tile,'fictional-layer-zoom-outside.json');
    await field('tilejson-layer-status').filter({hasText:'Local structure loaded'}).waitFor();
    await run();
    const result=await output();
    assert.match(result,/Findings: 1/);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'tool-result');
    await page.getByRole('button',{name:'Compare the two built-in responses'}).press('Enter');
    const compare=page.locator('#layer-zoom-compare [role=status]');
    await compare.filter({hasText:'Findings: 0'}).waitFor();
    assert.match(await compare.innerText(),/Findings: 1[\s\S]*Findings: 0/);
    assert.equal(await output(),result);
    await ctx.setOffline(false);
    const shop='shopify-variant-inventory-policy-readback';
    await open(tool(shop));
    const guide=page.getByRole('link',{name:'Check policy restoration after unblocking a variant',exact:true});
    assert.match(await guide.getAttribute('href'),/#inventory-policy-restore$/);
    await ctx.setOffline(true);
    async function policyInput(fieldName, fixture) {
      const value=await load('json-'+fieldName,shop,'fictional-restore-'+fixture+'.json');
      await page.waitForFunction(([id,wanted])=>{
        try { return JSON.stringify(JSON.parse(document.querySelector(id).value))===wanted; }
        catch { return false; }
      },['#f-'+fieldName,value]);
    }
    await policyInput('approved','approved');
    for(const [name,count] of [['stuck',1],['sibling',1],['restored',0]]){
      await policyInput('capture',name);
      await run();
      assert.match(await output(),new RegExp('policy differences: '+count+'; unresolved: 0'));
    }
    assert.equal(await page.evaluate(()=>window.realRuns),0);
    await ctx.setOffline(false);
    const stripe='stripe-charge-captured-amount-review';
    await open(tool(stripe));
    await ctx.setOffline(true);
    await load('stripe-capture-json',stripe,'fictional-charge-snapshots.json');
    await field('tool-status').filter({hasText:'JSON loaded locally'}).waitFor();
    await run();
    assert.match(await output(),/partial: 2/);
    await field('stripe-capture-json').setInputFiles({
      name:'wrong.json',mimeType:'application/json',buffer:Buffer.from('{"object":"payment_intent"}'),
    });
    await field('tool-status').filter({hasText:'not PaymentIntent'}).waitFor();
    assert.ok(await field('tool-result').isHidden());
    await ctx.setOffline(false);
    await open(tool('odoo-external-id-model-scope-review')+'#example');
    assert.match(await field('maintenance-workflow').innerText(),/Keep every registry row/);
    await run();
    assert.match(await output(),/REGISTRY_ID_AMBIGUOUS/);
    await open(tool('wcag-reflow-overflow-readback')+'#example');
    assert.match(await field('maintenance-workflow').innerText(),/200% zoom alone/);
    await run();
    assert.match(await output(),/overflow: 28 CSS px/);
    await field('f-viewport').fill('390');
    await field('f-content').fill('390');
    await run();
    assert.match(await output(),/not at the reference dimension[\s\S]*No cross-axis overflow/);
    await open(tool('bigquery-ndjson-physical-record-review'));
    const quick=page.locator('section[aria-label="OpenChronology sample runs"]');
    const pack=quick.getByRole('link',{name:'Download OpenChronology fixtures and worksheet (ZIP)'});
    assert.ok((await pack.boundingBox()).y<640);
    const [download]=await Promise.all([page.waitForEvent('download'),pack.click()]);
    assert.deepEqual(await fs.readFile(await download.path()),await fs.readFile(path.join(root,'collections/commerce/chronstream-acceptance-pack.zip')));
    assert.ok(await field('tool-run').evaluate(node=>Boolean(node.compareDocumentPosition(document.getElementById('chronstream-framing')) & Node.DOCUMENT_POSITION_FOLLOWING)));
    await quick.getByRole('button',{name:'Run split event',exact:true}).click();
    assert.match(await output(),/Line 2: not one complete JSON value[\s\S]+Line 3:/);
    await quick.getByRole('button',{name:'Run second header',exact:true}).click();
    assert.match(await output(),/Complete object lines: 2\.[\s\S]+No framing findings/);
    assert.equal(await field('tool-result').getByRole('link',{name:/two-case OpenChronology acceptance worksheet/}).getAttribute('href'),'/collections/commerce/spreadsheet-export-readback.html#chronstream-acceptance');
    await page.getByRole('button',{name:'Run the truncated sample',exact:true}).click();
    assert.equal(await field('f-expectedCount').inputValue(),'3');
    assert.match(await output(),/review required[\s\S]+Line 3:/);
    await page.getByRole('button',{name:'Run the complete sample',exact:true}).click();
    assert.match(await output(),/matches the supplied count/);
    await open(tool('http-redirect-captured-hop-linkage-review')+'#example');
    await run();
    assert.match(await output(),/Captured requests link in order/);
    await field('f-data').fill(JSON.stringify([{url:'https://capture.invalid/a',status:301,location:'/b'},{url:'https://capture.invalid/c',status:200}]));
    await run();
    assert.match(await output(),/next request differs from the resolved Location/);
    await open(tool('openapi-server-variable-substitution-review')+'#example');
    assert.match(await field('maintenance-workflow').innerText(),/declared default and chosen value/);
    await run();
    assert.match(await output(),/https:\/\/us\.example\/v1/);
    await field('f-values').fill('{}');
    await run();
    assert.match(await output(),/https:\/\/eu\.example\/v1/);
    await field('f-values').fill('{"region":"uk"}');
    await run();
    assert.match(await field('tool-status').innerText(),/supplied value outside its enum/);
    await open(tool('iiif-image-output-limit-check')+'#client-service-limit-proof');
    assert.match(await field('client-service-limit-proof').innerText(),/checker reports declared service limits only/);
    const [iiifDownload]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'fictional area-only info.json',exact:true}).click()]);
    assert.equal(iiifDownload.suggestedFilename(),'fictional-area-only-info.json');
    await page.locator('#iiif-limit-file:enabled').setInputFiles(await iiifDownload.path());
    await page.waitForFunction(()=>document.querySelector('#f-info').value.includes('1500000'));
    for(const [w,h,expected] of [['1600','900',/Within the supplied declared limits/],['1450','1100',/Area: 1595000 exceeds 1500000/],['1500','1000',/Within the supplied declared limits/]]){
      await field('f-width').fill(w);
      await field('f-height').fill(h);
      await run();
      assert.match(await output(),expected);
    }
    await open(origin+'/collections/commerce/soft-404-after-migration.html#legacy-newsroom-cutover');
    assert.equal(await field('legacy-newsroom-cutover').count(),1);
    const [worksheet]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download a six-case launch worksheet',exact:true}).click()]);
    assert.equal(worksheet.suggestedFilename(),'legacy-newsroom-cutover-example.csv');
    const rows=(await fs.readFile(await worksheet.path(),'utf8')).trimEnd().split(/\r?\n/);
    assert.equal(rows.length,7);
    assert.ok(rows.slice(1).every(row=>row.includes('.invalid')&&row.endsWith(',,')));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    await open(origin+'/invitations/');
    const pilots=page.getByRole('navigation',{name:'Proposed pilot samples'});
    assert.deepEqual(await pilots.getByRole('link').allTextContents(),[
      'Bookkeeping receipt-gap sample — US$29','Shopify redirect review sample — US$19',
      'Print listing-size guide sample — US$15','Subtitle checklist sample — US$19','One-path staging QA report — US$75',
    ]);
    const openDownload=async (target,name,source)=>{
      await open(origin+'/invitations/');
      await page.locator('a[href="'+target+'"]').first().click();
      await page.waitForURL(origin+target);
      const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name,exact:true}).click()]);
      assert.deepEqual(await fs.readFile(await download.path()),await fs.readFile(path.join(root,source)));
    };
    await openDownload('/redirect-desk/signoff-invite.html#editor-link-repair','Download a fictional before-and-after report (CSV)','redirect-desk/editor-link-repair-example.csv');
    await openDownload('/collections/print/pdf-form-tab-order-check.html#recipient-viewer-handoff','Download the blank keyboard handoff record (TXT)','collections/print/pdf-form-keyboard-handoff.txt');
    await open(origin+'/invitations/');
    const [printWorksheet]=await Promise.all([page.waitForEvent('download'),page.locator('a[href="/tools/threemf-single-mesh-unit-envelope/print-handoff-record.txt"]').click()]);
    assert.deepEqual(await fs.readFile(await printWorksheet.path()),await fs.readFile(path.join(root,'tools/threemf-single-mesh-unit-envelope/print-handoff-record.txt')));
    for(const language of ['','/zh']){
      for(const [route,target] of [
        ['/caption-preflight/','caption-input-heading'],
        ['/caption-preflight/utf8/','convert-title'],
        ['/tools/srt-webvtt-export/','webvtt-srt-file'],
      ]){
        await open(origin+language+'/collections/media/');
        const href=route+'?via=kit-media-directory#'+target;
        await field('media-subtitle-shortcuts').locator('a[href="'+href+'"]').click();
        await page.waitForURL(origin+href);
        await field(target).waitFor();
      }
      await open(origin+language+'/collections/commerce/');
      for(const topic of ['migration','bookkeeping']){
        assert.equal(await page.locator('link[rel="alternate"][type="application/rss+xml"][href="'+origin+'/invitations/'+topic+'-field-notes.rss"]').count(),1);
        assert.ok(await page.locator('main a[href="/invitations/'+topic+'-field-notes.rss"]').isVisible());
      }
      assert.ok(await page.locator('a[href="/tools/csv-import-receipt-key-tieout/#worked-example"]').isVisible());
      await open(origin+language+'/collections/print/');
      for(const id of ['a1-a2-photo-print','gimp-poster-fit-proof'])
        assert.ok(await page.locator('a[href="/print-size-check/metric-frame-guide.html#'+id+'"]').isVisible());
    }
    await open(tool('soft-404-evidence-check')+'#example');
    await run();
    const repair=field('tool-result').getByRole('link',{name:/Decide whether to redirect/});
    assert.ok(await repair.isVisible());
    const [repairPage]=await Promise.all([page.waitForEvent('popup'),repair.click()]);
    await repairPage.waitForURL(origin+'/collections/commerce/soft-404-after-migration.html#repair');
    await repairPage.locator('#repair').waitFor();
    await repairPage.close();
    assert.ok(await field('tool-result').isVisible());
    await open(origin+'/collections/commerce/bank-csv-import-checklist.html');
    await page.getByRole('link',{name:'Try the three-row impossible-date example'}).click();
    await page.waitForURL(tool('csv-bank-date-order-preflight')+'#impossible-date-evidence');
    for(const key of ['statementDateControl','statementDateInvalid']){
      await page.locator('[data-kit-demo="'+key+'"]').click();
      assert.match(await output(),/DD\/MM only 0; MM\/DD only 1; meaning changes if swapped 1/);
      const [findings]=await Promise.all([page.waitForEvent('download'),field('tool-review-csv').click()]);
      assert.equal((await fs.readFile(await findings.path(),'utf8')).includes('invalid_calendar_date'),key==='statementDateInvalid');
    }
    await open(origin+'/collections/commerce/csv-duplicate-header-case.html#sqlite-generated-column-position');
    const downloaded=async name=>{
      const [d]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name,exact:true}).click()]);
      return {name:d.suggestedFilename(),buffer:await fs.readFile(await d.path())};
    };
    const header=await downloaded('four-column CSV header');
    const meta=await downloaded('SQLite metadata capture');
    await page.getByRole('link',{name:'local destination checker',exact:true}).click();
    await page.waitForURL(tool('sqlite-csv-destination-column-review')+'#import-header-file');
    await page.locator('#import-header-file:enabled').setInputFiles({...header,mimeType:'text/csv'});
    await field('tool-status').filter({hasText:'CSV loaded locally'}).waitFor();
    await page.locator('#sqlite-metadata-file:enabled').setInputFiles({...meta,mimeType:'application/json'});
    await field('tool-status').filter({hasText:'JSON loaded locally'}).waitFor();
    await run();
    assert.match(await output(),/2 hidden or generated columns excluded[\s\S]*CSV column 4: exact name match \(destination position 2\)/);
    await open(origin+'/collections/commerce/csv-duplicate-header-case.html#quoted-header-wrong-separator');
    await page.getByRole('link',{name:'Open my header with the export’s separator',exact:true}).click();
    await page.waitForURL(tool('csv-import-header-collision-review')+'#csv-local-input');
    await field('f-data').fill('"sku";"sku"');
    await run();
    assert.match(await field('tool-status').innerText(),/Semicolon \(2 columns\)/);
    await field('f-delimiter').selectOption('semicolon');
    await run();
    assert.match(await output(),/Columns: 2; findings: 1/);
    const mapGuide='/collections/print/map-delivery-coordinate-readback.html#maplibre-style-zoom-boundary';
    await open(tool(tile));
    assert.equal(await page.getByRole('link',{name:/Check the MapLibre style zoom boundary/}).getAttribute('href'),mapGuide);
    await open(origin+mapGuide);
    const styleJson=await downloaded('download the matching MapLibre style comparison');
    const tileJson=await downloaded('matching four-layer TileJSON');
    await page.getByRole('link',{name:'local style checker',exact:true}).click();
    await page.waitForURL(tool('map-style-vector-source-layer-check'));
    for(const [key,fixture] of [['style',styleJson],['metadata',tileJson]]){
      await page.locator('#style-handoff-'+key+':enabled').setInputFiles({...fixture,mimeType:'application/json'});
      await field('tool-status').filter({hasText:'JSON loaded locally'}).waitFor();
    }
    await field('f-source').fill('example');
    await field('f-cameraZoom').fill('5.99');
    await run();
    assert.match(await output(),/Not excluded by declared style zoom bounds: 2 \(1, 2\)/);
    await field('f-cameraZoom').fill('6');
    await run();
    assert.match(await output(),/At or above declared style maxzoom: 1 \(1\)\.\nNot excluded by declared style zoom bounds: 1 \(2\)/);
    const timeGuide='/collections/commerce/timesheet-export-discrepancy-preview.html#rounding-offsets';
    await open(origin+timeGuide);
    const offsets=await downloaded('Download the four-row TSV');
    await field('rounding-offsets').locator('xpath=following-sibling::p[1]').getByRole('link',{name:'time rounding checker',exact:true}).click();
    await page.waitForURL(tool('billing-time-entry-rounding-scope'));
    await page.locator('#time-rounding-tsv:enabled').setInputFiles({...offsets,mimeType:'text/tab-separated-values'});
    await field('tool-status').filter({hasText:/opened locally|loaded locally/i}).waitFor();
    await field('f-minutes').fill('1');
    await field('f-direction').selectOption('nearest');
    await run();
    assert.match(await output(),/Each entry minus after grouping: 0m 00s[\s\S]*1 higher by a total of \+1m 00s; 1 lower by a total of −1m 00s/);
    assert.equal(await page.getByRole('link',{name:/See why a zero net/}).getAttribute('href'),timeGuide);
    await open(tool('wcag-text-contrast-size-threshold'));
    const contrast=JSON.parse((await downloaded('Download three component-test cases (JSON)')).buffer);
    for(const [i,label] of ['Run white text at 16px','Run black text at 16px','Run white text at 24px'].entries()){
      await page.getByRole('button',{name:label,exact:true}).click();
      const {meetsMinimum,expectedRatio}=contrast.cases[i];
      const reported=await output();
      assert.ok(reported.includes(expectedRatio.toFixed(6)+':1'));
      assert.match(reported,meetsMinimum?/Meets/:/Below/);
    }
    await open(origin+'/collections/print/epub-container-and-isbn-handoff.html#package-metadata');
    await page.getByRole('link',{name:'Open the extracted OPF locally',exact:true}).click();
    await page.waitForURL(tool('epub-package-identifier-reference-readback')+'#opf-identifier-input');
    const opf=await downloaded('Download the fictional missing-reference OPF');
    const opfPicker=page.locator('#identifier-opf-file:enabled');
    await opfPicker.setInputFiles({...opf,mimeType:'application/oebps-package+xml'});
    await field('identifier-opf-status').filter({hasText:'OPF identifiers loaded locally'}).waitFor();
    assert.equal(await field('f-ids').inputValue(),'vendor-id\npublication-id');
    await run();
    assert.match(await output(),/No supplied dc:identifier ID matches/);
    await opfPicker.setInputFiles({name:'invalid.opf',mimeType:'application/xml',buffer:Buffer.from('<package>')});
    await field('identifier-opf-status').filter({hasText:'not well-formed XML'}).waitFor();
    assert.equal(await field('f-ref').inputValue(),'');
    assert.ok(await field('tool-result').isHidden());
    assert.ok(await field('tool-run').isDisabled());
    await open(origin+'/collections/commerce/pcb-bom-and-placement-handoff.html#pcb-ready-to-check');
    const bom=await downloaded('Download the blank BOM intent TSV');
    assert.deepEqual(bom.buffer,await fs.readFile(path.join(root,'tools/pcb-bom-placement-designator-check/input-bom.tsv')));
    await page.getByRole('link',{name:'open the position and rotation comparator',exact:true}).click();
    await page.waitForURL(tool('pcb-placement-coordinate-readback')+'#input-heading');
    await field('input-heading').waitFor();
    assert.deepEqual(missing,[]);
    console.log('Staged tool paths, pilot navigation, and invitation downloads passed at 360px without reaching any external collector or analyzed URL.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
