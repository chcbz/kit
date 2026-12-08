'use strict';
// Use a fresh profile; do not contribute analytics or test submissions.
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';

(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3],timeout:8000});
  try {
    const page=await browser.newPage({viewport:{width:360,height:780}});
    page.setDefaultTimeout(5000);
    const outbound=[];
    await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin&&!url.pathname.startsWith('/api/'))return route.continue();
      outbound.push(url.pathname);return route.abort();
    });
    const input=page.getByRole('searchbox');
    await page.goto(origin+'/');
    const incremental=await page.evaluate(()=>{
      const grid=document.querySelector('.grid'),q=document.querySelector('input[type=search]');
      const initial=[...grid.children].map(card=>card.dataset.tool);
      const watcher=new MutationObserver(()=>{});
      watcher.observe(grid,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
      const counts=[];
      for(const value of ['excel','excel date','excel date serial','excel date serial','']){
        q.value=value;q.dispatchEvent(new Event('input'));
        const records=watcher.takeRecords();
        counts.push(records.length);
      }
      watcher.disconnect();
      return {initial,counts,restored:[...grid.children].map(card=>card.dataset.tool)};
    });
    assert.equal(incremental.counts[3],0,'a repeated query does not mutate cards');
    assert.ok(incremental.counts[2]<15,'narrowing a specific query does not move unrelated hidden cards');
    assert.deepEqual(incremental.restored,incremental.initial,'clearing restores full navigation order');
    await page.goto(origin+'/zh/');
    const composition=await page.evaluate(()=>{
      const q=document.querySelector('input[type=search]');
      const view=()=>[...document.querySelectorAll('.grid [data-tool]:not([hidden])')].map(x=>x.dataset.tool);
      const before=view();
      q.dispatchEvent(new CompositionEvent('compositionstart'));
      q.value='yin hang';
      q.dispatchEvent(new InputEvent('input',{isComposing:true}));
      const during=view();
      q.value='银行流水导入支出变收入';
      q.dispatchEvent(new CompositionEvent('compositionend',{data:q.value}));
      return {before,during,committed:view()};
    });
    assert.deepEqual(composition.during,composition.before,'IME pre-edit does not replace search results');
    assert.equal(composition.committed[0],'tools/bank-csv-amount-direction-preflight');
    const toolPath='/tools/epub-nav-landmarks-readback/';
    const pasted=origin+toolPath+'?via=kit-field-notes&diagnostic=not-for-network#example';
    const urlRequests=[];
    const capture=request=>urlRequests.push(request.url());
    page.on('request',capture);
    const local=page.locator('[data-tool]:visible h3 a');
    for(const path of ['/','/zh/']){
      await page.goto(origin+path);
      await input.fill(pasted);
      assert.deepEqual(await local.evaluateAll(links=>links.map(link=>link.getAttribute('href'))),[toolPath]);
      assert.equal(page.url(),origin+path,'lookup does not change history');
      await input.fill(toolPath+'index.html');
      assert.equal(await local.getAttribute('href'),toolPath);
      for(const invalid of ['https://other.example'+toolPath,'https://kit.chcbz.net.evil.example'+toolPath,'//other.example'+toolPath,origin+'/collections/print/epub-container-and-isbn-handoff.html']){
        await input.fill(invalid);
        assert.equal(await local.count(),0,'does not match a foreign address or a guide');
      }
    }
    await page.goto(origin+'/#commerce-tools');
    await input.fill(pasted);
    assert.equal(await local.count(),0);
    await page.locator('#search-everywhere').click();
    assert.equal(await local.getAttribute('href'),toolPath);
    for(const path of ['/collections/commerce/','/zh/collections/commerce/']){
      await page.goto(origin+path);
      await input.fill(pasted);
      const remote=page.locator('#other-directory-results a');
      await remote.first().waitFor({state:'visible'});
      assert.deepEqual(await remote.evaluateAll(links=>links.map(link=>link.getAttribute('href'))),[toolPath]);
      assert.equal(page.url(),origin+path);
    }
    page.off('request',capture);
    assert.ok(urlRequests.every(url=>!url.includes('not-for-network')&&!url.includes('other.example')));
    for(const [path,value,label,extension,expected] of [
      ['/','Private week-2-course.imscc','Show .imscc tools','.imscc','/tools/canvas-imscc-question-bank-inventory/'],
      ['/zh/','客户交付字幕第2版.srt','查看 .srt 工具','.srt','/caption-preflight/utf8/'],
      ['/#commerce-tools','proof of delivery.pdf','Show .pdf tools','.pdf','/tools/pdf-production-box-audit/']
    ]){
      await page.goto(origin+path);
      await page.context().setOffline(true);
      const requests=[];
      const attach=request=>requests.push(request.url());
      page.on('request',attach);
      await input.fill(value);
      assert.equal(await local.count(),0);
      const fallback=page.getByRole('button',{name:label,exact:true});
      await fallback.focus();await fallback.press('Enter');
      assert.equal(await input.inputValue(),extension);
      assert.ok(await local.evaluateAll((links,href)=>links.some(link=>link.getAttribute('href')===href),expected));
      assert.ok(await input.evaluate(node=>document.activeElement===node));
      assert.equal(new URL(page.url()).search,'');
      // Chromium can finish discovering the page's static favicon after the form is ready.
      assert.deepEqual(requests.filter(url=>url!=='https://kit.chcbz.net/favicon.svg'),[]);
      page.off('request',attach);
      await page.context().setOffline(false);
    }
    await page.goto(origin+'/');
    for(const original of ['manifest.xml','https://other.example/course.imscc','C:\\folder\\course.imscc','course.customunsupported']){
      await input.fill(original);
      assert.equal(await page.locator('#search-file-type').isHidden(),true,original);
    }
    await page.goto(origin+'/collections/print/');
    const indexUrl=new URL(await page.locator('#tools').getAttribute('data-directory-index'),origin).href;
    const remoteRequests=[];
    const captureLookup=request=>{if(request.resourceType()==='fetch'||request.resourceType()==='xhr')remoteRequests.push(request.url());};
    page.on('request',captureLookup);
    await input.fill('private-course.imscc');
    await page.getByRole('button',{name:'Show .imscc tools'}).click();
    await page.locator('#other-directory-results a[href="/tools/canvas-imscc-question-bank-inventory/"]').waitFor();
    page.off('request',captureLookup);
    assert.deepEqual(remoteRequests,[indexUrl]);
    assert.equal(new URL(page.url()).search,'');
    let currentPath;
    for(const [path,query,slug] of [
      ['/','Exportify compare Spotify playlist CSV track duplicates','exportify-playlist-track-count-compare'],
      ['/zh/','Spotify 歌单总数相同但歌曲缺失','exportify-playlist-track-count-compare'],
      ['/','XLIFF 1.2 export drops approved target state','xliff12-review-state-roundtrip'],
      ['/zh/','XLIFF 1.2 导出丢失审核状态','xliff12-review-state-roundtrip'],
      ['/','Babel read_po silently merges repeated msgctxt','gettext-context-message-key-collision'],
      ['/','Babel read_po silently merges duplicate msgctxt','gettext-context-message-key-collision'],
      ['/','check duplicate PO translation message key','gettext-context-message-key-collision'],
      ['/','XLIFF lost ph placeholders','xliff20-segment-inline-code-review'],
      ['/','MO out-of-bounds string descriptor','gettext-mo-table-bounds-review'],
      ['/collections/commerce/','same msgid different msgctxt duplicate PO','gettext-context-message-key-collision'],
      ['/zh/','PO 相同文案不同上下文是否重复','gettext-context-message-key-collision'],
      ['/zh/collections/commerce/','翻译重复消息键导出行号不带原文','gettext-context-message-key-collision'],
      ['/zh/','XLIFF 2.0 译文缺占位符','xliff20-segment-inline-code-review'],
      ['/','MO descriptor table extends past end of file','gettext-mo-table-bounds-review'],
      ['/zh/','MO 字符串描述符越界','gettext-mo-table-bounds-review'],
      ['/','PO missing plural msgstr index','gettext-plural-index-coverage'],
      ['/zh/','Gettext 翻译复数槽位缺失','gettext-plural-index-coverage'],
      ['/','WebVTT export lost cue placement','webvtt-export-cue-preservation-review'],
      ['/zh/','字幕时间和正文相同但对齐变化','webvtt-export-cue-preservation-review'],
      ['/','WebVTT export trims leading and trailing spaces','webvtt-export-cue-preservation-review'],
      ['/zh/','WebVTT 导出丢失字幕首尾空格','webvtt-export-cue-preservation-review'],
      ['/collections/print/','Word second table header row does not repeat','docx-table-repeating-header-readback'],
      ['/zh/','DOCX 表格第二行表头跨页不重复','docx-table-repeating-header-readback'],
      ['/','camt053 LastPgInd','camt053-pagination-sequence-review'],
      ['/','StmtPgntn PgNb','camt053-pagination-sequence-review'],
      ['/collections/commerce/','camt.053 missing page before import','camt053-pagination-sequence-review'],
      ['/zh/','银行对账单缺页','camt053-pagination-sequence-review'],
      ['/zh/collections/commerce/','银行导出末页标记','camt053-pagination-sequence-review'],
      ['/','OPF itemref reading order','epub-body-reading-order-handoff'],
      ['/collections/print/','EPUB extracted chapters in manifest order','epub-body-reading-order-handoff'],
      ['/zh/','电子书按文件名排序后章节错位','epub-body-reading-order-handoff'],
      ['/','inventory importBatchId source row','stock-import-movement-readback'],
      ['/collections/commerce/','stock ledger import wrong warehouse','stock-import-movement-readback'],
      ['/zh/','库存导入同批次仓库错了','stock-import-movement-readback'],
      ['/','PPTX p:sldSz','pptx-slide-emu-size-readback'],
      ['/','PPTX same 16:9 different physical size','pptx-slide-emu-size-readback'],
      ['/zh/','PPTX 同为 16:9 幻灯片尺寸不同','pptx-slide-emu-size-readback'],
      ['/','UTF-16LE product capture','catalog-capture-product-link-review'],
      ['/zh/','Excel Unicode 文本商品采集','catalog-capture-product-link-review'],
      ['/','all units shipped but receipt evidence missing','order-receipt-evidence-due-date-review'],
      ['/zh/','发齐了但没有签收记录','order-receipt-evidence-due-date-review'],
      ['/collections/commerce/','purchase order partial receipt by promised date','order-receipt-evidence-due-date-review'],
      ['/','same product URL has two different prices before catalog handoff','catalog-capture-product-link-review'],
      ['/zh/','同一个商品链接出现两个价格怎么核对','catalog-capture-product-link-review'],
      ['/zh/collections/commerce/','电商商品采集价与参考价不一致','catalog-capture-product-link-review'],
      ['/','SCORM launch file matches but uppercase variant also exists','scorm-zip-root-manifest-check'],
      ['/zh/','SCORM启动文件大小写冲突','scorm-zip-root-manifest-check'],
      ['/collections/commerce/','check SCORM launch filename case mismatch before LMS import','scorm-zip-root-manifest-check'],
      ['/','EPUB page-list has ol wrapped in a div','epub-nav-page-list-declaration-review'],
      ['/zh/','EPUB 页码表的有序列表套在 div 里','epub-nav-page-list-declaration-review'],
      ['/','same text color different font size passes WCAG AA','wcag-text-contrast-size-threshold'],
      ['/zh/','颜色一样但字号不同 WCAG AA 对比度','wcag-text-contrast-size-threshold'],
      ['/','manifest says 192x192 but PNG is 32x16','web-manifest-icon-png-sizes-check'],
      ['/zh/','清单声明192x192但图标实际32x16','web-manifest-icon-png-sizes-check'],
      ['/','SCORM ZIP has an extra folder around the manifest','scorm-zip-root-manifest-check'],
      ['/zh/','课程压缩包根目录没有 imsmanifest.xml 多套了一层文件夹','scorm-zip-root-manifest-check'],
      ['/','SCORM ZIP has duplicate root imsmanifest.xml entries','scorm-zip-root-manifest-check'],
      ['/zh/','SCORM 压缩包根目录有两个 imsmanifest.xml','scorm-zip-root-manifest-check'],
      ['/','eXe SCORM Formato de archivo incorrecto identifierref','scorm-item-resource-reference-check'],
      ['/','SCORM item identifierref has no matching resource ID','scorm-item-resource-reference-check'],
      ['/zh/','SCORM 课程导入 identifierref 找不到资源 ID','scorm-item-resource-reference-check'],
      ['/','SCORM course loads but scripts and stylesheets are missing','scorm-zip-relative-asset-readback'],
      ['/zh/','SCORM 页面打开了但脚本和样式文件 404','scorm-zip-relative-asset-readback'],
      ['/','invoice differs when rounding each time entry before adding','billing-time-entry-rounding-scope'],
      ['/zh/','账单逐条工时取整和汇总后取整金额不同','billing-time-entry-rounding-scope'],
      ['/','srt2vtt','srt-webvtt-export'],
      ['/','CSV imports all withdrawals as deposits','bank-csv-amount-direction-preflight'],
      ['/collections/commerce/','CSV separates Debit Credit Type','bank-csv-amount-direction-preflight'],
      ['/zh/','银行流水导入支出变收入','bank-csv-amount-direction-preflight'],
      ['/zh/collections/commerce/','借记全是正数','bank-csv-amount-direction-preflight'],
      ['/','Stripe amount 100 times too high JPY','stripe-charge-api-amount-readback'],
      ['/zh/','Stripe 日元金额多乘了100','stripe-charge-api-amount-readback'],
      ['/','Stripe partial refund webhook double counted','stripe-charge-refund-cumulative-readback'],
      ['/zh/','核对 Stripe 累计退款快照','stripe-charge-refund-cumulative-readback'],
      ['/','Stripe invoice lines missing after first page','stripe-invoice-line-page-handoff'],
      ['/zh/','Stripe 发票明细分页漏行','stripe-invoice-line-page-handoff'],
      ['/','Stripe invoice subscription field missing after Basil','stripe-invoice-subscription-field-readback'],
      ['/zh/','Stripe 升级后发票订阅字段消失','stripe-invoice-subscription-field-readback'],
      ['/','TTML frame offset drifts at 23.976','ttml-media-frame-multiplier-readback'],
      ['/zh/','核对 TTML 字幕帧率倍率','ttml-media-frame-multiplier-readback'],
      ['/','convert TTML tick offsets to cue duration','ttml-media-tick-cue-readback'],
      ['/zh/','核对 TTML 字幕 tick 时值','ttml-media-tick-cue-readback'],
      ['/','convert TFW to GDAL geotransform','gdal-world-file-corner-origin-check'],
      ['/zh/','核对栅格半像素原点偏移','gdal-world-file-corner-origin-check'],
      ['/','vector layer missing at tile zoom 6','tilejson-vector-layer-zoom-check'],
      ['/zh/','矢量图层在某个瓦片级别消失','tilejson-vector-layer-zoom-check'],
      ['/','map starts at zoom outside tileset','tilejson-start-view-coverage-check'],
      ['/zh/','地图一打开缩放级别就超出瓦片集','tilejson-start-view-coverage-check'],
      ['/','line crosses date line the long way','geojson-antimeridian-line-jump-check'],
      ['/zh/','航线跨日界线绕了地球一圈','geojson-antimeridian-line-jump-check'],
      ['/','compare GDAL georeference after srcwin crop and resize','gdal-srcwin-output-corner-check'],
      ['/zh/','核对栅格裁剪缩放后的四角坐标','gdal-srcwin-output-corner-check'],
      ['/','find raster pixel from map coordinates','gdal-map-point-containing-pixel'],
      ['/zh/','用地图坐标查找栅格像素','gdal-map-point-containing-pixel'],
      ['/','nodata value out of range for uint8 GeoTIFF','gdal-integer-nodata-value-fit'],
      ['/zh/','检查整型栅格 NoData 值范围','gdal-integer-nodata-value-fit'],
      ['/','check Shopify redirects for market subfolders before import','shopify-market-redirect-override-review'],
      ['/zh/','核对 Shopify 各市场子目录跳转','shopify-market-redirect-override-review'],
      ['/','paypal capture fee missing but order paid','paypal-capture-net-fee-readback'],
      ['/zh/','PayPal 订单已付但手续费缺失','paypal-capture-net-fee-readback'],
      ['/','podcast episode will not seek after host migration','podcast-enclosure-range-handoff'],
      ['/','find episodes using the same audio URL','podcast-rss-duplicate-enclosure-urls'],
      ['/zh/','检查哪两集播客引用同一个音频链接','podcast-rss-duplicate-enclosure-urls'],
      ['/zh/','播客换托管后音频不能拖动','podcast-enclosure-range-handoff'],
      ['/','podcast RSS duration wrong after replacing audio','podcast-episode-duration-readback'],
      ['/zh/','播客更换音频后 RSS 时长不对','podcast-episode-duration-readback'],
      ['/','podcast OPML import skipped feeds without xmlUrl','podcast-opml-feed-url-preflight'],
      ['/zh/','播客 OPML 导入跳过空地址','podcast-opml-feed-url-preflight'],
      ['/','PDF bleed wrong on even pages','pdf-bound-interior-bleed-preflight'],
      ['/zh/','书籍 PDF 偶数页装订边出血错误','pdf-bound-interior-bleed-preflight'],
      ['/','PDF X output intent ignored working profile','pdf-output-intent-condition-review'],
      ['/zh/','PDF X 输出意图仍是默认配置','pdf-output-intent-condition-review'],
      ['/','why my supplemental feed id does not match','merchant-supplemental-id-match-review'],
      ['/zh/','为什么补充 Feed 找不到主源 ID','merchant-supplemental-id-match-review'],
      ['/','what changed in my supplemental feed','merchant-supplemental-value-change-review'],
      ['/zh/','补充 Feed 改了什么属性','merchant-supplemental-value-change-review'],
      ['/','which variants are missing from my supplemental feed','merchant-supplemental-variant-coverage'],
      ['/zh/','补充 Feed 漏了哪些变体','merchant-supplemental-variant-coverage'],
      ['/','prepare csv columns for merchant supplemental feed check','merchant-supplemental-csv-column-mapper'],
      ['/zh/','补充 Feed CSV 怎么选列','merchant-supplemental-csv-column-mapper'],
      ['/','same merchant id but different feed label','merchant-supplemental-feed-scope-review'],
      ['/zh/','补充 Feed ID 相同但标签不同','merchant-supplemental-feed-scope-review'],
      ['/','how do I bulk check checkout prices','merchant-variant-price-batch-review'],
      ['/zh/','如何批量核对变体结账价格','merchant-variant-price-batch-review'],
      ['/','why my feed price differs at checkout','merchant-variant-price-parity-readback'],
      ['/zh/','为什么 Feed 价格和结账价不一样','merchant-variant-price-parity-readback'],
      ['/','why my sale price starts at the wrong time','merchant-sale-price-window-readback'],
      ['/zh/','为什么促销价提前生效','merchant-sale-price-window-readback'],
      ['/','why my backorder ship date shows one day early','merchant-availability-ship-day-readback'],
      ['/zh/','为什么预售发货日差一天','merchant-availability-ship-day-readback'],
      ['/','why do I have a GTIN but identifier_exists is false','merchant-identifier-exists-readback'],
      ['/zh/','为什么商品有条码但声明没有标识','merchant-identifier-exists-readback'],
      ['/','lrc2srt','lyric-lrc-subtitles'],
      ['/','pdf trimbox','pdf-production-box-audit'],
      ['/','r128 loudness','lufs-meter-verdict-compare'],
      ['/','delivery hash mismatch','delivery-hash-compare'],
      ['/','mkv forced subtitles','mkv-subtitle-disposition-review'],
      ['/','why does my Shopify redirect go to the homepage','shopify-redirect-launch-evidence-review'],
      ['/','why my redirect goes to the homepage after import','shopify-redirect-launch-evidence-review'],
      ['/','why do my subtitles get more out of sync near the end','caption-drift-two-anchor'],
      ['/','how do I find duplicate cue identifiers in this track','webvtt-cue-identifier-uniqueness-review'],
      ['/','why my WebVTT cues are out of order after merging','webvtt-cue-time-order-review'],
      ['/zh/','为什么合并后 WebVTT 字幕时间倒序','webvtt-cue-time-order-review'],
      ['/','WebVTT zero-duration cue','webvtt-cue-time-order-review'],
      ['/zh/','WebVTT 字幕起止时间相同','webvtt-cue-time-order-review'],
      ['/','webvtt cue cut at hls segment boundary','hls-webvtt-segment-cue-coverage'],
      ['/zh/','HLS 字幕在分片边界被截断','hls-webvtt-segment-cue-coverage'],
      ['/','convert hls webvtt timestamp map to presentation time','hls-webvtt-align-to-presentation-anchor'],
      ['/zh/','HLS 字幕分片对齐到播放时间轴','hls-webvtt-align-to-presentation-anchor'],
      ['/','why hls webvtt captions appear twice at the boundary','hls-webvtt-adjacent-segment-duplicate-review'],
      ['/zh/','HLS 相邻分片字幕重复显示','hls-webvtt-adjacent-segment-duplicate-review'],
      ['/','check bleed minimum on every PDF page','pdf-all-page-bleed-minimum-review'],
      ['/zh/','批量检查 PDF 哪些页出血不足','pdf-all-page-bleed-minimum-review'],
      ['/','compare PDF proof and final bleed margins','pdf-proof-final-trim-bleed-review'],
      ['/zh/','核对 PDF 校样和正式成品出血','pdf-proof-final-trim-bleed-review'],
      ['/','Shopify inventoryLevels pagination repeats locations','shopify-inventory-level-page-handoff'],
      ['/zh/','Shopify 库存分页同一仓点重复','shopify-inventory-level-page-handoff'],
      ['/','Shopify changeFromQuantity does not match inventory','shopify-inventory-change-from-quantity-review'],
      ['/zh/','Shopify 写入前核对库存旧值','shopify-inventory-change-from-quantity-review'],
      ['/','shopify on hand does not match inventory states','shopify-on-hand-inventory-state-tieout'],
      ['/zh/','Shopify 实物库存与六状态合计不符','shopify-on-hand-inventory-state-tieout'],
      ['/zh/','PDF页面框','pdf-production-box-audit'],
      ['/zh/','为什么跳转到了首页但是返回200','shopify-redirect-launch-evidence-review'],
      ['/zh/','怎么检查导出的字幕标识符重复','webvtt-cue-identifier-uniqueness-review'],
      ['/zh/','哈希不一致','delivery-hash-compare']
    ].sort(([a],[b])=>a.localeCompare(b))){
      if(path!==currentPath){
        const response=await page.goto(origin+path);
        assert.equal(response.status(),200,path+' HTTP status before search: '+query);
        currentPath=path;
      }
      await input.fill(query).catch(error=>{throw new Error(path+' search box unavailable: '+query,{cause:error});});
      const first=page.locator('.grid [data-tool]:not([hidden])').first();
      await first.waitFor().catch(error=>{throw new Error(path+' search returned no cards: '+query,{cause:error});});
      assert.equal(await first.getAttribute('data-tool'),'tools/'+slug,query);
      assert.equal(new URL(page.url()).search,'');
    }
    const broad=page.locator('#search-everywhere');
    const target=page.locator('[data-tool="tools/caption-drift-two-anchor"]');
    for(const [path,query,match] of [
      ['/#print-tools','progressively drift',/Search all categories/],
      ['/zh/#print-tools','字幕越到后面越慢',/搜索全部分类/]
    ]){
      await page.goto(origin+path);
      await input.fill(query);
      await broad.waitFor();
      assert.match(await broad.textContent(),match);
      assert.equal(await target.isHidden(),true);
      assert.equal(new URL(page.url()).hash,'#print-tools');
      await broad.click();
      assert.equal(await input.inputValue(),query);
      assert.equal(await input.evaluate(el=>el===document.activeElement),true);
      assert.equal(await target.isVisible(),true);
      assert.equal(await broad.isHidden(),true);
      assert.equal(new URL(page.url()).search,'');
      assert.equal(new URL(page.url()).hash,'#tools');
    }
    const scoped=page.locator('.grid [data-tool]:not([hidden])');
    const subtitleCsv=page.locator('[data-tool="tools/srt-paper-edit"]');
    for(const [path,buttonName] of [
      ['/#commerce-tools',/Search all categories/],
      ['/zh/#commerce-tools',/搜索全部分类/]
    ]){
      await page.goto(origin+path);
      assert.equal(await broad.isHidden(),true);
      await input.fill('csv');
      const localCount=await scoped.count();
      assert.ok(localCount>0);
      assert.equal(await subtitleCsv.isHidden(),true);
      assert.equal(await page.locator('#empty').isHidden(),true);
      assert.equal(await broad.isVisible(),true);
      assert.match(await broad.textContent(),buttonName);
      assert.equal(await broad.evaluate(el=>el.compareDocumentPosition(document.querySelector('.grid'))&Node.DOCUMENT_POSITION_FOLLOWING),4);
      await broad.focus();
      await page.keyboard.press('Enter');
      assert.equal(await input.inputValue(),'csv');
      assert.equal(await input.evaluate(el=>el===document.activeElement),true);
      assert.ok(await scoped.count()>=localCount);
      const all=page.locator('#directory-all');
      if(!(await subtitleCsv.isVisible())&&await all.isVisible())await all.click();
      if(!(await subtitleCsv.isVisible())&&await page.locator('#directory-more').isVisible())await page.locator('#directory-more').click();
      assert.equal(await subtitleCsv.isVisible(),true);
      assert.equal(await broad.isHidden(),true);
      assert.equal(new URL(page.url()).search,'');
      assert.equal(new URL(page.url()).hash,'#tools');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await page.goto(origin+'/#print-tools');
    await input.fill('definitelynotakittask9713');
    assert.equal(await broad.isHidden(),true);
    assert.equal(await page.locator('#reset').isVisible(),true);
    await page.goto(origin+'/collections/print/');
    const loads=[];
    page.on('request',request=>{
      const url=new URL(request.url());
      if(/^\/portal-assets\/directory-(?:search|outside-[a-z]+)\.json$/.test(url.pathname))loads.push(url);
    });
    await input.fill('booklet');
    assert.equal(loads.length,0);
    await page.evaluate(()=>{
      const q=document.querySelector('input[type=search]');
      for(const value of ['definitelynotakitprefix','booklet']){
        q.value=value;q.dispatchEvent(new Event('input'));
      }
    });
    // A transient miss must not start a fetch, even after the debounce window.
    await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,400)));
    assert.equal(loads.length,0);
    await input.fill('progressively drift');
    assert.equal(await broad.count(),0);
    const alternatives=page.locator('#other-directory-results');
    await alternatives.getByRole('link',{name:'Two-anchor caption drift repair',exact:false}).waitFor();
    assert.equal(loads.length,1);
    assert.equal(loads[0].pathname,'/portal-assets/directory-outside-print.json');
    assert.match(loads[0].search,/^\?v=[0-9a-f]{12}$/);
    assert.equal(new URL(page.url()).search,'');
    await page.context().setOffline(true);
    await input.fill('stock count variance');
    await alternatives.locator('a[href="/tools/stock-count-variance/"]').waitFor();
    assert.equal(loads.length,1);
    await input.fill('definitelynotakittask9713');
    assert.equal(await alternatives.isHidden(),true);
    assert.equal(await page.locator('#other-directory-state').textContent(),'No matches in other categories.');
    assert.equal(await page.locator('#browse-all-tools').isVisible(),true);
    await page.context().setOffline(false);
    await page.goto(origin+'/zh/collections/print/');
    await input.fill('为什么字幕越到后面越慢呀');
    const otherLink=alternatives.locator('a[href="/tools/caption-drift-two-anchor/"]');
    await otherLink.waitFor();
    assert.match(await alternatives.locator('p').textContent(),/其他分类/);
    assert.equal(new URL(page.url()).search,'');
    await otherLink.click();
    await page.waitForURL('**/tools/caption-drift-two-anchor/');
    await page.goto(origin+'/zh/');
    await page.context().setOffline(true);
    await input.fill('为什么字幕打开是乱码怎么办');
    assert.equal(await scoped.first().getAttribute('data-tool'),'caption-preflight/utf8');
    assert.equal(new URL(page.url()).search,'');
    await page.context().setOffline(false);
    const printIndex='**/portal-assets/directory-outside-print.json?*';
    let failOnce=true;
    await page.route(printIndex,route=>{
      if(failOnce){failOnce=false;return route.abort('failed');}
      return route.fallback();
    });
    await page.goto(origin+'/zh/collections/print/');
    await input.fill('为什么字幕越到后面越慢呀');
    const retry=page.getByRole('button',{name:'重试其他分类'});
    await retry.waitFor();
    assert.equal(await page.locator('#other-directory-state').textContent(),'无法检查其他分类。');
    assert.equal(await page.locator('#browse-all-tools').getAttribute('href'),'/zh/#tools');
    assert.equal(await page.locator('#browse-all-tools').isVisible(),true);
    await retry.focus();
    await page.keyboard.press('Enter');
    await otherLink.waitFor();
    assert.equal(await input.evaluate(el=>el===document.activeElement),true);
    assert.equal(await retry.isHidden(),true);
    for(const [path,name] of [
      ['/collections/print/','Check other categories'],
      ['/zh/collections/print/','查看其他分类'],
    ]){
      await page.goto(origin+path);
      const expand=page.getByRole('button',{name,exact:true});
      const current=page.locator('[data-tool]:visible');
      const localTools=()=>current.evaluateAll(nodes=>nodes.map(node=>node.dataset.tool));
      const before=loads.length;
      await input.fill('csv');
      const local=await localTools();
      assert.ok(local.length>0);
      await expand.waitFor();
      await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,400)));
      assert.equal(loads.length,before);
      assert.equal(await alternatives.isHidden(),true);
      await expand.focus();
      await page.keyboard.press('Enter');
      await alternatives.locator('a').first().waitFor();
      assert.deepEqual(await localTools(),local);
      assert.equal(loads.length,before+1);
      assert.equal(loads[before].pathname,'/portal-assets/directory-outside-print.json');
      assert.match(loads[before].search,/^\?v=[0-9a-f]{12}$/);
      assert.equal(await input.evaluate(el=>el===document.activeElement),true);
      assert.equal(new URL(page.url()).search,'');
      await input.fill('ＣＳＶ');
      assert.equal(await alternatives.isVisible(),true);
      await input.fill('booklet');
      assert.equal(await expand.isVisible(),true);
      assert.equal(await alternatives.isHidden(),true);
      await input.fill('csv');
      assert.equal(await alternatives.isHidden(),true);
      await page.context().setOffline(true);
      await expand.click();
      await alternatives.locator('a').first().waitFor();
      assert.equal(loads.length,before+1);
      await page.context().setOffline(false);
    }
    // The fixed cross-category index should rank the technical field the same as the home page.
    await page.goto(origin+'/collections/print/');
    await input.fill('StmtPgntn PgNb');
    const remoteCamt=alternatives.locator('a').first();
    await remoteCamt.waitFor();
    assert.equal(await remoteCamt.getAttribute('href'),'/tools/camt053-pagination-sequence-review/');
    assert.equal(new URL(page.url()).search,'');
    await page.goto(origin+'/collections/media/');
    await input.fill('check SCORM launch filename case mismatch before LMS import');
    const remoteScorm=alternatives.locator('a').first();
    await remoteScorm.waitFor();
    assert.equal(await remoteScorm.getAttribute('href'),'/tools/scorm-zip-root-manifest-check/');
    assert.equal(new URL(page.url()).search,'');
    await input.fill('SCORM ZIP has an extra folder around the manifest');
    assert.equal(await alternatives.locator('a').first().getAttribute('href'),'/tools/scorm-zip-root-manifest-check/');
    await page.goto(origin+'/zh/collections/commerce/');
    await input.fill('EPUB 页码表的有序列表套在 div 里');
    await alternatives.locator('a').first().waitFor();
    assert.equal(await alternatives.locator('a').first().getAttribute('href'),'/tools/epub-nav-page-list-declaration-review/');
    await page.goto(origin+'/');
    await input.fill('SCORM ZIP has an extra folder around the manifest');
    await page.locator('[data-tool="tools/scorm-zip-root-manifest-check"] .try-example').click();
    await page.waitForURL(origin+'/tools/scorm-zip-root-manifest-check/#example');
    assert.ok(await page.locator('#tool-result').isHidden(),'opening an example loads the draft without running it');
    await page.locator('#tool-quick-example').click();
    await page.locator('#tool-output').waitFor();
    assert.match(await page.locator('#tool-output').inputValue(),/a surrounding folder may have been zipped/i);
    assert.deepEqual(outbound,[]);
    console.log('Live 360px EN/ZH cross-category search and fixed-index fallback pass; no off-site or API requests.');
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
