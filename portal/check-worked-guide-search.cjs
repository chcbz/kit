'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const origin=process.env.KIT_GUIDE_ORIGIN||'https://kit.chcbz.net';
assert.match(origin,/^(?:https:\/\/kit\.chcbz\.net|http:\/\/127\.0\.0\.1:[0-9]+)$/);
const fixtures=[
 ['commerce','PHP CSV quoted newline','PHP CSV 引号内换行','/collections/commerce/spreadsheet-export-readback.html#php-csv-quoted-newline'],
 ['commerce','str_getcsv multiline','str_getcsv 跨行','/collections/commerce/spreadsheet-export-readback.html#php-csv-quoted-newline'],
 ['print','Paste print dimensions from Excel','从 Excel 粘贴印刷尺寸','/print-size-check/collection-guide-sample.html#worksheet-brief'],
 ['print','Check wall art sizes from Google Sheets','谷歌表格批量检查挂画尺寸','/print-size-check/collection-guide-sample.html#worksheet-brief'],
 ['commerce','hire someone to review an existing Shopify redirect CSV','找人审核现有 Shopify 跳转 CSV','/redirect-desk/sample-review.html#review-scope'],
 ['commerce','quote for a Shopify redirect map review','Shopify 迁店跳转表审核报价','/redirect-desk/sample-review.html#review-scope'],
 ['media','paid reusable SRT delivery checklist','可复用 SRT 交付清单报价','/caption-preflight/checklist-sample.html#checklist-pilot'],
 ['print','PDF to Excel same row count but missing files','PDF 转 Excel 漏文件','/collections/print/pdf-text-extraction-proof.html#pdf-filename-row-coverage'],
 ['print','match PDF filenames to Excel rows','PDF 导出到 Excel 文件名对不上','/collections/print/pdf-text-extraction-proof.html#pdf-filename-row-coverage'],
 ['commerce','Cloudflare Bulk Redirects CSV with no header','Cloudflare 批量重定向 CSV 不要表头','/collections/commerce/soft-404-after-migration.html#cloudflare-bulk-redirect-csv'],
 ['commerce','Cloudflare Bulk Redirects preserve query string discards target query','Cloudflare 批量重定向保留查询参数覆盖目标参数','/collections/commerce/soft-404-after-migration.html#cloudflare-bulk-redirect-csv'],
 ['commerce','Tabularis CSV duplicate column name after automatic rename','Tabularis CSV 导入自动改名后重复列','/collections/commerce/csv-duplicate-header-case.html#tabularis-csv-suffix'],
 ['commerce','CSV import generated suffix duplicates an existing column','CSV 导入自动加后缀导致列名重复','/collections/commerce/csv-duplicate-header-case.html#tabularis-csv-suffix'],
 ['commerce','CSV preview automatic rename causes duplicate headers','CSV 预览生成的后缀和现有表头冲突','/collections/commerce/csv-duplicate-header-case.html#tabularis-csv-suffix'],
 ['commerce','Why does R read.csv import automatically rename duplicate column names?','R 语言导入 CSV 自动重命名重复列名','/collections/commerce/r-read-csv-duplicate-column-names.html#reproduce'],
 ['commerce','read.csv turns Amount into Amount.2','read.csv 把第二个 Amount 改成 Amount.2','/collections/commerce/r-read-csv-duplicate-column-names.html#reproduce'],
 ['commerce','base R read.csv check.names FALSE duplicate headers','R read.csv check.names FALSE 保留重复表头','/collections/commerce/r-read-csv-duplicate-column-names.html#reproduce'],
 ['commerce','empty Parquet file zero row groups','Parquet 没有行组还是有一个空行组','/collections/commerce/spreadsheet-export-readback.html#duckdb-parquet-footer-counts'],
 ['commerce','Read Parquet footer row counts with DuckDB','DuckDB 如何读取 Parquet 页脚行数','/collections/commerce/spreadsheet-export-readback.html#duckdb-parquet-footer-counts'],
 ['media','the last SRT cue ends after the video','SRT 最后一条字幕超出视频时长','/caption-preflight/checklist-sample.html#picture-cut-control'],
 ['print','compare trim and bleed between proof and final PDF','PDF 样稿和成品的裁切框出血对比','/print-size-check/asymmetric-bleed-guide.html#proof-final-pdf'],
 ['print','PDF export preset strips bleed','PDF 导出预设忽略出血','/print-size-check/asymmetric-bleed-guide.html#export-preset-zero-bleed'],
 ['print','both PDFs have zero bleed','PDF 两份都是零出血','/print-size-check/asymmetric-bleed-guide.html#matching-zero-bleed'],
 ['commerce','hire someone for a staging onboarding QA report','找人做预发布注册流程的验收报告','/collections/commerce/questionnaire-full-page-capture-handoff.html#one-path-qa-pilot'],
 ['commerce','paid pre launch questionnaire smoke test','测试环境问卷付费验收报价','/collections/commerce/questionnaire-full-page-capture-handoff.html#one-path-qa-pilot'],
 ['commerce','onboarding stuck on Saving after Continue how to retest','注册流程点继续卡在保存如何复测','/collections/commerce/questionnaire-full-page-capture-handoff.html#onboarding-observation-card'],
 ['print','Turf wrapped bbox returns false for points inside a MultiPolygon','Turf 跨日期变更线的边界框内的点被判为外部','/collections/print/map-delivery-coordinate-readback.html#turf-wrapped-bbox-shortcut'],
 ['print','Turf booleanPointInPolygon rejects inside points when bbox crosses the antimeridian','Turf 跨日界线 bbox 点在框内却返回 false','/collections/print/map-delivery-coordinate-readback.html#turf-wrapped-bbox-shortcut'],
 ['media','SRT blank line inside a cue','SRT 字幕正文里有空白行','/caption-preflight/srt-upload-troubleshooting.html#blank-line-inside-srt-cue'],
 ['media','SRT empty line within subtitle text after editing','SRT 改词后字幕文本中间多了空行','/caption-preflight/srt-upload-troubleshooting.html#blank-line-inside-srt-cue'],
 ['commerce','camt.053 no missing pages but closing balance differs','camt.053 页码连续但余额差一分钱','/collections/commerce/bank-csv-import-checklist.html#camt053-page-balance-continuity'],
 ['commerce','camt053 opening balance mismatch between pages','camt053 分页之间的过账余额怎么衔接','/collections/commerce/bank-csv-import-checklist.html#camt053-page-balance-continuity'],
 ['commerce','PHP CSV trailing backslash swallows next row','PHP CSV 反斜杠吞掉下一行','/collections/commerce/spreadsheet-export-readback.html#php-csv-trailing-backslash'],
 ['commerce','OpenCode CSV preview skips quoted empty single-column records','CSV 单列预览漏掉双引号空值','/collections/commerce/spreadsheet-export-readback.html#csv-quoted-empty-preview'],
 ['commerce','CSV preview drops quoted empty fields','CSV 预览时引号包裹的空字段被跳过','/collections/commerce/spreadsheet-export-readback.html#csv-quoted-empty-preview'],
 ['commerce','CSV with a quoted tab is misread as TSV','CSV 引号内的制表符被当分隔符','/collections/commerce/spreadsheet-export-readback.html#csv-quoted-tab-delimiter'],
 ['commerce','CSV clipboard preview splits tabs inside a quoted note','CSV 粘贴后引号内的制表符导致错列','/collections/commerce/spreadsheet-export-readback.html#csv-quoted-tab-delimiter'],
 ['print','Read IDML page dimensions without opening InDesign','不用 InDesign 读取 IDML 页面尺寸','/tools/idml-document-page-size-review/#read-idml-page-bounds'],
 ['commerce','Moodle question bank import spot check','Moodle 题库导入怎么抽查','/collections/commerce/questionnaire-full-page-capture-handoff.html#question-bank-import-sample'],
 ['commerce','commission import totals match but a receipt is missing','佣金导入总额一致却少一笔','/collections/commerce/questionnaire-full-page-capture-handoff.html#commission-import-acceptance'],
 ['commerce','Where is the Shopify monthly reconciliation report PDF?','Shopify 月度对账报告 PDF 在哪里','/collections/commerce/shopify-sales-payout-bank-check.html#monthly-reconciliation-report'],
 ['commerce','Shopify payout sent in April but bank deposit arrived the next month','Shopify 上月打款下月到账怎么对账','/collections/commerce/shopify-sales-payout-bank-check.html#monthly-reconciliation-report'],
 ['print','Can an A4 PDF at 600 dpi print at 36 by 48 inches?','A4 600 DPI 放大到 36×48 英寸海报','/print-size-check/metric-frame-guide.html#a4-to-36x48-poster'],
 ['commerce','bank CSV local amount vs account amount','银行 CSV 本地金额和账户金额不一样','/collections/commerce/bank-csv-import-checklist.html#bank-account-vs-local-currency'],
 ['media','WebVTT duplicate cue identifiers after joining clips','WebVTT 合并后字幕编号重复','/caption-preflight/webvtt-for-html-video.html#separate-numbered-webvtt-exports'],
 ['commerce','share CSV error line without sharing the file','只分享 CSV 报错行号','/collections/commerce/spreadsheet-export-readback.html#csv-position-only-handoff'],
 ['commerce','KiCad variant POS still includes DNP','KiCad 变体 POS 漏了应装元件','/collections/commerce/pcb-bom-and-placement-handoff.html#kicad-variant-pos-readback'],
 ['print','hire someone for a buyer-facing print size guide for wall art','找人写挂画买家印刷尺寸说明','/print-size-check/collection-guide-sample.html#scope'],
 ['print','quote for a listing print size guide for artworks','画作商品页印刷尺寸说明报价','/print-size-check/collection-guide-sample.html#scope'],
 ['print','free buyer print size note for wall art','免费挂画买家印刷尺寸说明模板','/print-size-check/collection-guide-sample.html#choose-guide-format'],
 ['print','print dimensions CSV with semicolons','印刷尺寸表用小数逗号','/print-size-check/collection-guide-sample.html#worksheet-brief'],
 ['commerce','CSV row count matches but quoted newlines changed','CSV 行数相同但引号内换行被改','/collections/commerce/spreadsheet-export-readback.html#csv-parser-acceptance-receipt'],
 ['commerce','CSV CRLF inside quoted fields becomes LF','CSV 引号内 CRLF 被转成 LF','/collections/commerce/spreadsheet-export-readback.html#csv-parser-acceptance-receipt'],
 ['commerce','bank CSV import missing a transaction','银行 CSV 导入少了一笔','/collections/commerce/bank-csv-import-checklist.html#multiline-date-reject'],
 ['commerce','bank CSV invalid date silently dropped','银行 CSV 无效日期被静默跳过','/collections/commerce/bank-csv-import-checklist.html#multiline-date-reject'],
 ['media','WebVTT returns 200 but captions are not showing','WebVTT 返回 200 但字幕不显示','/caption-preflight/webvtt-for-html-video.html#served-vtt-check'],
 ['media','type=srt returns WebVTT','网址标 SRT 却返回 WebVTT','/caption-preflight/webvtt-for-html-video.html#served-format-not-url'],
 ['media','SRT URL returns 200 WebVTT','SRT 链接响应 200 WebVTT','/caption-preflight/webvtt-for-html-video.html#served-format-not-url'],
 ['media','CDN WebVTT returns 200 but captions are not showing','CDN WebVTT 返回 200 但字幕不显示','/caption-preflight/webvtt-for-html-video.html#cdn-captions'],
 ['media','WebVTT single-digit hour validation','WebVTT 小时只有一位但浏览器能播放','/caption-preflight/webvtt-for-html-video.html#one-digit-webvtt-hour'],
 ['commerce','OpenChronology test fixtures for a second header','OpenChronology 验收样例怎么跑','/collections/commerce/spreadsheet-export-readback.html#chronstream-acceptance'],
 ['commerce','Shopify variant belongs to the wrong product','Shopify 变体归错商品怎么核对','/collections/commerce/variant-media-and-catalog-prices.html#supplier-variant-parent-review'],
 ['commerce','Supplier SKU has the wrong product handle','供应商 SKU 对应的商品 handle 错了','/collections/commerce/variant-media-and-catalog-prices.html#supplier-variant-parent-review'],
 ['media','portrait MP4 plus editable SRT for client delivery','竖屏 MP4 和独立 SRT 怎么交付','/caption-preflight/checklist-sample.html#shorts-portrait-sidecar'],
 ['commerce','why Windows CSV extra blank rows appear','Windows 导出 CSV 多出空行怎么查','/collections/commerce/spreadsheet-export-readback.html#csv-redirected-output'],
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:360,height:640}});
  const page=await context.newPage(), requests=[];
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await page.route('**/*',r=>{
   const req=r.request(), url=new URL(req.url()); requests.push(url.href);
   return req.method()==='GET'&&url.origin===origin&&!url.pathname.startsWith('/api/')?r.continue():r.abort();
  });
  const selected=process.env.KIT_GUIDE_TEST_CASE==='php-stream'
   ?fixtures.filter(([, , ,target])=>/#php-csv-(?:quoted-newline|trailing-backslash)$/.test(target))
   :process.env.KIT_GUIDE_TEST_CASE==='webvtt-served-format'
   ?fixtures.filter(([, , ,target])=>/#(?:served-format-not-url|served-vtt-check|cdn-captions|one-digit-webvtt-hour)$/.test(target))
   :process.env.KIT_GUIDE_TEST_CASE==='base-r-header-repair'
    ? fixtures.filter(([, , ,target])=>target.endsWith('r-read-csv-duplicate-column-names.html#reproduce'))
   :process.env.KIT_GUIDE_TEST_CASE==='tabularis-csv-suffix'
    ? fixtures.filter(([, , ,target])=>target.endsWith('#tabularis-csv-suffix')) : fixtures;
  for(const [category,en,zh,target] of selected)for(const [prefix,query] of [['',en],['/zh',zh]]) {
   for(const path of [prefix+'/',prefix+'/collections/'+category+'/']){
    await context.setOffline(false);
    assert.equal((await page.goto(origin+path)).status(),200);
    const search=page.getByRole('searchbox'), results=page.locator('#related-worked-guides');
    assert.equal(await results.isHidden(),true);
    const before=requests.length;
    await context.setOffline(true);
    await search.fill(query);
    const link=results.getByRole('link');
    assert.equal(await link.isVisible(),true);
    assert.equal(await link.getAttribute('href'),target);
    assert.equal(page.url(),origin+path);
    assert.ok(requests.slice(before).every(url=>!decodeURIComponent(url).includes(query)));
    await search.fill('https://example.invalid/' + encodeURIComponent(query));
    assert.equal(await results.isHidden(),true);
    await search.fill(query);
    await context.setOffline(false);
    await link.click();
    await page.waitForURL(origin+target);
    assert.equal(await page.locator(new URL(origin+target).hash).count(),1);
   }
  }
  if(process.env.KIT_GUIDE_TEST_CASE==='base-r-header-repair'){
   for(const prefix of ['', '/zh']){
    await context.setOffline(false);
    await page.goto(origin+prefix+'/collections/commerce/');
    assert.equal(await page.locator('a.guide[href*="r-read-csv-duplicate-column-names.html"]').count(),1);
    await context.setOffline(true);
    const target=page.locator('#related-worked-guides a[href*="r-read-csv-duplicate-column-names.html"]');
    await page.getByRole('searchbox').fill('read.csv duplicate headers');
    assert.equal(await target.count(),1);
    for(const query of ['read_csv duplicate headers','read.csv semicolon delimiter','duplicate CSV headers','Tabularis CSV duplicate column name','pandas read_csv duplicate columns','check.names FALSE','Amount.2','CSV 导入重复表头','R 语言 CSV 分隔符']){
     await page.getByRole('searchbox').fill(query);
     assert.equal(await target.count(),0,query);
    }
   }
   console.log('Three R heading repair phrase pairs across both homepages and Commerce directories; read.csv/read_csv switch and eighteen exclusions.');
   return;
  }
  await page.goto(origin+'/');
  for(const prefix of ['', '/zh']){
   await page.goto(origin+prefix+'/');
   for(const query of ['SRT','WebVTT','convert SRT to WebVTT','SRT URL convert to WebVTT','SRT 字幕转 WebVTT','WebVTT CDN CORS','SRT URL returns SRT','type=srt']){
    await page.getByRole('searchbox').fill(query);
    assert.equal(await page.locator('#related-worked-guides a[href$="#served-format-not-url"]').count(),0,query);
   }
  }
  if(process.env.KIT_GUIDE_TEST_CASE==='webvtt-served-format'){
   console.log(selected.length+' WebVTT guide pairs verified on English and Chinese homepage/category pages.');
   return;
  }
  await page.goto(origin+'/');
  for(const query of ['CSV','duplicate CSV header','Tabularis XLSX duplicate column name','CSV import duplicate rows','SQLite SELECT duplicate columns','CSV 导入重复行','CSV 原表头重复']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a[href$="#tabularis-csv-suffix"]').count(),0,query);
  }
  if(process.env.KIT_GUIDE_TEST_CASE==='tabularis-csv-suffix'){
   console.log(selected.length+' Tabularis CSV guide pairs and unrelated-query controls passed.');
   return;
  }
  for(const query of ['free manual review of Shopify redirect CSV','quote to build a Shopify redirect map',
    'paid review of Shopify and Cloudflare redirect CSV','免费 Shopify 跳转表审核报价',
    'free reusable SRT delivery checklist','quote to translate and adapt our SRT checklist','找人定制 SRT 翻译清单']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a:is([href$="/sample-review.html#review-scope"],[href$="#checklist-pilot"])').count(),0,query);
  }
  for(const query of ['PDF to Excel','convert PDF to Excel online','PDF missing font','Excel remove duplicate rows','PDF 转 Excel 在线转换','Excel 重复行']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a[href$="#pdf-filename-row-coverage"]').count(),0,query);
  }
  for(const query of ['Cloudflare','Cloudflare Pages query language redirect','Shopify redirect CSV','bulk redirect csv','Cloudflare 批量重定向']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a[href$="#cloudflare-bulk-redirect-csv"]').count(),0,query);
  }
  for(const query of ['parquet','duckdb parquet','parquet row group pruning','DuckDB CSV footer row count','empty CSV row groups','Parquet 行组过滤优化']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a[href$="#duckdb-parquet-footer-counts"]').count(),0,query);
  }
  for(const query of ['php csv','moodle question bank','commission import','mysql csv trailing backslash','moodle video captions','stripe payout csv missing deposit']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a:is([href$="#php-csv-trailing-backslash"],[href$="#question-bank-import-sample"],[href$="#commission-import-acceptance"])').count(),0,query);
  }
  for(const query of ['CSV preview','CSV quoted empty','CSV preview skips physically blank lines','PostgreSQL COPY CSV quoted empty string NULL marker','CSV 预览少了空白行','bank CSV import missing a transaction']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a[href$="#csv-quoted-empty-preview"]').count(),0,query);
  }
  for(const query of ['CSV needs a tab delimiter','TSV tab inside quoted field','CSV preview drops quoted empty fields','CSV 引号里有空行','IDML page size check','export INDD to IDML without opening InDesign']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a:is([href$="#csv-quoted-tab-delimiter"],[href$="#read-idml-page-bounds"])').count(),0,query);
  }
  for(const query of ['SRT','SRT missing blank line between cues','SRT whitespace separator','WebVTT blank line inside a cue','SRT timing shifted after editing','SRT 字幕缺少分隔空行','SRT 字幕条目之间有空行','CSV 引号内多了空行']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a[href$="#blank-line-inside-srt-cue"]').count(),0,query);
  }
  for(const query of ['GeoJSON bounding box','Turf bbox','Turf point in polygon returns false','STAC wrapped bbox returns false for inside points','Turf 边界框 怎么算']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a[href$="#turf-wrapped-bbox-shortcut"]').count(),0,query);
  }
  assert.equal((await page.goto(origin+'/tools/geojson-antimeridian-bbox-readback/')).status(),200);
  await page.getByRole('link',{name:'Compare Turf results with and without a wrapped bbox'}).press('Enter');
  await page.waitForURL(origin+'/collections/print/map-delivery-coordinate-readback.html#turf-wrapped-bbox-shortcut');
  await page.goto(origin+'/');
  for(const query of ['staging QA','questionnaire test report','hire a QA tester','free staging onboarding smoke test','onboarding stuck on Saving after Continue','invoice saving stuck how to retest','测试环境问卷免费验收']){
   await page.getByRole('searchbox').fill(query);
   assert.equal(await page.locator('#related-worked-guides a:is([href$="#one-path-qa-pilot"],[href$="#onboarding-observation-card"])').count(),0,query);
  }
  console.log(fixtures.length+' worked guides: bilingual homepage/category matches, offline input, exact navigation and rejection of pasted external URLs.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
