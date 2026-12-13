'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]),origin='https://kit.chcbz.net';
const cases=[
 ["print", "tools/proof-contact-sheet-index", ["contact sheet position to filename", "find photo by proof sheet page row column", "client sent contact sheet numbers"], ["联系表位置反查文件名", "按校样页码行列找照片", "客户发来选片位置"]],
 ["media", "tools/contact-sheet-layout", ["contact sheet canvas size", "thumbnail grid dimensions with margins"], ["联系表画布尺寸", "缩略图网格像素尺寸"]],
 ["print", "tools/client-selects-reconcile", ["compare client picks with delivered photos", "missing edits from selection list"], ["选片清单对比已交付照片", "客户选片漏修检查"]],
 ["print", "tools/delivery-serial-audit", ["missing photo numbers in export", "duplicate numbered delivery files"], ["照片导出编号断档", "交付文件序号重复"]],
 ['commerce','tools/excel-date-system-serial-readback',['convert Excel date serial from 1900 to 1904','Excel keep same date different serial'],['Excel 1900 转 1904 序号','Excel 保持日期不变 转换序列号']],
 ['commerce','tools/csv-saved-mapping-header-review',['CSV two columns mapped to the same target','saved CSV mapping ambiguous source column'],['CSV 多列映射到同一目标','CSV 保存的映射 表头重复']],
 ['print','tools/geojson-antimeridian-bbox-readback',['GeoJSON bbox scientific notation','GeoJSON bounding box exponent notation','split GeoJSON bbox at the antimeridian','split dateline bounding box for API search'],['GeoJSON 边界框 科学计数法','GeoJSON bbox 指数表示','GeoJSON 跨日界线 拆分边界框','bbox 跨日期变更线 拆成两个范围']],
 ['commerce','tools/csv-identifier-roundtrip-review',['Excel scientific notation CSV','CSV scientific notation IDs','Excel changed my long ID','Excel 15 digit limit'],['Excel 长编号变成科学计数法','Excel 超过15位变成0','CSV 科学计数法']],
 ['commerce','tools/json-binary64-integer-precision-review',['JSON.parse changes large numbers','JSON.parse rounds long IDs','JSON integer precision loss','JSON.parse 9007199254740993'],['JSON.parse 大整数精度丢失','JSON 长整型丢失精度','JSON 长数字被舍入']],
 ['print','tools/pdf-production-box-audit',['PDF bleed 3mm','Is 8.5 pt enough for 3 mm of PDF bleed','pdfinfo BleedBox in millimetres'],['PDF 出血 3毫米','PDF 8.5pt 出血够不够','pdfinfo 出血框 毫米']],
 ['print','tools/idml-document-page-size-review',['InDesign mixed page sizes','IDML page size inventory','list page sizes IDML'],['IDML 页面尺寸列表','InDesign 不同页面尺寸','IDML混合尺寸'],'/collections/print/epub-container-and-isbn-handoff.html#mixed-idml-page-sizes'],
 ['media','caption-preflight',['SRT CPS calculator','subtitles too fast to read','caption characters per second','SRT reading speed'],['字幕每秒字符数','字幕读不完','SRT 字幕阅读速度'],'/caption-preflight/checklist-sample.html#cps-character-budget'],
 ['media','caption-preflight',['9:16 SRT safe zone preview','vertical video captions covered by controls','Reels subtitles hidden behind buttons'],['竖屏字幕安全区','短视频字幕被挡住','9:16 字幕预览'],'/caption-preflight/checklist-sample.html#burned-in-shorts'],
 ['media','caption-preflight',['SRT blinking between captions','SRT touching cues vs short gaps'],['SRT 字幕闪烁 短间隙','字幕时间轴 0 毫秒间隙']],
 ['print','tools/gltf-required-extension-receiver-check',[
   'THREE.GLTFLoader: No DRACOLoader instance provided.',
   'THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files',
   'THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures',
   'GLB extensionsRequired vs extensionsUsed','glTF unsupported required extension','KHR_draco_mesh_compression required but not supported',
   'KHR_meshopt_compression vs EXT_meshopt_compression'
 ],['GLB 缺少 DRACOLoader','GLTFLoader 没有设置 MeshoptDecoder','GLB KTX2Loader 报错','GLB 不支持必需扩展','glTF 必需扩展和可选扩展']],
 ['commerce','tools/csv-record-physical-line-locator',['PSV line number','pipe-delimited file line 4','pipe separated quoted newline'],['PSV 记录号','竖线分隔文件行号','竖杠分隔 引号内换行'],'/tools/csv-record-physical-line-locator/#psv-line-numbers'],
 ['commerce','tools/csv-import-header-collision-review',['.psv','pipe delimited file one column','pipe-separated duplicate headers'],['PSV 重复列名','竖线分隔的表头只有一列'],'/collections/commerce/csv-duplicate-header-case.html#pipe-delimited-header'],
 ['commerce','tools/csv-import-header-collision-review',[
   'readr duplicate column names','readr name_repair unique','Power Query duplicate column names','Power Query renamed headers'
 ],['readr 列名重复','Power Query 重复列名','Power Query 表头自动改名']],
 ['print','tools/geojson-antimeridian-bbox-readback',['STAC Item Search across the antimeridian','STAC wrapped bbox'],['STAC 跨日界线检索','STAC 边界框 跨日期变更线']],
 ['commerce','tools/bigquery-ndjson-physical-record-review',
  ['JSONL truncated last line','NDJSON missing records','JSON Lines incomplete export','JSONL record count mismatch','BigQuery NDJSON invalid last line','partial JSONL billing export'],
  ['JSONL 最后一行被截断','NDJSON 导出不完整','JSON Lines 记录数不符','JSONL 缺失记录']],
 ['media','caption-preflight',['SRT broken emoji','subtitle line break splits emoji','SRT split grapheme','SRT combining mark on next line','Japanese subtitles split emoji'],['SRT 表情符号被拆开','字幕 emoji 换行','字幕组合字符断行','SRT 字素拆分']],
 ['commerce','tools/csv-logical-record-width-review',['Python csv.writer bare CR','CSV export unquoted newline','CSV lineterminator carriage return','CSV export extra rows from newlines'],['CSV 导出回车符','CSV 写入换行符未加引号','CSV 导出换行多出一行']],
 ['print','print-size-check',['A4 2480 or 2481','A4 at 300 dpi','how many pixels for A3','US Letter 300ppi'],['A4需要多少像素','A4 2480还是2481','A3 横版 300dpi']],
 ['commerce','redirect-desk',['Shopify redirect CSV in CI','redirect CSV counts only','Shopify redirects without logging URLs','redirect CSV CLI exit codes'],['持续集成检查跳转表','重定向表仅输出统计','Shopify 跳转 命令行'],'/redirect-desk/check.html#local-redirect-summary'],
 ['commerce','redirect-desk',['check Shopify redirect loops from Excel','Shopify redirects Google Sheets chain','Shopify redirect semicolon CSV','Shopify TSV redirect cycle'],['从表格粘贴 Shopify 跳转查循环','Shopify 分号 CSV 重定向','Excel Shopify 跳转链'],'/redirect-desk/check.html#paste-csv'],
 ['commerce','redirect-desk/signoff',['paste Shopify redirects from Excel','Shopify redirects Google Sheets','same redirect source two destinations','Shopify redirect conflicting targets'],['Excel 粘贴 Shopify 重定向','同一个旧网址 两个跳转目标','Shopify 重定向目标冲突']],
 ['commerce','tools/csv-multiline-field-roundtrip-review',['CSV parser fixtures','CSV import test files','CSV BOM test cases','CSV test data quoted newlines'],['CSV 解析器测试用例','CSV 导入测试文件','CSV 换行测试数据'],'/collections/commerce/spreadsheet-export-readback.html#csv-parser-fixtures'],
 ['commerce','tools/csv-multiline-field-roundtrip-review',['compare CSV to pipe delimited export','CSV multiline notes lost on export','TSV export lost line breaks'],['CSV 导出多行备注换行丢失','CSV 转竖线分隔文件核对'],'/tools/csv-multiline-field-roundtrip-review/#mixed-separators'],
 ['commerce','tools/zip-delivery-case-collision-review',['ZIP Windows reserved names','ZIP NUL.txt','ZIP COM1 folder','Windows ZIP invalid filename characters'],['ZIP Windows 保留文件名','压缩包 解压 文件名非法','ZIP 保留设备名'],'/tools/zip-delivery-case-collision-review/#windows-zip-names'],
 ['commerce','tools/duckdb-csv-bom-quoted-prefix-review',['DuckDB read_csv zero rows','DuckDB CSV BOM','DuckDB CSV ignore_errors empty result','DuckDB read_csv returns 0 rows'],['DuckDB 导入 CSV 零行','DuckDB CSV 返回0行','DuckDB CSV 丢行','DuckDB CSV BOM 引号'],'/collections/commerce/spreadsheet-export-readback.html#duckdb-csv-bom'],
 ['media','tools/ffprobe-chapter-boundary-audit',['M4B chapters','M4B chapter past end of audio','ffprobe -show_chapters','audiobook chapter overlap','Audiobookshelf chapter duration','FFmetadata chapter end'],['M4B 章节','有声书章节重叠','ffprobe 章节超出音频时长','有声书最后一章超时'],'/tools/ffprobe-chapter-boundary-audit/#m4b-readback-example'],
 ['media','caption-preflight',['SRT zero duration','SRT end time before start time','negative duration subtitles','SRT start and end are the same','reversed SRT timestamps'],['字幕零时长','SRT 结束时间早于开始时间','字幕起止时间相同','字幕时长为0'],'/caption-preflight/?example=duration-errors#results'],
 ['media','caption-preflight',['ffprobe SRT duration','SRT cue exceeds video duration','subtitles extend past end of video'],['字幕超过视频时长','ffprobe 字幕时长','字幕超出成片结尾'],'/caption-preflight/checklist-sample.html#ffprobe-srt-duration'],
 ['media','caption-preflight',['SRT 7000 vs 7001 ms','SRT cue too long in seconds'],['字幕 7000 和 7001 毫秒','字幕单条秒数超限'],'/caption-preflight/?example=long-cue#results'],
 ['media','caption-preflight',['SRT max cue duration','subtitle stays on screen too long','subtitles longer than 7 seconds','SRT maximum duration 7000 ms'],['字幕显示时间过长','SRT 最长时长','字幕超过7秒'],'/caption-preflight/#maximum-duration'],
 ['print','tools/geojson-antimeridian-line-jump-check',['GeoJSON split line at antimeridian','GeoJSON LineString crosses date line'],['GeoJSON 线路跨日期变更线']],
 ['media','tools/webvtt-cue-identifier-uniqueness-review',['getCueById','TextTrackCueList.getCueById returns null','WebVTT get cue by id first match'],['getCueById 只返回第一条','WebVTT 字幕 getCueById 返回空'],'/caption-preflight/webvtt-for-html-video.html#get-cue-by-id'],
 ['media','tools/webvtt-cue-identifier-uniqueness-review',["duplicate WebVTT cue IDs", "VTT repeated identifiers", "WebVTT duplicate ID line numbers", "WebVTT joined captions duplicate IDs"],["WebVTT 重复 ID 行号", "合并 VTT 后编号重复", "VTT 字幕重复标识符"]],
 ['media','tools/clip-subtitle-extract',["trim SRT to clip", "cut subtitles for a clip", "rebase SRT to zero", "SRT for Twitch clip", "clip subtitles from VOD"],["SRT 从零开始", "截取 SRT 字幕", "直播切片字幕归零"]],
 ['media','tools/clip-subtitle-extract',['Clip Subtitle Extractor'],['Clip Subtitle Extractor']],
 ['commerce','tools/catalog-product-page-capture-check',['Catalog product pagination capture check'],['Catalog product pagination capture check']],
 ['print','tools/geojson-antimeridian-bbox-readback',['GeoJSON antimeridian bbox point readback'],['GeoJSON antimeridian bbox point readback']],
 ['commerce','tools/wcag-placeholder-alpha-contrast-readback',[
  'CSS ::placeholder too light','input placeholder opacity contrast checker','placeholder text fails WCAG AA','Firefox placeholder is faded','RGBA placeholder contrast ratio'
 ],['输入框占位符颜色太浅','placeholder 透明度对比度','占位文本 WCAG 不达标','输入框提示文字太淡']],
 ['commerce','tools/wcag-text-contrast-size-threshold',[
  'WCAG contrast large text 18pt','is 14pt bold large text WCAG','WCAG 3:1 or 4.5:1 text size'
 ],['WCAG 大号文字对比度','14pt 粗体 WCAG 对比度']],

];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({viewport:{width:320,height:680},serviceWorkers:'block'});p.setDefaultTimeout(6000);
 await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
 const sent=[],miss=[];
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());sent.push(u.pathname);
  if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
  if(process.env.KIT_FILTER&&u.pathname==='/portal-assets/filter.js')return r.fulfill({path:process.env.KIT_FILTER});
  if(process.env.KIT_TEST_PORTAL_OUT&&r.request().resourceType()==='document'&&u.pathname.endsWith('/')){
   const dir=require('node:path').resolve(process.env.KIT_TEST_PORTAL_OUT);
   const file=require('node:path').resolve(dir,'.'+u.pathname,'index.html');
   if(!file.startsWith(dir+'/'))return r.abort();
   return r.fulfill({path:file});
  }
  return r.continue()
 });
 let n=0;
 for(const prefix of ['/','/zh/'])for(const section of ['','commerce','print','media']){
  const route=prefix+(section?'collections/'+section+'/':'');
  await p.context().setOffline(false);await p.goto(origin+route);await p.context().setOffline(true);
  const before=sent.length;
  const input=p.getByRole('searchbox');
  for(const [category,slug,en,zh,guide] of cases){
   if(section&&section!==category)continue;
   for(const query of (prefix==='/'?en:zh)){
    await input.fill(query);
    const first=await p.locator('.grid [data-tool]:visible').evaluateAll(a=>a[0]?.dataset.tool||'none');
    if(slug==='tools/bigquery-ndjson-physical-record-review')assert.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),'/'+slug+'/#billing-log-completeness');
    if(/emoji|grapheme|combining mark|表情符号|组合字符|字素/.test(query))assert.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),'/caption-preflight/worked-example.html#japanese-line-break');
    if(slug==='tools/csv-logical-record-width-review'&&/writer|export|lineterminator|导出|写入/.test(query))
     assert.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),'/collections/commerce/spreadsheet-export-readback.html#csv-writer-bare-cr');
    if(guide)assert.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),guide,query);
    if(slug==='redirect-desk/signoff')assert.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),'/redirect-desk/signoff/#run-title');
    if(slug==='print-size-check')assert.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),'/print-size-check/#pixel-target');
    if(query.startsWith('STAC '))assert.equal(await p.locator('#related-worked-guides a').first().getAttribute('href'),'/'+slug+'/#split-bbox');
    n++;if(first!==slug)miss.push([route,query,first]);
   }
  }
  if(!section){
   await input.fill('BigQuery NDJSON physical record review');
   assert.equal(await p.locator('.grid [data-tool]:visible').first().getAttribute('data-tool'),'tools/bigquery-ndjson-physical-record-review');
   for(const [query,wrong] of [
    ['STAC Item Search datetime','tools/geojson-antimeridian-bbox-readback'],
    ['Excel hardware serial number','tools/excel-date-system-serial-readback'],
    ['CSV duplicate header','tools/csv-saved-mapping-header-review'],
    ['GeoJSON split line at antimeridian','tools/geojson-antimeridian-bbox-readback'],
    ['SVG bounding box scientific notation','tools/geojson-antimeridian-bbox-readback'],
    ['JSON decimal precision loss','tools/json-binary64-integer-precision-review'],
    ['JSON schema integer rounding','tools/json-binary64-integer-precision-review'],
    ['JSON.parse syntax error','tools/json-binary64-integer-precision-review'],
    ['CSV integer precision loss','tools/json-binary64-integer-precision-review'],
    ['video flickering during export','caption-preflight'],
    ['Power Query duplicate rows','tools/csv-import-header-collision-review'],
    ['readr duplicate values','tools/csv-import-header-collision-review'],
    ['GLB required texture size','tools/gltf-required-extension-receiver-check'],
    ['KTX2 textures size','tools/gltf-required-extension-receiver-check'],
    ['MeshoptDecoder npm version','tools/gltf-required-extension-receiver-check']
   ]){
    await input.fill(query);
    assert.ok(await p.locator('[data-tool="'+wrong+'"]').isHidden(),query);
   }
   for(const other of ['DuckDB Parquet zero rows','DuckDB CSV footer row count','DuckDB JSON ignore_errors','Excel CSV BOM','DuckDB CSV 10 行','CSV 导入零行']){
    await input.fill(other);
    assert.equal(await p.locator('#related-worked-guides a[href$="#duckdb-csv-bom"]').count(),0,other);
   }
   for(const other of ['M4B cover artwork','split M4B chapters','ffprobe audio duration','podcast RSS chapters','有声书章节封面','M4B 章节拆分']){
    await input.fill(other);
    assert.equal(await p.locator('#related-worked-guides a[href$="#m4b-readback-example"]').count(),0,other);
   }
   for(const other of ['9:16 image safe zone','portrait mp4 and separate srt','WebVTT vertical captions preview','竖屏字幕烧录预览','9:16 subtitle export preview']){
    await input.fill(other);
    assert(await p.locator('#related-worked-guides a[href$="#burned-in-shorts"]').isHidden(),other);
   }
   for(const other of ['ffprobe audio duration','SRT zero byte file','reverse subtitles order','字幕倒序排列','video duration','SRT maximum video duration','字幕文件为0字节']){
    await input.fill(other);
    assert(await p.locator('#related-worked-guides a[href*="?example="],#related-worked-guides a[href$="#ffprobe-srt-duration"]').isHidden(),other);
   }
   for(const other of ['ZIP code lookup','Windows clipboard','SRT cue exceeds video duration','SRT maximum video duration','CSV export tax data','CSV quoted headers','字幕超过视频时长']){
    await input.fill(other);
    for(const hash of ['csv-parser-fixtures','mixed-separators','windows-zip-names','maximum-duration'])
     assert(await p.locator('#related-worked-guides a[href$="#'+hash+'"]').isHidden(),other);
   }
   for(const other of ['CI CSV exports','Shopify redirect prices','nginx redirect CLI CSV','live redirect CSV HTTP status CI','Shopify 分号跳转表 命令行']){
    await input.fill(other);
    assert(await p.locator('#related-worked-guides a[href$="#local-redirect-summary"]').isHidden(),other);
   }
   for(const other of ['Shopify Excel prices','Shopify redirects Excel many to one','Shopify redirect loop spreadsheet','Shopify 表格 多个旧网址跳转到同一目标']){
    await input.fill(other);
    assert(await p.locator('#related-worked-guides a[href$="/signoff/#run-title"]').isHidden(),other);
   }
   for(const other of ['A4 PDF bleed 300dpi','A3 出血像素','Pixel 4 screen dpi','A4 margin']){
    await input.fill(other);
    assert(await p.locator('#related-worked-guides a[href$="#pixel-target"]').isHidden(),other);
   }
   for(const other of ['Excel redirect loops','Shopify redirect conflicts from Excel','Shopify CSV semicolon inventory','Shopify 跳转表格目标冲突']){
    await input.fill(other);
    assert(await p.locator('#related-worked-guides a[href$="#paste-csv"]').isHidden(),other);
   }
   for(const other of ['emoji keyboard broken','SRT time split','split emoji in Excel','字幕翻译']){
    await input.fill(other);
    assert(await p.locator('#related-worked-guides a[href$="#japanese-line-break"]').isHidden(),other);
   }
   for(const other of ['JSON truncated last line','CSV missing records','JSONL schema validation']){
    await input.fill(other);
    assert(await p.locator('#related-worked-guides a[href$="#billing-log-completeness"]').isHidden(),other);
   }
   await input.fill('FastCSV record number line number');
   assert.equal(await p.locator('.grid [data-tool]:visible').first().getAttribute('data-tool'),'tools/csv-record-physical-line-locator');
  }
  assert.equal(sent.length,before);
 }
 console.log(n+' searches, '+miss.length+' misses',miss);
 assert.deepEqual(miss,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
