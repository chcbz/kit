(() => {
 const input=document.querySelector('input[type=search]'), buttons=[...document.querySelectorAll('[data-filter]')],cards=[...document.querySelectorAll('[data-tool]')],empty=document.querySelector('#empty'),status=document.querySelector('#status'), directory=document.querySelector('#tools');
 const categoryHashes={route:'#commerce-tools',print:'#print-tools',caption:'#media-tools'};
 const filterForHash=()=>buttons.length?(Object.keys(categoryHashes).find(key=>categoryHashes[key]===location.hash)||'all'):'all';
 const isEnglish=document.documentElement.lang==='en';
 // A category bookmark should not strand a useful search in the wrong category.
 const outside=document.createElement('button');
 outside.type='button';outside.id='search-everywhere';outside.hidden=true;
 const fileType=document.createElement('button');
 fileType.type='button';fileType.id='search-file-type';fileType.hidden=true;
 empty.querySelector('#reset').before(fileType);
 const grid=directory.querySelector('.grid');
 const counter=document.querySelector('#directory-count'), pager=document.querySelector('#directory-pager');
 const more=document.querySelector('#directory-more'), showAll=document.querySelector('#directory-all');
 const paged=Boolean(counter&&pager&&more&&showAll);
 const pageSize=paged?24:Infinity; // Older cached directory HTML has no paging controls.
 if(buttons.length)grid.before(outside);
 const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu,' ').trim();
 const pathKey=path=>path.replace(/\/index\.html$/,'/').replace(/\/$/,'')||'/';
 // Only a standalone extension selects a format alias, never a path or filename.
 const formatTerms=new Map(Object.entries({
  '.webmanifest':'web manifest','.ics':'icalendar','.ttf':'opentype','.otf':'opentype',
  '.tif':'tiff','.xlf':'xliff','.yml':'yaml'
 }));
 function searchKey(value){
  const input=value.trim();
  const format=formatTerms.get(input.normalize('NFKC').toLowerCase());
  if(format)return format;
  if(input.length<=180&&input.includes('-->')&&!/^(?:\/|[a-z][a-z0-9+.-]*:\/\/)/i.test(input)&&
     /\b(?:vtt|webvtt)\b/i.test(input)&&!/[0-9]:[0-9]/.test(input))
   return normalize(input.replaceAll('-->',' raw arrow '));
  if(!input.startsWith('/')&&!/^[a-z][a-z0-9+.-]*:\/\//i.test(input))return normalize(input);
  // Only compare known tool paths; never navigate to, fetch, or retain the pasted URL.
  const match=/^(?:https:\/\/kit\.chcbz\.net)?(\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+(?:\/|\.html)?)$/i.exec(input.split(/[?#]/,1)[0]);
  return match?pathKey(match[1]):'!';
 }
 const supportedExtensions=new Set('csv tsv psv xlsx pdf docx pptx epub mobi srt vtt ass mkv flac wav ogg opus webp gif png jpg jpeg svg tiff dxf stl gltf glb 3mf zip imscc gbr parquet avro jsonl ndjson webmanifest ics sqlite ods idml woff2 otf ttf tif geojson yaml yml toml xlf xliff ifc opml rss atom'.split(' '));
 function fileExtension(value){
  // This only accepts a basename, never a URL, path, or arbitrary suffix from the user.
  const match=/^[\p{L}\p{N}][\p{L}\p{N}\p{M} _().-]{0,149}\.([a-z0-9]{2,11})$/iu.exec(value.normalize('NFKC').trim());
  const extension=match?.[1].toLowerCase();
  return supportedExtensions.has(extension)?extension:null;
 }
 const prepareTasks=phrases=>phrases.map(normalize).filter(Boolean).map(phrase=>({phrase,han:/\p{Script=Han}/u.test(phrase)}));
 function taskScore(tasks,query,wordQuery){
  let score=0;
  for(const {phrase,han} of tasks)
   if(han?query.includes(phrase):wordQuery.includes(' '+phrase+' '))score=Math.max(score,10+phrase.length);
  return score;
 }
 // Some delivery symptoms call for a worked guide, not a tool run.
 const subtitleWord=/\b(?:webvtt|vtt|captions?|subtitles?)\b|字幕/;
 const cdnWord=/\b(?:cdn|cors|cross origin)\b|跨域/;
 const servedFormatMismatch=q=>
   (/\b(?:type srt|srt (?:url|query|source|extension)|(?:url|query|source|extension) (?:says |is |ends in |uses )?srt)\b/.test(q)||
    /(?:网址|链接|地址|后缀|参数|来源)\s*(?:标(?:成|为)?|写(?:成|的是)?|是|为)?\s*srt\b|\bsrt\s*(?:网址|链接|地址|后缀|参数|来源)/.test(q))&&
   /\b(?:returns?|serves?|responds? with|response(?: body)? (?:is |contains )?|body is)\s+(?:200(?: ok)? )?(?:valid |actual |a )?(?:webvtt|text vtt)\b|(?:返回|响应(?:体)?(?:是|为)?|正文(?:是|为)?)\s*(?:200\s*)?(?:webvtt|text vtt)\b/.test(q);
 const webvttHour=q=>/\b(?:webvtt|vtt)\b/.test(q)&&
   (/\b(?:one|single) digit hours?\b/.test(q)||/小时(?:只有一位|只有 1 位|一位数|是个位数|未补零)/.test(q));
 const baseRHeaderRepair=(q,baseRSyntax)=>(baseRSyntax||(/\br\b|\br\s*语言/.test(q)&&/\bcsv\b/.test(q)))&&
   /\b(?:duplicate|repeated) (?:column names?|columns?|headers?|headings?)\b|\bamount 2\b|重复(?:列名?|表头)|(?:列名|表头)重复/.test(q);
 const papaHeaderCollision=q=>/\b(?:papaparse|papa parse)\b/.test(q)&&
   /\b(?:transformheader|transform header|renamedheaders|renamed headers|headers?|columns?|suffix\w*|headings?)\b|表头|列名|后缀/.test(q)&&
   /\b(?:duplicat\w*|repeated|collis\w*|overwrit\w*|drop\w*|lose|loses|losing|lost)\b|重复|冲突|覆盖|丢失/.test(q);
 const redirectBookmark=q=>/\b(?:30[1278]|redirect\w*|location header)\b|重定向|跳转/.test(q)&&
   /\b(?:fragments?|bookmarks?|hash(?:es)?|anchors?)\b|片段|锚点|书签/.test(q)&&
   /\b(?:lose|loses|losing|lost|inherit\w*|strip\w*|drop\w*|replac\w*|clear\w*|empty|missing|preserv\w*|keep\w*|disappear\w*)\b|丢|保留|替换|清空|继承|缺失/.test(q);
 // Match only bounded diagnostic patterns. No typed text enters a link or request.
 const pandasEof=q=>q.length<=360&&(
  /\beof inside string starting at (?:row|line)\b/.test(q)||
  (/\b(?:pandas|csv|read csv|parsererror)\b|表格/.test(q)&&
   /\b(?:eof inside string|unexpected end of data|unclosed (?:double )?quote|unterminated quoted field)\b|引号未闭合|引号没有闭合/.test(q)));
 const goCsvWidth=q=>q.length<=240&&(
  /\brecord on line [1-9]\d{0,6} wrong number of fields$/.test(q)||
  /\b(?:go|golang|encoding) csv\b/.test(q)&&/\bwrong number of fields\b|(?:字段数|列数)(?:不一致|不匹配|错误)/.test(q));
 const offlineCueLookup=q=>q.length<=180&&(/\bwebvtt lab\b/.test(q)||
  /\b(?:webvtt|vtt)\b/.test(q)&&/\boffline\b|离线/.test(q)&&/\b(?:cue ids?|getcuebyid)\b|字幕编号/.test(q));
 const srtByteIssue=q=>q.length<=240&&/\bsrt\b/.test(q)&&
  /\b(?:cannot decode as utf ?8|invalid (?:utf ?8 )?byte|invalid utf ?8|incomplete utf ?8 sequence)\b|非法字节|无法解码 ?utf ?8/.test(q);
 const fastCsvPosition=q=>q.length<=360&&(
  /\brecord \d{1,7} has \d{1,7} fields? but first record had \d{1,7} fields?\b/.test(q)||
  /\bfastcsv\b/.test(q)&&/\b(?:record number|line number|starting line|skipemptylines)\b|行号|记录号/.test(q));
 function sqliteImportTask(q){
  if(!q||q.length>360||!/\b(?:sqlite3?|datasette)\b/.test(q)||!/\b(?:csv|import\w*)\b|导入/.test(q))return '';
  if(/\b(?:table xinfo|destination columns?|target columns?|column metadata)\b|目标列|表结构|列元数据/.test(q))return 'metadata';
  if(/\bsqlite3?\b/.test(q)&&/\b(?:wrong columns?|(?:header|column) order|columns? by name|match by name|swapped columns?)\b|列顺序|列错位|错列|按列名/.test(q))return 'order';
  return '';
 }
 const csvWriterBreak=q=>q.length<=360&&/\bcsv\b/.test(q)&&
   /\b(?:writer|writerow|export|lineterminator)\b|导出|写入/.test(q)&&
   /\b(?:bare cr|carriage return|unquoted newline|unquoted line break|extra rows? from newlines?)\b|回车符|换行符未加引号|换行多出一行/.test(q);
 const splitSubtitle=q=>q.length<=360&&/\b(?:srt|subtitles?|captions?)\b|字幕/.test(q)&&
   /\b(?:emojis?|graphemes?|combining marks?|zwj)\b|表情符号|组合字符|字素/.test(q)&&
   /\b(?:split(?:s|ting)?|broken|breaks?|next line|wrap(?:s|ping)?)\b|拆开|拆分|断行|换行/.test(q);
 const incompleteJsonLines=q=>q.length<=360&&/\b(?:jsonl|ndjson|json lines)\b/.test(q)&&
   /\b(?:(?:truncated|invalid|incomplete) (?:last |final )?(?:line|record|export|file)|(?:last|final) (?:line|record) (?:is )?(?:invalid|truncated|incomplete)|missing (?:records|rows|lines)|partial (?:(?:jsonl|ndjson|json lines) )?(?:billing )?export|(?:record|line|row) count mismatch)\b|最后一行.{0,4}(?:截断|不完整|无效)|导出不完整|记录数不符|缺失记录/.test(q);
 const stacDateline=q=>q.length<=360&&/\bstac\b/.test(q)&&
   /\b(?:bbox|bounding box|item search)\b|边界框|检索/.test(q)&&
   /\b(?:antimeridian|date ?line|wrapped bbox)\b|日界线|日期变更线/.test(q);
 const placementAngle=q=>q.length<=360&&/\b(?:kicad|pcb)\b/.test(q)&&
   /\b(?:rotation|angle|placement)\b|旋转|贴装|角度/.test(q)&&
   /\b(?:359 (?:to )?1|across (?:zero|0)|wrap around|wraparound|shortest (?:turn|angle)|rotation tolerance)\b|跨零|跨过零|359 ?到 ?1|旋转容差/.test(q);
 const quotedSeparator=q=>q.length<=280&&/\bcsv\b/.test(q)&&
  /\b(?:quoted|quotes?|multiline|multi line)\b|引号|跨行/.test(q)&&
  /\b(?:delimiter|separator|semicolon|semicolons)\b|分号|分隔符/.test(q)&&
  /\b(?:headings?|headers?|fields?|cells?|notes?|column names?)\b|表头|字段|单元格|列名/.test(q);
 function importSymptom(q){
  if(quotedSeparator(q))return 'csv-logical-record-width-review';
  if(sqliteImportTask(q))return 'sqlite-csv-destination-column-review';
  if(pandasEof(q)||goCsvWidth(q)||fastCsvPosition(q))return 'csv-record-physical-line-locator';
  if(!q||q.length>360)return '';
  if(/\bexpected \d{1,7} fields? in line \d{1,7} saw \d{1,7}\b/.test(q))
   return 'csv-record-physical-line-locator';
  if(!/\b(?:csv|tsv)\b|(?:csv|tsv)[\u3400-\u9fff]/.test(q))return '';
  if(/行号/.test(q)&&/记录号/.test(q)||/\bline number\b/.test(q)&&/\brecord number\b/.test(q))
   return 'csv-record-physical-line-locator';
  if(/\b(?:invalid|impossible) dates?\b|无效日期|日期不合法/.test(q))return 'csv-bank-date-order-preflight';
  if(/\b(?:row shorter than (?:the )?header|fewer (?:fields|columns) than (?:the )?header|(?:as|into|in|only) (?:a )?(?:one|single) column|missing last field)\b|只有一列|读成一列|比表头少一列|缺少最后一列/.test(q))
   return 'csv-logical-record-width-review';
  return '';
 }
 // Identify the task from a combination of domain and failure terms, not a
 // single ambiguous word like "serial", "target" or "gap".
 function paperPixels(q){
  return q.length<=360&&/\b(?:a[134]|us letter)\b/.test(q)&&
   /\b(?:pixels?|px|(?:\d{2,4})?(?:dpi|ppi)|248[01])\b|像素/.test(q)&&
   !/\b(?:bleed|pdf|crop marks|poster)\b|出血|裁切线/.test(q);
 }
 const redirectCounts=q=>q.length<=240&&/\bredirects?\b|重定向|跳转/.test(q)&&
  /\b(?:csv|shopify)\b|跳转表|重定向表/.test(q)&&
  /\b(?:ci|cli|continuous integration|without logging urls|counts only|json counts|exit codes?)\b|持续集成|命令行|仅输出统计|不记录网址/.test(q)&&
  !/\b(?:live|http status|utm|nginx|cloudflare|tsv|semicolon)\b|在线检测|分号/.test(q);
 function redirectSheet(q){
  return q.length<=240&&/\bshopify\b/.test(q)&&/\bredirects?\b|重定向|跳转/.test(q)&&
   !/\b(?:conflicts?|conflicting|approval|compare|sign off|shared|one destination|two targets?)\b|冲突|签核|对比|同一目标|多个目标/.test(q)&&
   (/\b(?:semicolon|semi colon|tab delimited)\b|分号|制表符/.test(q)||
    (/\b(?:excel|google sheets|spreadsheet|tsv)\b|表格/.test(q)&&/\b(?:loops?|cycles?|chains?|hops?)\b|循环|跳转链|多跳/.test(q)));
 }
 function redirectChoices(q){
  if(redirectSheet(q))return false;
  if(!q||q.length>360||!(/\bredirects?\b|重定向|跳转/.test(q)))return false;
  if(/\b(?:one (?:target|destination)|many to one|shared target|fallback|chain|loop)\b|同一目标|多个旧网址|循环/.test(q))return false;
  return (/\bshopify\b/.test(q)&&/\b(?:google sheets|excel|tsv|spreadsheet|conflicting targets?)\b|表格|目标冲突/.test(q))||
   (/\b(?:same|one) (?:redirect )?(?:source|path|url)\b|同一(?:个)?旧网址/.test(q)&&
    /\b(?:two|multiple) (?:destinations?|targets?)\b|(?:两个|多个)跳转目标/.test(q));
 }
 const importFixtures=q=>q.length<=180&&/\bcsv\b/.test(q)&&
  /\b(?:(?:parser|import|importer|bom) (?:fixtures?|test (?:cases?|files?|data))|test data quoted newlines)\b|(?:解析器|导入|换行)测试(?:用例|文件|数据)/.test(q);
 const changedNote=q=>q.length<=180&&/\b(?:csv|tsv)\b/.test(q)&&
  (/\b(?:pipe delimited export|(?:export|multiline notes?) (?:lost|loses) (?:line breaks?|on export))\b|多行备注换行丢失|转竖线分隔文件核对/.test(q));
 const windowsZip=q=>q.length<=180&&/\bzip\b|压缩包/.test(q)&&
  /\b(?:windows reserved (?:file ?)?names?|reserved device names?|nul txt|com1 folder|invalid filename characters?)\b|保留(?:文件|设备)名|文件名非法/.test(q);
 const duckCsvLoss=q=>q.length<=200&&/\bduckdb\b/.test(q)&&
  !/\b(?:parquet|jsonl?|arrow|sqlite)\b|行组/.test(q)&&
  /\b(?:csv|bom|read csv)\b/.test(q)&&
  (/\b(?:(?:zero|no|0|missing|lost) rows?|ignore errors|bom|empty result)\b|零行|没有数据|丢行|空结果|导入为空|(?:^|\s|返回|导入)0\s*行/.test(q));
 const timedText=q=>q.length<=180&&/\b(?:srt|subtitles?|captions?)\b|字幕/.test(q);
 const pipeFile=q=>q.length<=180&&/\b(?:psv|pipe (?:delimited|separated))\b|竖线分隔|竖杠分隔/.test(q);
 const pipePosition=q=>pipeFile(q)&&/\b(?:line (?:numbers?|\d+)|record (?:numbers?|\d+)|physical lines?|quoted newlines?)\b|行号|记录号|物理行|引号内换行/.test(q);
 const pipeHeader=q=>q==='psv'||pipeFile(q)&&
  /\b(?:headers?|column names?|duplicate columns?|one column|single column)\b|表头|列名|只有一列/.test(q);
 const cueLookup=q=>q.length<=180&&/\b(?:getcuebyid|get cue by id)\b/.test(q);
 const mixedIdml=q=>q.length<=180&&/\b(?:idml|indesign)\b|(?:idml|indesign)[\u3400-\u9fff]/.test(q)&&
  /\b(?:(?:mixed|different|multiple|list|count|all) page sizes?|page size (?:list|inventory))\b|不同页(?:面)?尺寸|混合尺寸|页面尺寸列表|多种页面尺寸/.test(q);
 const readingBudget=q=>timedText(q)&&
  /\b(?:cps|reading speed|characters per second|too fast to read|character budget)\b|每秒(?:字符|字)数?|阅读速度|读速|来不及读|读不完/.test(q)&&
  !/\b(?:ass|ssa|vtt|webvtt|ttml|convert|player|playback)\b|转换|播放器/.test(q);
 const portraitCue=q=>q.length<=180&&/\b(?:srt|captions?|subtitles?)\b|字幕/.test(q)&&
  /\b(?:9 16|vertical|portrait|shorts|reels|tiktok)\b|竖屏|短视频/.test(q)&&
  /\b(?:safe zones?|safe areas?|preview|obscured|hidden behind|covered by|bottom controls)\b|安全区|遮挡|挡住|预览/.test(q)&&
  !/\b(?:vtt|webvtt|ffmpeg|burn in|embed|export|download)\b|烧录|压制|导出/.test(q);
 const vttArrow=q=>q.length<=200&&/\b(?:vtt|webvtt)\b/.test(q)&&
  /\barrows?\b|箭头/.test(q)&&/\b(?:raw|literal|escape|escaping|text|dialogue|payload|truncated|disappears)\b|正文|文字|对白|转义|原始|截断/.test(q)&&
  !/\b(?:srt|convert|position|timestamp|keyboard|keys?)\b|转换|时间戳|按键/.test(q);
 const vttFormat=q=>/\b(?:webvtt|vtt)\b/.test(q);
 const sameStart=q=>timedText(q)&&!vttFormat(q)&&
  /\b(?:same start(?: time)?|start(?:ing|s)? at (?:the )?same time|identical start times?)\b|同时开始|开始时间相同|相同起点/.test(q);
 const invalidCue=q=>timedText(q)&&!vttFormat(q)&&invalidCueTimes(q);
 const invalidCueTimes=q=>
  /\b(?:(?:zero|0|negative|nonpositive) (?:cue )?(?:duration|length)|end(?: time)? (?:is )?(?:before|earlier than) (?:the )?start|start and end (?:times? )?(?:are )?(?:the )?same|reversed (?:srt )?timestamps?)\b|零时长|时长为?\s*0(?:秒|$)|负时长|结束(?:时间)?早于开始|起止时间相同/.test(q);
 const pastVideo=q=>timedText(q)&&
  (/\bffprobe\b/.test(q)&&/\bduration\b|时长/.test(q)||
   /\b(?:exceeds?|extends? past|beyond|longer than) (?:the )?(?:end of (?:the )?)?video\b|超(?:过|出)(?:视频|成片)(?:结尾|时长)/.test(q));
 const cueBoundary=q=>timedText(q)&&
  /\b7000 (?:vs|and) 7001\b|\bcue too long in seconds\b|7000\s*和\s*7001|单条秒数超限/.test(q);
 const cueCeiling=q=>q.length<=180&&/\b(?:srt|subtitles?|captions?)\b|字幕/.test(q)&&
  !/\b(?:video|film|clip)\b|视频|成片/.test(q)&&
  /\b(?:max(?:imum)? (?:cue |subtitle )?duration|stays? on screen too long|longer than \d+ seconds?)\b|显示时间过长|最长(?:显示)?时长|字幕超过\s*\d+\s*秒/.test(q);
 const chapterReadback=q=>q.length<=200&&
  /\b(?:m4b|audio ?books?|audiobookshelf|ffprobe|ffmetadata)\b|有声书/.test(q)&&
  /\bchapters?\b|章节|最后一章/.test(q)&&
  !/\b(?:covers?|artwork|images?|subtitles?|epub|rss|podcasts?|convert|merge|split)\b|封面|图片|字幕|合并|拆分|转换/.test(q);
 // "line" in "dateline" is not evidence that the bbox splitter handles routes.
 const lineCrossing=q=>q.length<=360&&/\bgeojson\b/.test(q)&&
   /\b(?:lines?|(?:multi)?linestrings?|routes?)\b|折线|线路|航线/.test(q.replace(/\bdate line\b/g,'dateline'))&&
   /\b(?:antimeridian|date ?line)\b|日界线|日期变更线/.test(q)&&
   !/\b(?:bbox|bounding box)\b|边界框/.test(q);
 function parquetTask(q){
  if(!q||q.length>300||!/\b(?:parquet|pyarrow)\b/.test(q))return '';
  if(/\b(?:csv|int96|local|without timezone|isadjustedtoutc false)\b|本地时间|非 *UTC/i.test(q))return '';
  if(/\bdecimal\b|小数/.test(q)&&/\b(?:precision|fixed len byte array|bytes?|width|length)\b|精度|字节|定宽/.test(q))
   return 'fixed-decimal-precision-fit';
  if(/\btimestamps?\b|时间戳/.test(q)&&/\b(?:utc|isadjustedtoutc true)\b/.test(q))
   return 'utc-logical-timestamp-readback';
  if(/\bparquet\b/.test(q)&&(
     (/\b(?:row groups?|num row groups)\b|行组/.test(q)&&/\b(?:empty|zero|no row groups?)\b|空行组|零行组|没有行组/.test(q))||
     (/\bduckdb\b/.test(q)&&/\bfooter\b|页脚|文件尾/.test(q)&&/\b(?:rows?|counts?|num rows)\b|行数|行组/.test(q))))
   return 'row-group-count-tieout';
  return '';
 }
 const postageOnly=/^(?:usps )?(?:postcard )?(?:postage|stamp prices?|postage rates?|tracking)$/;
 const bomPlacement=q=>q.length<=200&&!/\b(?:rotation|footprints?|angles?|coordinates?|utf 8|duckdb)\b|旋转|角度|坐标|封装/.test(q)&&(
  (/\b(?:kicad|pcb)\b/.test(q)&&/\bbom\b|物料清单/.test(q)&&
    /\b(?:grouped|placement|cpl|pick and place|pick place|pnp|missing parts|qty mismatch)\b|分组|贴片表|贴装|数量不符/.test(q))||
  (/\bdnp\b|不装元件/.test(q)&&/\b(?:placement|pick and place|cpl)\b|贴装文件|贴片表/.test(q)));
 const glyphSpan=q=>q.length<=200&&!/\b(?:woff2?|cff2?|svg)\b/.test(q)&&(
  (/\b(?:ttf|truetype|loca|glyf)\b/.test(q)&&/\bglyph (?:offsets?|byte range|length)\b|字形(?:偏移|字节范围|长度)/.test(q))||
  (/\b(?:zero byte|empty) glyph\b|零字节字形|空字形/.test(q)&&/\b(?:advance|width)\b|宽度/.test(q)));
 // The frame calculator mentions SRT only to explain that it is not a converter.
 const subtitleConversion=q=>/\b(?:srt|vtt|webvtt)\b/.test(q)&&/\b(?:ttml2?|dfxp)\b/.test(q);
 // A symptom should select both the checker and its matching worked example.
 const handoffExamples=[
  ['gdal-srcwin-output-corner-check','rotated-crop-files',
   'Compare a shifted crop with a reference GeoTIFF','对照 GeoTIFF 样例检查裁剪偏移（英文）',
   q=>/\b(?:gdalinfo|gdal|geotiff)\b/.test(q)&&/\b(?:crop|cropped|srcwin)\b|裁剪/.test(q)&&
    /\b(?:corners?|shift(?:ed)?|offset|misaligned)\b|偏移|边角|角点/.test(q),
   '/collections/print/map-delivery-coordinate-readback.html'],
  ['gdal-map-point-containing-pixel','point-to-pixel',
   'Find the cell containing a point on a rotated grid','在旋转栅格中定位地图坐标所在的像元（英文）',
   q=>!/\b(?:reproject|srcwin|nodata|crop|pixel to)\b|重投影|裁剪/.test(q)&&(
    (/\b(?:gdalinfo|gdal|geotiff)\b/.test(q)&&/\b(?:coordinates?|point|xy)\b/.test(q)&&/\b(?:pixels?|cell|row)\b/.test(q))||
    /(?:地图坐标|地理坐标|坐标点).*(?:像元|栅格行列|像素)/.test(q)),
   '/collections/print/map-delivery-coordinate-readback.html'],
  ['apng-frame-canvas-containment','verified-example',
   'See when a frame crosses the canvas by one pixel','查看动画帧超出画布一个像素的例子（英文）',
   q=>/\b(?:apng|animated png)\b/.test(q)&&/\b(?:frames?|fctl)\b|帧/.test(q)&&
    /\b(?:outside|overflow|beyond|off canvas|canvas edge)\b|超出画布|越界/.test(q)],
  ['png-filtered-scanline-byte-reconstruction','verified-example',
   'Trace the bytes restored by the PNG Sub filter','逐字节查看 PNG Sub 滤波还原过程（英文）',
   q=>/\bpng\b/.test(q)&&/\b(?:sub filter|filter sub|unfilter|reverse filter)\b|反向滤波|滤波还原/.test(q)],
  ['xsd-xsi-nil-nillable-review','verified-example',
   'Compare xsi:nil="false" with an omitted attribute','对照 xsi:nil="false" 与省略属性的差异（英文）',
   q=>/\bxsi nil\b/.test(q)&&/\b(?:false|nillable|absent|omitted)\b|省略|缺失/.test(q)],
  ['geopackage-binary-header-wkb-offset','gpkg-prefix',
   'Read a GeoPackage type without exporting the envelope','用 SQLite 读取 GeoPackage 几何类型，不导出包围盒（英文）',
   q=>/\b(?:gpkg|geopackage)\b/.test(q)&&!/\b(?:convert|reproject|tiles?|spatial index)\b|转换|瓦片|投影/.test(q)&&
    (/\b(?:wkb|geometry) type(?:s)?\b|几何类型/.test(q)||/\b(?:hide|omit|mask|without) (?:the )?(?:bounding box|envelope)\b|隐藏包围盒/.test(q)),
   '/collections/print/map-delivery-coordinate-readback.html'],
  ['ifc-revision-globalid-inventory-review','ifc-command-line',
   'Compare IFC GlobalId CSVs offline with Node.js','用 Node.js 离线比较 IFC 构件清单 CSV（英文）',
   q=>/\bifc\b/.test(q)&&/\b(?:global ?ids?|guids?|inventor(?:y|ies))\b|构件清单/.test(q)&&
    /\b(?:cli|command line|offline|node ?js)\b|命令行|离线/.test(q)&&
    !/\b(?:generat\w*|convert|repair|extract|viewer)\b|生成|转换|提取|修复/.test(q),
   '/collections/print/ifc-revision-id-handoff.html'],
  ['http-redirect-captured-hop-linkage-review','cutover-captures',
   'Check a redirect that ends at the wrong page with HTTP 200','排查重定向返回 200 却落到错误页面（英文）',
   q=>/\b(?:redirects?|301|302)\b|重定向/.test(q)&&
    /\b(?:wrong (?:final )?(?:url|destination|page|target)|unexpected final url)\b|目标错误|最终地址不对/.test(q)&&
    /\b(?:200|chain|final|hops?)\b|重定向链|最终/.test(q)&&!/\b(?:crawler|live scan|nginx|htaccess)\b|爬虫|配置/.test(q),
   '/collections/commerce/soft-404-after-migration.html'],
  ['bundle-build-capacity','shared-pack-stock',
   'Compare two pack sizes that share the same stock','用同一批库存比较两种套装的可组装量（英文）',
   q=>/\b(?:bundles?|packs?|multipacks?)\b|套装|件装/.test(q)&&
    /\b(?:share|sharing|shared) (?:the same )?(?:stock|inventory)\b|共用库存|共享库存/.test(q)&&
    !/\b(?:sync|discount|prices?|api)\b|同步|价格|折扣/.test(q),
   '/collections/commerce/inventory-handoff.html'],
  ['mp4-pasp-display-aspect-preview','sd-test-clips',
   'Test 720 × 576 clips with different pixel ratios','下载非方形像素测试视频（英文）',
   q=>!/\b(?:convert|encode|compress|repair|rotate)\b|转码|压缩|修复|旋转/.test(q)&&
    (/\b(?:non square pixel|anamorphic) test (?:clips?|videos?)\b|非方形像素测试/.test(q)||
     /\b720 ?x ?576\b/.test(q)&&/\b(?:sample|test) (?:videos?|clips?|mp4)\b|测试视频|样片/.test(q)||
     /\bmp4\b/.test(q)&&/\b(?:looks? stretched|wrong aspect ratio|pixel aspect ratio)\b|画面被拉宽|像素宽高比/.test(q))],
  ['png-physical-placement-size-review','figure-width-ppi',
   'Check a PNG at journal column width','核对论文插图在单栏和双栏的分辨率（英文）',
   q=>!/\b(?:pdf|tiff?|jpe?g|svg|resize|upscale|excel|css)\b|放大|转换/.test(q)&&
    (/\bjournal figure width\b|论文插图分辨率|双栏图片宽度/.test(q)||
     /\bpng\b/.test(q)&&/\b(?:column width|figure too small|maximum print width)\b|单栏宽度|双栏宽度/.test(q))],
  ['iiif-edge-tile-region-readback','edge-rounding',
   'Check an IIIF edge tile that is one pixel off','核对 IIIF 边缘分块为何差一个像素（英文）',
   q=>/\biiif\b/.test(q)&&!/\b(?:maxwidth|maxheight|maxarea|canvas)\b/.test(q)&&
    /\b(?:last tile width|edge rounding|tile off by one|edge tile size|tile rounding)\b|边缘少一个像素|最后一块宽度|分块取整/.test(q)],
  ['web-manifest-start-url-resolution','pwa-routes',
   'Check why a PWA opens the install page','排查 PWA 启动时打开安装页（英文）',
   q=>!/\b(?:scope|shortcuts?|icons?|launch handler)\b|作用域|图标|快捷方式/.test(q)&&
    (/\bstart url (?:ignored|fallback)\b/.test(q)||
     /\bpwa\b/.test(q)&&/\b(?:opens? (?:the )?(?:install(?:ation)?|wrong) page|manifest cdn|start url)\b|打开安装页|启动地址错误/.test(q))],
  ['payout-itemized-net-tieout','refund-next-payout',
   'Trace a Shopify refund in the next payout','核对 Shopify 跨月退款与下一笔打款（英文）',
   q=>/\bshopify\b/.test(q)&&/\brefunds?\b|退款/.test(q)&&
    /\b(?:next payout|payout refund timing|following payout)\b|跨月退款|下一笔打款/.test(q)&&
    !/\b(?:api|webhooks?|taxes|chargeback)\b|拒付|税务/.test(q),
   '/collections/commerce/shopify-sales-payout-bank-check.html'],
  ['json-schema-tuple-tail-migration-check','zod-rest',
   'Compare Zod tuple exports with and without a rest rule','对照 Zod 元组导出前后的剩余项规则（英文）',
   q=>/\bzod\b/.test(q)&&/\b(?:tuple|prefixitems|additionalitems)\b|元组/.test(q)&&
    /\b(?:json schema|rest|maxitems|prefixitems|additionalitems|2020 12)\b|剩余项|尾项|导出/.test(q)&&
    !/\b(?:generate|generator|typescript|infer)\b|生成|推断/.test(q)],
  ['peppol-payable-amount-readback','missing-prepayment',
   'Check a full balance on an invoice that was already paid','核对已付款发票仍显示全额应付的原因（英文）',
   q=>(/\bbr co 16\b/.test(q)||/\b(?:peppol|ubl)\b/.test(q)&&
    /\b(?:prepaidamount|prepaid|prepayment|already paid|paid in full|bt 113|bt 115|payableamount)\b|预付|已付款|全额应付/.test(q))&&
    !/\b(?:xml validator|generator|generate|send invoice)\b|生成|发送|验签/.test(q)],
  ['postgres-sequence-setval-next-preview','sequence-state',
   'Compare the first ID after restoring a PostgreSQL sequence','对照 PostgreSQL 恢复后的第一个序列值（英文）',
   q=>/\b(?:pg sequences|setval|postgres(?:ql)? sequence|nextval)\b/.test(q)&&
    /\b(?:last value null|is called|duplicate key|restore|returns null)\b|恢复|主键冲突|空值/.test(q)&&
    !/\b(?:permissions?|grant|privileges?)\b|权限/.test(q)],
  ['podcast-rss-pubdate-order-check','same-pubdate',
   'Find podcast episodes that share the same UTC timestamp','检查播客中发布时间相同的单集（英文）',
   q=>/\b(?:rss|podcast)\b|播客/.test(q)&&
    /\b(?:same|identical|duplicate|tied) (?:pubdates?|timestamps?|release dates?|publication dates?)\b|发布时间相同|相同发布时间|发布时间重复|同一时间发布/.test(q)&&
    !/\b(?:guid|enclosure|urls?)\b|链接/.test(q)],
  ['json-i-json-duplicate-member-review','staged-json',
   'Check the staged JSON file before a formatter runs','在格式化前检查暂存区 JSON 重复键（英文）',
   q=>/\bjson\b/.test(q)&&/\b(?:pre commit|staged|git add)\b|暂存区|提交前/.test(q)&&
    /\b(?:duplicate|repeated) (?:json )?(?:keys?|members?)\b|重复键|键名重复/.test(q)&&
    !/\b(?:jsonl|ndjson|schema)\b/.test(q)],
  ['shopify-variant-inventory-policy-readback','sold-out-with-stock',
   'Compare Shopify Admin and storefront availability for one variant','核对 Shopify 同一变体的后台与前台可售状态（英文）',
   q=>/\bshopify\b/.test(q)&&!/\b(?:hide|badge|badges|labels?|notifications?|apps?|waitlist|theme|preorder)\b|隐藏|标签|通知|主题|预售/.test(q)&&
    (/\b(?:sold out|out of stock|available false)\b|售罄|缺货|不可售/.test(q)&&
     /\b(?:in stock|inventory|admin|product js|availableforsale|stock available)\b|库存|后台/.test(q))],
  ['zip-delivery-case-collision-review','zip-unicode-compare',
   'Inspect ZIP names that look identical but use different Unicode characters','查看 ZIP 同形文件名的 Unicode 差异（英文）',
   q=>/\bzip\b/.test(q)&&!/\b(?:convert|rename|repair|password|encrypt|extractor)\b|改名|转换|修复|密码/.test(q)&&
    (/\bnfc\b/.test(q)&&/\bnfd\b/.test(q)||
     (/\b(?:file ?names?|paths?|entries)\b|文件名|路径/.test(q)&&/\b(?:look identical|look the same|normalization|normalisation|code points?)\b|看起来一样|规范化|码点/.test(q))||
     /\bunicode normali[sz]ation collisions?\b/.test(q))],
  ['postgres-copy-csv-null-review','spreadsheet-save',
   'Compare NULL and empty strings before and after a CSV save','对照 CSV 保存前后的 NULL 与空字符串（英文）',
   q=>/\bpostgres(?:ql)?\b/.test(q)&&/\b(?:copy|csv)\b/.test(q)&&
    /\b(?:excel|spreadsheet|quote all|all fields quoted)\b|表格|全部加引号/.test(q)&&
    /\b(?:null|empty strings?)\b|空字符串|空值/.test(q)&&!/\b(?:header|delimiter|default marker)\b|表头|分隔符/.test(q)],
  ['shot-handle-pull','missing-handles',
   'Distinguish short VFX handles from missing sequence files','区分镜头余量不足和序列文件缺失（英文）',
   q=>/\b(?:otio|opentimelineio|vfx)\b/.test(q)&&/\bhandles?\b|余量/.test(q)&&
    /\b(?:missing|short|insufficient|truncated)\b|不足|缺帧|缺少/.test(q)&&
    !/\b(?:retime|transitions?|convert)\b|变速|转场|转换/.test(q)]
 ];
 function outsideExcelCopy(q){return /\b(?:deleted?|external|vlookup|indirect|across sheets|another sheet|repair|circular)\b|删除|跨表|外部|循环|修复/.test(q);}
 function taskPath(q){
  if(q.length<=200){
   const worked=handoffExamples.find(entry=>entry[4](q));
   if(worked)return 'tools/'+worked[0];
   if(/\bopml\b/.test(q)&&!/\b(?:convert\w*|csv|json|merge|generate|deduplicate)\b|合并|转换|生成|去重|转 (?:csv|json)/.test(q)&&
      /\b(?:compare|diff|missing|skipped|lost|fewer|feed count|xmlurl|before and after)\b|对比|比较|丢失|缺少|漏掉|数量|跳过/.test(q))
    return 'tools/podcast-opml-feed-url-preflight';
   if(/\bjson\b/.test(q)&&!/\b(?:schema|jsonl|ndjson|array elements|duplicate values|uniqueitems)\b|数组元素|重复值/.test(q)&&
      /\b(?:(?:duplicate|repeated) (?:object )?(?:keys?|members?|names?)|both occurrences of (?:a |the )?json key)\b|重复(?:键|成员)|键名重复|同一个键出现两次/.test(q))
    return 'tools/json-i-json-duplicate-member-review';
   if(/\bshopify\b/.test(q)&&/\b(?:discount ?allocations?|discountapplication index|allocatedamountset)\b|折扣(?:分摊|分配)/.test(q)&&
      !/\b(?:eligibility|refunds?|stacking|exchange rate)\b|资格|退款|叠加|汇率/.test(q))
    return 'tools/shopify-order-discount-allocation-tieout';
   const diagnostic=overlayDiagnostic(q);
   if(diagnostic==='clip')return 'tools/epub-smil-audio-clip-continuity-review';
   if(diagnostic==='total')return 'tools/epub-overlay-duration-total-tieout';
   if(!/\b(?:svg|animation|mp4|video|css)\b|视频|动画/.test(q)&&
      (/\bopf\b|电子书|\bepub3?\b/.test(q)&&/\b(?:overlay duration|duration mismatch|duplicate durations?|media duration|missing duration)\b|时长(?:声明|不一致|重复)|重复时长/.test(q)||
       /\bmedia duration refines\b|缺少 media duration 声明/.test(q)))
    return 'tools/epub-overlay-duration-total-tieout';
   if(/\b(?:xsd|xml schema)\b/.test(q)&&
      /\b(?:(?:min|max) ?occurs|child elements? repeats?|occurrences? per parent)\b|出现次数|子元素重复/.test(q)&&
      !/\b(?:validator|generate|nillable|xsi nil)\b|生成|校验器/.test(q))
    return 'tools/xsd-particle-occurrence-count-review';
   if(/\b(?:vcard|vcf)\b/.test(q)&&/\b(?:members?|kind group)\b|群组成员|成员缺少群组类型/.test(q)&&
      !/\b(?:convert|merge|deduplicate|export)\b|转换|合并|去重|导出/.test(q))
    return 'tools/vcard-kind-member-rule-review';
   if(/\b(?:pwa|webmanifest|manifest)\b/.test(q)&&/\bscope\b|作用域/.test(q)&&
      /\b(?:start ?url|fallback|relative|effective|outside)\b|启动地址|回退|相对|超出/.test(q)&&
      !/\b(?:service ?worker|oauth|sw js|scope extensions?)\b|服务工作线程|扩展作用域/.test(q))
    return 'tools/web-manifest-effective-scope-preview';
   // These DNS helpers work on supplied values, not live lookups.
   if(!/\b(?:lookup|resolve|online|live|propagation|nameservers?)\b|查询|在线|解析器/.test(q)){
    if(/\bsrv\b/.test(q)&&/\b(?:dot target|root target|priority|priorities|weight|service names?)\b|点目标|根目标|优先级|权重|服务名/.test(q))
     return 'tools/dns-srv-priority-group-readback';
    if(/\bmx\b/.test(q)&&/\b(?:null mx|no mail|dot target|mail disabled)\b|空\s*mx|不接收邮件|点目标/.test(q))
     return 'tools/dns-null-mx-rrset-review';
    if(/\b(?:nxdomain|nodata|soa)\b/.test(q)&&/\b(?:negative cach\w*|minimum)\b|否定缓存|负缓存|最小值/.test(q))
     return 'tools/dns-soa-negative-cache-ttl-preview';
    if(/\bcaa\b/.test(q)&&/\b(?:critical|flags?|reserved bits?)\b|关键标志|保留位/.test(q))
     return 'tools/dns-caa-issuer-critical-flag-review';
    if(/\b(?:ipv6|ip6 arpa)\b/.test(q)&&/\b(?:ptr|reverse|reversed|nibbles?)\b|反向|反转/.test(q)&&!/\b(?:ipv4|delegation)\b|委派/.test(q))
     return 'tools/dns-ipv6-ptr-owner-readback';
    if(/\btxt\b/.test(q)&&/\b(?:dns|records?)\b|记录/.test(q)&&/\b(?:bytes?|octets?|segments?|255)\b|字节|分段/.test(q))
     return 'tools/dns-txt-segment-octet-review';
    if(/\bdns\b/.test(q)&&/\b(?:labels?|wire)\b|域名线格式|标签/.test(q)&&/\b(?:bytes?|octets?|length|63|255)\b|长度|字节/.test(q))
     return 'tools/dns-name-wire-octet-budget';
    if(/\b(?:svcb|https records?)\b|https\s*记录/.test(q)&&/\bmandatory\b|必需(?:键|参数)/.test(q))
     return 'tools/dns-svcb-mandatory-key-membership';
   }
   // Interpret a short handoff symptom, not arbitrary file paths or URL parameters.
   if(!/\b(?:create|generate|calculate|rehash|crack|verify hashes)\b|生成|计算哈希|验证哈希/.test(q)){
    if(/^(?:bagit )?tagmanifest sha256 txt$/.test(q)||/^(?:bagit )?标签清单(?:缺少文件|漏列文件)$/.test(q))
     return 'tools/bagit-custom-tag-coverage';
    if(/^(?:bagit )?manifest sha(?:256|512) txt$/.test(q)||
       (/\bbagit\b/.test(q)&&!/\b(?:tagmanifest|tag manifest)\b|标签/.test(q)&&
        /\b(?:percent escape|encoded space|space in (?:a )?file ?name)\b|文件名空格|百分号转义/.test(q)))
     return 'tools/bagit-payload-manifest-inventory-review';
   }
   if(/\b(?:zip|unzipping|unzip)\b|解压/.test(q)&&
      /\b(?:overwrite|overwrites|overwriting|clash|conflicts?)\b|同名文件|覆盖已有|覆盖现有/.test(q)&&
      /\b(?:existing|destination|folder|directory)\b|同名文件|已有|现有/.test(q)&&
      !/\b(?:recover|restore|password|encrypt|command|powershell|script)\b|恢复|密码|命令|脚本/.test(q))
    return 'tools/zip-delivery-case-collision-review';
   if(/\b(?:glb|gltf)\b/.test(q)&&/\b(?:re export(?:ing|ed)?|reexport(?:ing|ed)?|new export)\b|重新导出|再次导出/.test(q)&&
      /\b(?:stopped opening|won t open|cannot open|failed to load|decoder|extensions?)\b|打不开|加载失败|扩展/.test(q)&&
      !/\b(?:texture|textures|missing files?|external|sidecar)\b|贴图|纹理|外部文件/.test(q))
    return 'tools/gltf-required-extension-receiver-check';
   if(/\b(?:podcasts?|itunes)\b|播客/.test(q)&&/\bguids?\b/.test(q)&&
      /\b(?:migration|old feed|changed|compare)\b|迁移|变更|对比/.test(q))
    return 'tools/podcast-feed-guid-continuity';
   if(/\b(?:podcasts?|itunes)\b|播客/.test(q)&&/\b(?:301|redirects?|new feed url|migration)\b|跳转|迁移|重定向/.test(q)&&
      /\b(?:old (?:domain|host|feed)|relative location|wrong host|new feed url)\b|旧域名|原域名|相对地址/.test(q)&&
      !/\b(?:guids?|enclosures?|transcripts?|opml)\b|音频文件|逐字稿/.test(q))
    return 'tools/podcast-feed-move-301-check';
   // Route handoff questions by their specific task, not the format alone.
   if(/\bbagit\b/.test(q)&&!/\b(?:generate|create|rehash|calculate hashes)\b|生成|计算哈希/.test(q)){
    if(/\b(?:tagmanifest|tag manifest|tag files?)\b|标签(?:文件|清单)/.test(q))
     return 'tools/bagit-custom-tag-coverage';
    if(/\bpayload oxum\b|载荷(?:文件数|字节数)/.test(q))
     return 'tools/bagit-payload-oxum-readback';
    if(/\b(?:payload manifest|manifest sha(?:256|512) txt)\b|载荷清单/.test(q))
     return 'tools/bagit-payload-manifest-inventory-review';
   }
   if(/\b(?:gpkg|geopackage)\b/.test(q)&&/\b(?:wkb|envelope)\b|包围盒/.test(q)&&
      /\b(?:start|offset|blob|length|size|bytes?|header)\b|起点|字节|偏移|长度/.test(q))
    return 'tools/geopackage-binary-header-wkb-offset';
   if(/\b(?:podcast|rss)\b|播客/.test(q)&&/\b(?:pubdate|episodes?)\b|单集|发布时间/.test(q)&&
      /\b(?:newest first|oldest first|order|out of sequence)\b|顺序|排序/.test(q))
    return 'tools/podcast-rss-pubdate-order-check';
   if(!/\b(?:vtodo|exdate|count)\b|待办|例外日期/.test(q)&&
      (/\b(?:rrule|dtstart)\b/.test(q)&&/\buntil\b/.test(q)||/日历.*重复规则结束时间/.test(q)))
    return 'tools/ical-rrule-until-kind-review';
   // Same-sheet A1 copy only; do not promise to fix a broken workbook.
   if(/\bexcel\b/.test(q)&&!outsideExcelCopy(q)&&
      (/\b(?:absolute|mixed|relative) (?:cell )?references?\b|混合引用|绝对引用|相对引用/.test(q)||
       /\b(?:copy|copying|copied|fill down)\b|复制|下拉/.test(q)&&/\b(?:ref|references?|lock (?:row|column)|dollar sign)\b|引用|锁定行|锁定列|美元符号/.test(q)))
    return 'tools/excel-mixed-reference-copy-readback';
   if(/\boklch\b/.test(q)&&/\b(?:contrast|wcag|aa)\b|对比度/.test(q)&&
      !/\b(?:alpha|transparent|opacity|gradient|aaa|converter|convert|palette)\b|透明|渐变|转换|调色/.test(q))
    return 'tools/wcag-text-contrast-size-threshold';
   if(/\b(?:robots txt|gptbot|googlebot|bingbot)\b/.test(q)&&
      /\b(?:repeated user agents?|duplicate user agents?|same (?:pattern|user agent)|conflicting (?:allow|rules)|appears twice|merge groups|multiple groups)\b|重复(?:爬虫|分组|规则)|同一(?:爬虫|规则)|规则冲突|出现两次/.test(q)&&
      !/\b(?:generate|generator|ip|live|online|fetch|status|[45]\d\d|html)\b|生成|在线|实时|抓取失败|状态码/.test(q))
    return 'tools/robots-txt-user-agent-group-check';
   // Distinguish fetching robots.txt, selecting agents and matching a path.
   if(/\b(?:robots txt|googlebot)\b/.test(q)&&!/\b(?:generate|generator|online|live|verify ip|ip verification|crawl delay settings|bingbot|gptbot)\b|生成|在线|实时|抓取延迟设置|验证身份/.test(q)){
    if(/\brobots txt\b/.test(q)&&/\b(?:[2345]\d\d|[45]xx|http status|status code|fetch(?:ing)? (?:failed|error|failure)|network error|timeout|(?:returns?|returning|serves?|serving|instead of) (?:the |an? )?html|text html|content type|html fallback)\b|抓取失败|网络错误|状态码|超时|(?:返回|变成)\s*html/.test(q))
     return 'tools/google-robots-txt-fetch-status-check';
    if(/\b(?:user agent groups?|which group|shared (?:allow|disallow)|multiple user agents|wildcard (?:rules?|groups?)|combin(?:e|ing|ed) groups?)\b|哪组规则|爬虫共用|通配符(?:规则|分组)|合并分组/.test(q))
     return 'tools/robots-txt-user-agent-group-check';
    if(/\b(?:blocked by robots txt|(?:urls?|pages?|paths?) (?:are )?blocked|which (?:robots txt )?rule wins|query string match|allow vs disallow|rule precedence)\b|被\s*robots txt\s*(?:屏蔽|阻止|拦截)|哪条规则生效|查询参数匹配|路径被拦截|允许与禁止优先级/.test(q))
     return 'tools/googlebot-robots-path-match';
   }
   if(/\bpostgres(?:ql)?\b/.test(q)&&/\b(?:copy|csv)\b/.test(q)&&!/\b(?:header|copy to)\b|表头|导出/.test(q)){
    if(/\bdefault (?:marker|value|token)\b|默认值标记/.test(q))
     return 'tools/postgres-copy-csv-default-marker-review';
    if(/\bforce (?:not )?null\b|强制非空/.test(q)||
       (/\b(?:empty|quoted|unquoted)\b|空字符串|引号/.test(q)&&/\bnull\b|空值/.test(q)))
     return 'tools/postgres-copy-csv-null-review';
   }
   if(/\b(?:adr|audacity)\b/.test(q)&&
      !/\b(?:architecture|decision|generate|generator|wav|mp3|synthesize|sound effect)\b|生成音频|生成提示音|架构/.test(q)&&
      (/\b(?:three|3) beeps?\b|三声提示/.test(q)||
       (/\badr\b/.test(q)&&/\b(?:clip start|project zero|pre ?roll|beep markers?|cue points?)\b|片段起点|预卷|提示点/.test(q))))
    return 'tools/adr-three-beep';
   if(!/\b(?:rrule|alarm|negative)\b|重复规则|负时长/.test(q)&&
      (/\bp[1-9]\d{0,2}dt\d{1,4}(?:h|m|s)\b/.test(q)||
       (/\b(?:icalendar|ical|ics|calendar)\b|日历/.test(q)&&/\b(?:dst|daylight saving)\b|夏令时/.test(q)&&
        /\bdays? (?:then|and|plus) (?:an? )?hours?\b|一天再加一小时/.test(q))))
    return 'tools/ical-nominal-duration-dst-readback';
   if(/\bopus\b/.test(q)&&/\bclip ?end\b|片段结束|结束时间/.test(q)&&
      /\b(?:samples?|clock|granule)\b|采样点|时钟/.test(q)&&!/\b(?:vorbis|encode|transcode)\b|转码/.test(q))
    return 'tools/ogg-opus-granule-position-readback';
   if(/\b(?:otio|opentimelineio)\b/.test(q)&&
      /\b(?:available range|source range|handles?|exclusive end|inclusive end)\b|镜头余量|素材范围|剪辑范围|不包含结束帧/.test(q)&&
      !/\b(?:xml|transitions?|retime|convert timeline)\b|转场|变速/.test(q))
    return 'tools/shot-handle-pull';
   if(/\b(?:ttf|truetype)\b/.test(q)&&/\b(?:glyph id|cmap|glyph index)\b|字形编号|字形索引/.test(q)&&
      !/\b(?:woff2?|cff2?|svg|variation selector)\b/.test(q))
    return 'tools/opentype-loca-glyph-byte-span-review';
   if(/\bjson\b/.test(q)&&/\b(?:duplicate|repeated) (?:keys?|members?|names?)\b|重复(?:成员|键|字段)/.test(q)&&
      /\b(?:pretty ?print|formatting|formatter|jq)\b|格式化|美化/.test(q))
    return 'tools/json-i-json-duplicate-member-review';
   if(/\b(?:wav|wave)\b/.test(q)&&/\b(?:fmt chunk|short fmt|truncated data|data chunk size|riff padding)\b|格式块太短|数据截断|缺少填充/.test(q))
    return 'tools/wav-riff-data-extent-review';
   if(/\b(?:opus|opushead)\b/.test(q)&&/\b(?:granule|pre ?skip)\b|颗粒位置|粒度位置|预跳过采样/.test(q))
    return 'tools/ogg-opus-granule-position-readback';
  }
  if(bomPlacement(q))return 'tools/pcb-bom-placement-designator-check';
  if(glyphSpan(q))return 'tools/opentype-loca-glyph-byte-span-review';
  if(q.length<=200&&/\bwoff2\b/.test(q)&&
     /\b(?:compare (?:two |2 )?woff2|byte for byte|first (?:changed|different) byte|different bytes|build vs download)\b|比较两个|逐字节|首个差异|大小一样内容不同/.test(q))
   return 'tools/woff2-header-length-readback';
  if(q.length<=200&&(/\bpdfimages\b/.test(q)||(/\bpdf\b/.test(q)&&/\b(?:images?|raster)\b|图片|图像/.test(q)))&&
     /\b(?:\d{2,4} ?(?:dpi|ppi)|ppi|effective resolution|low resolution)\b|分辨率|有效像素密度/.test(q)&&
     !/\b(?:convert|export|resample|compress|extract)\b|转换|导出|压缩|提取/.test(q))
   return 'tools/pdfimages-effective-ppi-review';
  if(q.length<=160&&(
     (/\b(?:shelf life|days remaining)\b/.test(q)&&/\b(?:at delivery|delivery delay|(?:at|on) (?:customer )?receipt)\b/.test(q))||
     /(?:收货|延迟到货)(?:剩余)?(?:效期|保质期)/.test(q)))
   return 'tools/lot-receipt-shelf-days-review';
  if(q.length<=160&&/\bhei[cf]\b/.test(q)&&
     (/\b(?:how many (?:photos|images)|multiple (?:images|photos)|missing second (?:image|photo)|exported only one (?:photo|image))\b/.test(q)||
      /多图导出|第二张(?:图片|照片)丢失/.test(q)))
   return 'tools/heic-still-item-export-count-review';
  if(q.length<=200&&(
     /\bcolumn name mismatch in header line\b/.test(q)||
     (/\b(?:postgres(?:ql)?|copy)\b/.test(q)&&
      /\bheader match case (?:sensitive|mismatch)\b|\bcopy quoted column names\b|表头大小写不一致|copy *列名顺序/.test(q))))
   return 'tools/postgres-copy-csv-header-match-review';
  if(q.length<=160&&!/\b(?:image|shipping|pixels?|file|photo|thumbnail)\b/.test(q)&&/\b(?:google merchant center|google shopping|merchant feed|gmc|item group id)\b|google 商品变体/.test(q)&&
     (/\bmissing (?:size|colou?r|material|gender|age group|pattern)\b|\bvariant attribute gaps?\b/.test(q)||
      /缺少(?:颜色|尺码|材质|性别|年龄组|图案)|(?:颜色|尺码|材质|性别|年龄组|图案)缺失/.test(q)))
   return 'tools/merchant-variant-axis-gaps';
  // Match the SQLite diagnostic and variable-number constants, not all SQL limits.
  if(q.length<=200&&!/\b(?:postgres(?:ql)?|mysql|mariadb|sql server)\b/.test(q)&&(
     /\btoo many sql variables\b|\bsqlite (?:limit|max) variable number\b/.test(q)||
     (/\bsqlite3?\b/.test(q)&&/\binsert batch size\b|批量插入参数上限|变量太多/.test(q))))
   return 'tools/sqlite-bind-parameter-batch-plan';
  if(q.length<=200){
   if((/\b(?:limited edition|art print edition)\b/.test(q)&&/\b(?:numbering slips?|numbers? pdf|numbered slips?)\b/.test(q))||
      /限量版(?:画)?编号(?:签|打印| *pdf)/.test(q))
    return 'tools/edition-number-slips';
   if(/\b(?:odt|ods|odp|odf|opendocument)\b/.test(q)&&/\bmimetype\b/.test(q)&&
      /\b(?:first|stored|compressed|uncompressed|extra field)\b|首个|压缩|首项/.test(q)&&!/\bepub\b/.test(q))
    return 'tools/odf-first-mimetype-zip-member-readback';
   if(/\b29 97\b/.test(q)&&/\b(?:drop frame|df)\b|丢帧|掉帧/.test(q)&&
      /\b(?:timecode|time code|frames|skipped labels?)\b|时间码|跳号/.test(q)&&
      !/\b(?:non ?drop|ndf|59 94|ttml)\b|非丢帧|非掉帧/.test(q))
    return 'tools/drop-frame-slate';
   if(/\bvfx\b/.test(q)&&/\b(?:shot handles?|handle frames?|short handles?)\b|镜头余量/.test(q))
    return 'tools/shot-handle-pull';
  }
  if(q.length<=200){
   if(/\bopenapi\b/.test(q)&&/\b(?:callbacks?|webhooks?)\b|回调/.test(q)&&
      /\boperation ?ids?\b|操作 *id\b/.test(q))
    return 'tools/openapi-operation-id-uniqueness-review';
   if(/\b(?:child sitemaps?|sitemap xml gz)\b|子站点地图/.test(q)&&
      /\b(?:duplicates?|repeated|missing)\b|重复|缺失/.test(q))
    return 'tools/sitemap-child-url-coverage-review';
   if(/\b(?:openexr|exr)\b/.test(q)&&
      /\b(?:pixel ?aspect ?ratio|data ?window|display ?window|overscan)\b|像素宽高比|数据窗口|显示窗口/.test(q))
    return 'tools/openexr-display-data-window-check';
   if(/\bpodcast\b|播客/.test(q)&&/\b(?:enclosures?|audio (?:urls?|links?))\b|音频(?:网址|链接|地址)/.test(q)&&
      /\b(?:query (?:strings?|variants?|parameters?)|signed)\b|查询参数|签名/.test(q))
    return 'tools/podcast-rss-duplicate-enclosure-urls';
   // Error terms must identify both the format and the check.
   if(/\b(?:jcard|vcardarray|rdap)\b/.test(q)){
    if(/\bversion\b|版本/.test(q)&&/\b(?:first|order|duplicate|repeated)\b|顺序|重复|首行/.test(q))
     return 'tools/jcard-version-first-property-review';
    if(/\bgroup\b|分组/.test(q)&&/\b(?:parameter|prefix|uppercase|lowercase)\b|参数|前缀|大小写/.test(q))
     return 'tools/jcard-property-group-placement-review';
   }
   if(/\bjson ?schema\b/.test(q)&&/\badditional ?properties\b|额外(?:字段|属性)/.test(q)&&
      !/\b(?:unevaluatedproperties|patternproperties)\b/.test(q))
    return 'tools/json-schema-no-additional-property-review';
   if(/\bnfk?[cd]\b/.test(q)&&/\b(?:concat(?:enat(?:e|ion|ing|ed))?|joining|joined)\b|拼接/.test(q))
    return 'tools/unicode-normalized-concatenation-seam';
   if(/\btoml\b/.test(q)&&/\b(?:backslash|invalid escape|unknown escape)\b|反斜杠|无效转义/.test(q)&&
      !/\b(?:multiline|multi line)\b|多行/.test(q))
    return 'tools/toml-single-line-string-escape-readback';
   if(/\b(?:odt|ods|odp|odf|opendocument)\b/.test(q)&&/\b(?:encrypted|ciphertext)\b|加密|密文/.test(q)&&
      /\b(?:size|bytes|length)\b|大小|长度/.test(q))
    return 'tools/odf-encrypted-entry-size-metadata-review';
   if(/\b(?:xlsx|openpyxl|excel)\b/.test(q)&&/\bshared ?strings?\b|共享字符串/.test(q)&&
      /\b(?:index|indexerror|count|uniquecount|bounds)\b|索引|越界|数量/.test(q))
    return 'tools/xlsx-shared-string-index-bounds';
   // Match the multi-method warning without routing every OpenAPI query here.
   if(/\boperation ?ids?\b|操作 *id\b/.test(q)&&
      /\b(?:duplicat(?:e|ed)|repeated|must be unique|not unique)\b|重复|必须唯一/.test(q))
    return 'tools/openapi-operation-id-uniqueness-review';
   if(/\bopenapi\b/.test(q)&&/\bpaths?\b|路径/.test(q)&&
      /\bdiffer only by (?:placeholder|parameter) names?\b|仅参数名不同/.test(q))
    return 'tools/openapi-equivalent-path-template-review';
   if(/\bjson schema\b/.test(q)&&/\brequired\b|必填/.test(q)&&/\b(?:null|zero|false)\b/.test(q)&&
      !/\b(?:dependentrequired|nullable|additionalproperties)\b/.test(q))
    return 'tools/json-schema-required-presence-review';
   if(/\bnfk?[cd]\b/.test(q)&&/\bkeys?\b|键/.test(q)&&/\b(?:duplicate|collisions?)\b|冲突|重复/.test(q))
    return 'tools/unicode-normalized-key-collision-review';
   if(/\bodoo\b/.test(q)&&/\bexternal ids?\b|外部 *id\b/.test(q)&&
      /\b(?:duplicate|ambiguous|model mismatch)\b|重复|模型不匹配/.test(q))
    return 'tools/odoo-external-id-model-scope-review';
   if(/\b(?:1008813135|1008821359|1986359923|1702391919|invalid sfntversion|failed to decode downloaded font)\b|下载的字体解码失败/.test(q)||
      /\bwoff2\b/.test(q)&&/\b(?:html|javascript|ots parsing error|invalid signature|git lfs|lfs pointer)\b|签名错误|解码失败/.test(q))
    return 'tools/woff2-header-length-readback';
   if(/\bwoff2\b/.test(q)&&/\b(?:totalcompressedsize|truncated|length mismatch|incomplete download)\b|下载不完整|声明长度/.test(q))
    return 'tools/woff2-header-length-readback';
   if((/\bfsselection\b/.test(q)&&/\bmacstyle\b/.test(q))||/字体(?:粗体|斜体)标志不一致/.test(q))
    return 'tools/opentype-style-flag-agreement-review';
  }
  // Workbook structure, not a generic openpyxl or spreadsheet query.
  if(q.length<=200&&(
     (/\bopenpyxl\b/.test(q)&&(/\b(?:calculate dimension|reset dimensions)\b/.test(q)||
      (/\bread only\b|只读/.test(q)&&/\b(?:missing|skipped|truncated) (?:rows?|cells?|columns?)\b|缺行|漏行|漏列|漏值/.test(q))))||
     (/\b(?:xlsx|excel|openpyxl)\b/.test(q)&&/\bonly reads (?:the )?(?:first cell|a1)\b|工作表维度不正确|只能读到\s*a1\b/.test(q))))
   return 'tools/xlsx-sheet-dimension-bounds-review';
  if(q.length<=200){
   if(/\busps\b|美国邮政/.test(q)&&/\bpost ?cards?\b|明信片/.test(q)&&
      /\b(?:thickness|mils?|size|dimensions?|mm|stock|aspect ratio)\b|厚度|尺寸|长宽比/.test(q)&&
      !/\b(?:postage|stamp|rates?|eddm)\b|邮资|邮票/.test(q))
    return 'tools/usps-postcard-dimension-screen';
   if(!/\b(?:payouts?|paypal|shopify|refunds?|api|webhooks?)\b|退款|打款/.test(q)&&
      ((/\bstripe\b/.test(q)&&/\b(?:tiered pricing|pricing tiers?|volume pricing|graduated pricing|tier boundaries|tier boundary)\b|阶梯计价|阶梯定价|累进计价/.test(q))||
       (/\bvolume\b/.test(q)&&/\bgraduated\b/.test(q)&&/\b(?:pricing|tiers?|billing)\b/.test(q))))
    return 'tools/stripe-volume-graduated-tier-comparison';
   if(/\bstripe\b/.test(q)&&!/\b(?:shopify|paypal)\b/.test(q)){
    const payout=/\bpayouts?\b|打款|提现/.test(q);
    const instant=/\binstant\b|即时|实时/.test(q);
    // Only the itemized report check requires an automatic payout.
    if(payout&&!instant&&/\b(?:huf|twd)\b|福林|台币/.test(q)&&
       /\b(?:manual|remainder|divisible|fractional|whole units?)\b|手动|零头|整除/.test(q)&&
       !/\bautomatic\b|自动/.test(q))
     return 'tools/stripe-manual-payout-remainder';
    if((payout&&/\bpaid\b|已支付|已打款/.test(q)&&/\bfailed\b|失败/.test(q))||
       ((payout||/预计到账/.test(q))&&/\barrival date\b|到账日期/.test(q)&&/\b(?:changed|moved|changes?)\b|变了|变化|变更/.test(q)))
     return 'tools/stripe-payout-status-snapshot-review';
    if(payout&&!instant&&!/\bmanual\b|手动/.test(q)&&
       /\b(?:itemized|report|csv|balance transaction id)\b|明细|余额交易/.test(q)&&
       /\b(?:missing|duplicates?|repeated|absent|unassigned)\b|找不到|重复|缺失|未分配/.test(q))
     return 'tools/stripe-payout-report-scope-check';
   }
   if(/\bifc\b/.test(q)&&/\b(?:global ?ids?|guids?)\b/.test(q)&&
      /\b(?:duplicates?|changed|changes|revisions?|churn)\b|重复|变了|变更|变化/.test(q))
    return 'tools/ifc-revision-globalid-inventory-review';
   if(/\bdfxp\b/.test(q)&&/\b(?:frameratemultiplier|1000 1001)\b|帧率倍率/.test(q)&&
      !/\b(?:convert|srt|webvtt|vtt|smpte)\b|转换|转格式/.test(q))
    return 'tools/ttml-media-frame-multiplier-readback';
   if(/\bpng\b/.test(q)&&/\bgam{1,2}a\b|伽马/.test(q)&&/\b(?:45455|hex|bytes?)\b|字节/.test(q)&&
      !/\b(?:srgb|iccp|crc|precedence)\b|优先级/.test(q))
    return 'tools/png-gama-fixed-point-readback';
   if(/\bsoa\b/.test(q)&&/\bserial\b|序列号/.test(q)&&
      /\b(?:half space|rollover|wraparound|undefined|rfc 1982)\b|半空间|回绕|未定义/.test(q))
    return 'tools/dns-soa-serial-rollover-order';
  }
  // Clip continuity is checked inside one SMIL member; totals come from OPF metadata.
  if(q.length<=200&&/\b(?:epub3?|smil|media overlays?)\b|电子书|媒体叠加/.test(q)&&
     !/\b(?:svg|animation|convert|mp4|subtitles?)\b|动画|转换|字幕/.test(q)){
   if((/\b(?:read aloud|read along|narration|audio|media overlays?)\b|朗读|跟读/.test(q)&&
       /\b(?:skips?|repeats?|missing|repeated) (?:a )?(?:words?|speech|sounds?)\b|漏字|跳字|重复词语|重复字/.test(q))||
      /\bclip ?(?:begin|end)\b|片段衔接/.test(q)||
      (/\b(?:smil|audio|read aloud|media overlays?)\b|音频|朗读/.test(q)&&
       /\b(?:gaps?|overlaps?|overlapping|continuity)\b|重叠|间隙|结束时间/.test(q)))
    return 'tools/epub-smil-audio-clip-continuity-review';
   if(/\b(?:media duration|(?:total|sum) (?:of )?durations?|duration (?:sum|total))\b|总时长|时长合计/.test(q))
    return 'tools/epub-overlay-duration-total-tieout';
  }
  if(q.length<=200&&/\b(?:ttml2?|ttp (?:framerate(?:multiplier)?|tickrate|subframerate))\b/.test(q)&&
     !/\b(?:smpte|srt|webvtt|vtt|drop frame|clock timebase)\b|丢帧|转格式/.test(q)){
   // A declared tick rate overrides the fallback based on the frame rate.
   if(/\b(?:ticks?|tickrate|subframerate|sub frame rate)\b|滴答|时基单位/.test(q))
    return 'tools/ttml-media-tick-cue-readback';
   if(/\b(?:frame ?rate(?: ?multiplier)?|fps|1000 1001|23 976|29 97|begin end frames?|frame pairs?|frames? to seconds)\b|帧率|帧速率|起止帧|段落帧时间/.test(q))
    return 'tools/ttml-media-frame-multiplier-readback';
  }
  if(q.length<=200&&/\b(?:srt|vtt|webvtt|subtitles?|captions?|cues?)\b|字幕/.test(q)&&
     /\b(?:round(?:ing|ed)?|ties? to even|half even)\b|舍入|四舍五入/.test(q)&&
     /\b(?:milli(?:second)?s?|microseconds?|ms|zero (?:length|duration)|collapse[sd]?)\b|毫秒|微秒|零时长/.test(q))
   return 'tools/subtitle-millisecond-rounding-collapse-review';
  if(vttArrow(q))return 'tools/webvtt-cue-payload-arrow-review';
  const parquet=parquetTask(q);
  if(parquet)return 'tools/parquet-'+parquet;
  if(q.length<=240){
   if(/\bplaceholder\b|占位(?:符|文本|文字)|输入框提示文字/.test(q)&&
      /\b(?:contrast|opacity|rgba|alpha|faded|too (?:light|faint)|wcag|4 5 1|gr[ae]y on white)\b|对比度|透明度|太[浅淡]|不达标|白底灰色/.test(q)&&
      !/\b(?:image|skeleton|disabled|gradient)\b|图片|骨架屏|禁用|渐变/.test(q))
    return 'tools/wcag-placeholder-alpha-contrast-readback';
   if(/\bwcag\b/.test(q)&&/\b(?:large text|text size|font size|14pt bold)\b|大号文字|字号|粗体/.test(q)&&
      !/\b(?:target|spacing|placeholder|opacity|aaa)\b|触控|间距|占位|透明/.test(q))
    return 'tools/wcag-text-contrast-size-threshold';
   if(/\b(?:webvtt|vtt)\b/.test(q)&&/\b(?:duplicate|repeated) (?:cue )?(?:ids?|identifiers?)\b/.test(q))
    return 'tools/webvtt-cue-identifier-uniqueness-review';
  }
  if(lineCrossing(q))return 'tools/geojson-antimeridian-line-jump-check';
  if(chapterReadback(q))return 'tools/ffprobe-chapter-boundary-audit';
  if(duckCsvLoss(q))return 'tools/duckdb-csv-bom-quoted-prefix-review';
  if(importFixtures(q)||changedNote(q))return 'tools/csv-multiline-field-roundtrip-review';
  if(windowsZip(q))return 'tools/zip-delivery-case-collision-review';
  if(mixedIdml(q))return 'tools/idml-document-page-size-review';
  if(pipePosition(q))return 'tools/csv-record-physical-line-locator';
  if(pipeHeader(q))return 'tools/csv-import-header-collision-review';
  if(srtByteIssue(q))return 'caption-preflight/utf8';
  if(offlineCueLookup(q)||cueLookup(q))return 'tools/webvtt-cue-identifier-uniqueness-review';
  if(q.length<=180&&vttFormat(q)&&invalidCueTimes(q))return 'tools/webvtt-cue-time-order-review';
  if(readingBudget(q)||portraitCue(q)||cueCeiling(q)||sameStart(q)||invalidCue(q)||pastVideo(q)||cueBoundary(q))return 'caption-preflight';
  if(redirectCounts(q)||redirectSheet(q))return 'redirect-desk';
  if(redirectChoices(q))return 'redirect-desk/signoff';
  if(paperPixels(q))return 'print-size-check';
  if(!q||q.length>360)return '';
  if((/\b(?:glb|gltf)\b/.test(q)&&/\b(?:extensionsrequired|required extensions?)\b|必需扩展|必选扩展/.test(q))||
     (/\b(?:khr draco mesh compression|(?:ext|khr) meshopt compression|khr texture basisu)\b/.test(q)&&
      /\b(?:unsupported|not supported|required)\b|不支持|必需/.test(q)))
   return 'tools/gltf-required-extension-receiver-check';
  if(/\breadr name repair unique\b/.test(q)||
     (/\b(?:readr|power query)\b/.test(q)&&
      /\b(?:duplicate|renamed) (?:column names?|headers?)\b|重复(?:列名|表头)|(?:列名|表头)(?:重复|自动改名)/.test(q)))
   return 'tools/csv-import-header-collision-review';
  if(/\b(?:no dracoloader instance provided|set(?:meshoptdecoder|ktx2loader) must be called)\b/.test(q)||
     (/\b(?:glb|gltf|gltfloader)\b/.test(q)&&/\b(?:dracoloader|meshoptdecoder|ktx2loader)\b/.test(q)&&/报错|缺少|没有设置|未配置/.test(q))||
     (/\bkhr meshopt compression\b/.test(q)&&/\bext meshopt compression\b/.test(q)))
   return 'tools/gltf-required-extension-receiver-check';
  if(placementAngle(q))return 'tools/pcb-placement-coordinate-readback';
  if(csvWriterBreak(q))return 'tools/csv-logical-record-width-review';
  if(/\b(?:woo|woocommerce)\b/.test(q)&&/\bvariations?\b|变体/.test(q)&&
     /\b(?:parents?|orphans?|orphaned)\b|父商品|父产品|孤立/.test(q)&&/\b(?:csv|import(?:ing|ed|s)?)\b|导入/.test(q))
   return 'tools/woo-csv-variation-parent-preflight';
  if(/\b(?:gettext|mo file|gnu mo|mo 文件)\b/.test(q)){
   if(/\b(?:descriptor|hash|translation|original) tables?\b|\btable (?:bounds|overlap|offsets?)\b|描述符表|哈希表|表越界/.test(q))
    return 'tools/gettext-mo-table-bounds-review';
   if(/\b(?:magic (?:bytes|number|signature)|endianness|endian|byte order|mo revision|de 12 04 95|95 04 12 de)\b|字节序|大小端|魔数/.test(q))
    return 'tools/gettext-mo-byte-order-revision';
  }
  if(/\bpdf\b/.test(q)&&/\bprev\b/.test(q)&&/\b(?:xref|chain|loop|cycle|pointer|offsets?)\b|交叉引用|循环|偏移/.test(q))
   return 'tools/pdf-prev-xref-chain-review';
  if(/\bepub\b/.test(q)&&/\b(?:spine|itemref)\b/.test(q)&&/\b(?:rendition layout|layout overrides?|pre paginated)\b|版式覆盖|固定版式/.test(q))
   return 'tools/epub-spine-layout-override-review';
  if(/\bass\b/.test(q)&&/\b(?:fonts?|typeface)\b|字体/.test(q)&&/\b(?:families|family|inventory|handoff)\b|字体族|字体清单/.test(q))
   return 'tools/ass-style-font-family-handoff';
  if(/\bzip\b/.test(q)&&/\b(?:0x7075|namecrc32|unicode path)\b/.test(q)&&/\b(?:crc|crc32|namecrc32|checksum)\b|校验/.test(q))
   return 'tools/zip-unicode-path-name-crc-review';
  if(splitSubtitle(q))return 'caption-preflight';
  if(incompleteJsonLines(q))return 'tools/bigquery-ndjson-physical-record-review';
  if(stacDateline(q))return 'tools/geojson-antimeridian-bbox-readback';
  const csv=importSymptom(q);
  if(csv)return 'tools/'+csv;
  if(/\b(?:pdf|pdfinfo)\b/.test(q)&&/\bbleed(?:box)?\b|出血/.test(q)&&
     /(?:\b|\d)(?:mm|pt|millimet(?:er|re)s?|points?)\b|毫米/.test(q)&&
     !/\b(?:proof|compare|preset|a2)\b|样稿|对比|预设/.test(q))
   return 'tools/pdf-production-box-audit';
  if(/\bjson\b/.test(q)&&!/\b(?:decimal|float|exponent|schema)\b|小数|浮点|指数/.test(q)&&
     (/\b900719925474099[123]\b/.test(q)||
      (/\b(?:integers?|bigint|int64|long ids?|(?:big|large|long) numbers?)\b|大整数|长整型|长数字|长编号/.test(q)&&
       /\b(?:round(?:ed|ing|s)?|chang(?:e|ed|es|ing)|precision|unsafe|truncated|loss|loses?)\b|精度|舍入|丢失|变化/.test(q))))
   return 'tools/json-binary64-integer-precision-review';
  if(/\b(?:excel|xlsx)\b/.test(q)&&/\bserials?\b|序号|序列号/.test(q)&&
     /\b(?:1900|1904|epoch|date system|same date)\b|日期系统|日期不变/.test(q))
   return 'tools/excel-date-system-serial-readback';
  if(/\bcsv\b/.test(q)&&/\b(?:mappings?|mapped)\b|映射/.test(q)&&
     /\b(?:same (?:target|destination)|repeated target|ambiguous|missing (?:source|target)|duplicate (?:headers?|headings?|target))\b|同一目标|目标重复|表头重复|重复表头|缺少源列/.test(q))
   return 'tools/csv-saved-mapping-header-review';
  if(/\bgeojson\b/.test(q)&&/\b(?:bbox|bounding box)\b|边界框/.test(q)&&
     /\b(?:scientific notation|exponent(?:ial)? notation)\b|科学计数法|指数表示/.test(q))
   return 'tools/geojson-antimeridian-bbox-readback';
  if(/\b(?:bbox|bounding box)\b|边界框/.test(q)&&
     /\b(?:antimeridian|date ?line)\b|日界线|日期变更线/.test(q)&&
     /\b(?:split|splitting|divide)\b|拆分|拆成|分割/.test(q))
   return 'tools/geojson-antimeridian-bbox-readback';
  if(/\bsrt\b|字幕/.test(q)&&
     /\b(?:blink(?:s|ing)?|flicker(?:s|ing)?|touching cues|short (?:cue )?gaps?)\b|闪烁|短间隙|毫秒间隙/.test(q))
   return 'caption-preflight';
  return '';
 }
 // EPUBCheck compares one interval (008/009) or the package sum (016).
 function overlayDiagnostic(q){
  if(q.length>200||/\b(?:svg|animation|medical|video|mp4|convert|css)\b|视频|动画|转换/.test(q))return '';
  const context=/\b(?:epub(?:check|3)?|smil|media overlays?|clipbegin|clipend)\b|电子书|媒体叠加/.test(q);
  const code=/\bmed ?(008|009|016)\b/.exec(q);
  if(code&&(context||/^(?:error )?med ?\d{3}$/.test(q)))return code[1]==='016'?'total':'clip';
  if(context&&(/\bclipbegin\b/.test(q)&&/\bclipend\b/.test(q)&&/\b(?:after|before|equal|equals|same)\b/.test(q)||
     /\b(?:zero (?:length|duration) clip|reversed clip times?)\b|结束时间早于开始时间|片段零时长|片段时间倒置/.test(q)))return 'clip';
  return '';
 }
 const epubEncoding=q=>/\bmeta element in encoding declaration state\b/.test(q)||
  /\b(?:epub(?:check)?|xhtml|rsc ?005)\b|电子书/.test(q)&&
  (/\b(?:meta|http equiv)\b|元标签/.test(q)&&/\b(?:charset|encoding|utf 8|content type)\b|编码声明|字符集/.test(q)||
   /\btext html charset utf 8\b/.test(q));
 const guideMatches=[
  ['/collections/print/epub-primary-reading-order.html#med-009',
   'EPUBCheck MED-008 and MED-009: compare four SMIL clips','EPUBCheck MED-008 和 MED-009：对照四本示例书的音频时间（英文）',
   [],q=>overlayDiagnostic(q)==='clip'],
  ...handoffExamples.map(([slug,anchor,en,zh,match,guide])=>[(guide||'/tools/'+slug+'/')+'#'+anchor,en,zh,[],q=>q.length<=200&&match(q)]),
  ['/collections/print/epub-container-and-isbn-handoff.html#rsc-001-case',
   'EPUBCheck RSC-001: check a missing chapter for a ZIP path case mismatch','EPUBCheck RSC-001：核对章节路径大小写（英文）',
   [],q=>/\brsc ?001\b/.test(q)||/\bepub(?:check)?\b|电子书/.test(q)&&/\b(?:file|chapter|path|zip)\b|章节|路径|文件/.test(q)&&/\b(?:case mismatch|case sensitive|filename case|path case|file not found)\b|大小写|找不到文件/.test(q)],
  ['/collections/print/epub-container-and-isbn-handoff.html#rsc-005-meta',
   'EPUBCheck RSC-005: compare the XHTML encoding declaration before and after repair','EPUBCheck RSC-005：对照 XHTML 编码声明修复前后的电子书（英文）',
   [],epubEncoding],
  ['/collections/print/epub-container-and-isbn-handoff.html#xml-characters',
   'EPUBCheck RSC-016: locate forbidden XML characters','EPUBCheck RSC-016：定位非法 XML 字符（英文）',
   [],q=>/\brsc ?016\b/.test(q)||/\bepub(?:check)?\b/.test(q)&&/\b(?:forbidden|invalid) xml characters?\b|非法字符|无效字符/.test(q)],
  ['/collections/print/epub-container-and-isbn-handoff.html#navigation-broken-heading',
   'EPUBCheck RSC-012: check a TOC target against its chapter heading','EPUBCheck RSC-012：核对目录链接与章节标题（英文）',
   [],q=>/\brsc ?012\b/.test(q)&&/\b(?:toc|nav|table of contents)\b|目录/.test(q)],
  ['/collections/media/podcast-migration-missing-episode.html#audio-recheck',
   'Podcast migration: compare duplicate enclosure URLs before and after repair','播客迁移：对照修复前后的重复音频网址（英文）',
   [],q=>/\b(?:podcasts?|rss)\b|播客/.test(q)&&/\b(?:duplicate|same|repeated|reused)\b|重复|相同|复用/.test(q)&&
     /\b(?:enclosures?|audio urls?|audio links?|audio file)\b|音频(?:地址|链接|网址)/.test(q)],
  ["/redirect-desk/sku-audit-guide.html#destination-case-policy", "Compare case-sensitive SKU matching with a NOCASE destination", "核对大小写不同的 SKU 会不会被合并（英文）", ["sku case sensitive", "case insensitive sku", "sku case collision", "sku 大小写冲突", "sku 区分大小写"]],
  ["/collections/media/adr-point-label-handoff.html", "Import three ADR cue points and a line entry into Audacity", "在 Audacity 导入三个 ADR 提示点和一句台词的起点（英文）", ["adr point labels", "adr cue points", "audacity adr markers", "adr 提示点", "audacity 配音标记"]],
  ["/collections/media/pcm-storage-width.html", "Compare packed 24-bit WAV with 32-bit storage", "比较 24 位 WAV 紧凑存储与 32 位容器的体积（英文）", ["packed 24 bit wav", "24 bit wav file size", "24 bit wav in 32 bit", "24 位 wav 文件大小", "24 位音频 32 位容器"]],
  ["/receipt-gap-review/month-end-receipt-exercise.html#instructor-debrief", "Try a ten-minute missing receipt exercise with an answer key", "练习月末缺失收据对账并核对参考答案（英文）", ["missing receipt exercise", "receipt reconciliation exercise", "bookkeeping receipt worksheet with answers", "缺失收据练习", "收据对账练习"]],
  ["/collections/commerce/merchant-package-and-offer-readback.html#rate-fields", "Check Merchant Center package dimensions and shipping weight together", "核对 Merchant Center 包裹长宽高与运输重量（英文）", ["merchant center shipping dimensions", "merchant shipping weight mismatch", "merchant center mixed units", "商品运费尺寸单位混用", "商品运输重量不符"]],
  ["/invitations/npm-package-file-handoff.html#worksheet", "Check missing files in a published npm tarball", "排查 npm 发布包里缺失的文件（英文）", ["npm package missing files", "npm tarball missing files", "file missing from npm package", "npm 发布包缺文件", "npm 打包后文件丢失"]],
  ["/collections/commerce/shopify-sales-payout-bank-check.html#fictional-payout", "Trace a Shopify deposit that matches despite two wrong rows", "排查 Shopify 到账总额正确但两行差异互抵（英文）", ["shopify payout matches but", "shopify sales vs bank deposit", "shopify payout offsetting differences", "shopify 到账金额对不上", "shopify 销售额和银行到账"]],
  ['/tools/ffprobe-chapter-boundary-audit/#m4b-readback-example',
   'Compare detached chapter metadata with the final M4B audiobook','对照有声书章节元数据与最终 M4B 文件（英文）',[],chapterReadback],
  ['/collections/commerce/spreadsheet-export-readback.html#duckdb-csv-bom',
   'Reproduce a DuckDB CSV import returning zero rows with a UTF-8 BOM','复现带 BOM 的 CSV 在 DuckDB 导入后返回零行（英文）',[],duckCsvLoss],
  ['/collections/commerce/spreadsheet-export-readback.html#csv-parser-fixtures',
   'Download CSV parser fixtures and expected rows','下载 CSV 导入测试文件和预期行数据（英文）',[],importFixtures],
  ['/tools/csv-multiline-field-roundtrip-review/#mixed-separators',
   'Compare multiline notes across CSV, TSV and pipe exports','核对 CSV、TSV 和竖线分隔文件中的多行备注（英文）',[],changedNote],
  ['/tools/zip-delivery-case-collision-review/#windows-zip-names',
   'Check ZIP entries for reserved Windows names','检查 ZIP 里的 Windows 保留名称（英文）',[],windowsZip],
  ['/caption-preflight/checklist-sample.html#cps-character-budget',
   'Check how much text fits a 600 ms SRT cue at 16 CPS','计算 600 毫秒的字幕按每秒 16 字符能放多少字（英文）',[],readingBudget],
  ['/caption-preflight/checklist-sample.html#burned-in-shorts',
   'Preview an SRT cue against bottom and right controls in 9:16','预览 9:16 竖屏字幕是否被底部或右侧控件遮挡（英文）',[],portraitCue],
  ['/caption-preflight/srt-upload-troubleshooting.html#reversed-srt-time',
   'Check two SRT cues that start together after MKV extraction','排查 MKV 导出后两条 SRT 字幕同时开始（英文）',[],sameStart],
  ['/caption-preflight/?example=duration-errors#results',
   'Try an SRT with equal times and a cue ending 100 ms early','试查零时长和结束早于开始 100 毫秒的字幕（英文）',[],invalidCue],
  ['/caption-preflight/checklist-sample.html#ffprobe-srt-duration',
   'Compare the last subtitle with the video duration from ffprobe','用 ffprobe 核对最后一条字幕是否超出成片时长（英文）',[],pastVideo],
  ['/caption-preflight/?example=long-cue#results',
   'Run a 7-second subtitle limit against 7,000 and 7,001 ms cues','试用 7 秒上限检查 7,000 和 7,001 毫秒的字幕（英文）',[],cueBoundary],
  ['/caption-preflight/#maximum-duration',
   'Check maximum subtitle duration: 7,000 vs 7,001 ms','核对字幕最长显示时长：7,000 与 7,001 毫秒（英文）',[],cueCeiling],
  ['/redirect-desk/check.html#local-redirect-summary','Check a redirect CSV in CI without logging URLs','在持续集成中检查重定向表，不记录网址（英文）',[],redirectCounts],
  ['/redirect-desk/check.html#paste-csv','Check Shopify redirect loops from Excel or Google Sheets','粘贴 Excel 或 Google 表格，检查 Shopify 跳转循环（英文）',[],redirectSheet],
  ['/redirect-desk/signoff/#run-title',
   'Paste spreadsheet rows and flag competing Shopify redirect targets','粘贴表格，找出 Shopify 同一旧网址的多个跳转目标（英文）',[],redirectChoices],
  ['/print-size-check/#pixel-target',
   'Calculate minimum pixels for a paper size and PPI','按纸张尺寸和 PPI 计算最低像素要求（英文）',[],paperPixels],
  ['/redirect-desk/check.html#shared-help',
   'Review many old paths pointing to one Shopify destination','核对多个旧网址指向同一 Shopify 目标（英文）',
   [],q=>/\bredirects?\b|跳转|重定向/.test(q)&&
      /\b(?:many|multiple|all|shared|several)\b|多个|全部|批量/.test(q)&&
      /\b(?:home ?page|(?:one|same|shared) (?:target|destination|url|page))\b|首页|同一目标|同一页面/.test(q)],

  ['/collections/commerce/csv-duplicate-header-case.html#sqlite-shell-order',
   'See why SQLite .import can swap values even with matching headers','查看 SQLite .import 表头匹配却错列的原因（英文）',
   [],q=>sqliteImportTask(q)==='order'],
  ['/collections/commerce/csv-duplicate-header-case.html#sqlite-metadata',
   'Copy column names from SQLite or Datasette as JSON','从 SQLite 或 Datasette 导出列名 JSON（英文）',
   [],q=>sqliteImportTask(q)==='metadata'],
  ['/collections/commerce/csv-blank-records-pandas.html#pandas-eof-engines',
   'Find an unclosed CSV quote: pandas row 2, physical line 5','定位 CSV 未闭合引号：pandas 报第 2 行，引号在物理第 5 行（英文）',[],pandasEof],
  ['/tools/csv-record-physical-line-locator/#go-csv-field-count',
   'Locate a Go CSV field-count error in the source file','定位 Go CSV 字段数报错的原始行（英文）',[],goCsvWidth],
  ['/caption-preflight/utf8/#invalid-byte',
   'Find the line and byte offset of an SRT decoding failure','定位 SRT 解码错误的行号与字节偏移（英文）',[],srtByteIssue],
  ['/caption-preflight/webvtt-for-html-video.html#find-all-cue-matches',
   'Run WebVTT Lab offline and find every matching cue ID','用 WebVTT Lab 离线查找所有同编号字幕（英文）',[],offlineCueLookup],
  ['/collections/commerce/csv-blank-records-pandas.html#fastcsv-line-numbers',
   'Reproduce a FastCSV field-count error in Java','用 Java 复现 FastCSV 字段数报错（英文）',
   [],fastCsvPosition],
  ['/collections/commerce/csv-blank-records-pandas.html#source-field-counts',
   'Compare reported CSV line numbers with the original records','核对 CSV 报错行号和原始记录（英文）',
   [],q=>!pandasEof(q)&&!goCsvWidth(q)&&!fastCsvPosition(q)&&importSymptom(q)==='csv-record-physical-line-locator'],
  ['/collections/commerce/csv-blank-records-pandas.html#quoted-header-separator',
   'Check separators inside a quoted multiline CSV header','排查 CSV 跨行表头里的分隔符误判（英文）',[],quotedSeparator],
  ['/collections/commerce/csv-blank-records-pandas.html#missing-final-field',
   'Check the separator and distinguish a missing field from an empty one','核对分隔符，区分缺列与空字段（英文）',
   [],q=>!quotedSeparator(q)&&importSymptom(q)==='csv-logical-record-width-review'],
  ['/tools/csv-bank-date-order-preflight/#impossible-date-evidence',
   'Check an impossible date against a valid control','用有效日期对照无效日期（英文）',
   [],q=>importSymptom(q)==='csv-bank-date-order-preflight'],
  ['/collections/commerce/csv-duplicate-header-case.html#pandas-literal-tsv-header',
   'Check whether pandas converted distinct TSV headings into duplicates','排查 pandas 将不同 TSV 表头读成重复列名（英文）',
   [],q=>/\bpandas\b/.test(q)&&/\b(?:tsv|tab separated)\b/.test(q)&&/\b(?:headers?|headings?|column names?)\b|表头|列名/.test(q)&&
     (/\bkeep default na\b/.test(q)||(/\b(?:na|null|leading zero\w*|001)\b/.test(q)&&
      /\b(?:duplicate\w*|convert\w*|coerc\w*|missing|become\w*|infer\w*)\b|重复|变成|转成|推断/.test(q)))],
  ['/collections/print/pdf-column-reading-order-proof.html#invoice-amount-readback',
   'Find wrong invoice line amounts even when the totals match','发票总额相同也要核对明细金额（英文）',
   [],q=>!/\b(?:does not|doesn t|do not|don t|not)\s+(?:match|equal)\b|不一致|不相等/.test(q)&&
     /\binvoices?\b|发票/.test(q)&&/\btotal(?:s| amount)? (?:still |both )?(?:match\w*|agree\w*|equal\w*|is the same)\b|总(?:额|金额)(?:相同|一致|相等)/.test(q)&&
     /\b(?:line|row) amounts?\b|明细金额|行金额/.test(q)&&/\b(?:wrong|incorrect|mismatch\w*|off)\b|错误|错了|对不上/.test(q)],
  ['/collections/print/pdf-text-extraction-proof.html#pdf-filename-row-coverage',
   'Match PDF filenames to Excel rows and find missing or duplicate files','按文件名核对 PDF 转 Excel 的漏项和重复项（英文）',
   [],q=>/\bpdfs?\b/.test(q)&&(/\b(?:excel|xlsx|spreadsheets?)\b/.test(q)||/表格/.test(q))&&
     (/\b(?:file ?names?)\b/.test(q)&&/\b(?:match\w*|check\w*|compar\w*|reconcil\w*|missing|duplicate\w*)\b/.test(q)||
      /\b(?:missing|duplicate|repeated|omitted) (?:pdfs?|files?|rows?)\b/.test(q)||
      /漏(?:掉|了|了一个|了一些)?文件|漏(?:行|项)|缺(?:少)?文件|重复(?:文件|行)|文件名(?:不匹配|对不上)|(?:按|根据)文件名(?:核对|匹配)/.test(q))],
  ['/collections/commerce/spreadsheet-export-readback.html#csv-writer-bare-cr',
   'Test whether a CSV writer splits a multiline field into extra records','检查 CSV 写入时回车换行是否拆出多余记录（英文）',[],csvWriterBreak],
  ['/caption-preflight/worked-example.html#japanese-line-break',
   'Compare split and intact emoji in a two-line SRT cue','对照两行字幕中被拆开的表情符号与修正版（英文）',
   [],splitSubtitle],
  ['/caption-preflight/worked-example.html#srt-overlap-report-scope',
   'Find three overlapping SRT cues and export only those findings','筛选三条及以上同时显示的 SRT 字幕（英文）',
   ['three overlapping srt cues','three way srt overlap','three subtitles at once','overlapping subtitles at the same time','stacked srt cues','3 overlapping subtitles','三条字幕同时显示','三条字幕重叠','多条字幕同时出现','SRT 三条重叠']],
  ['/caption-preflight/worked-example.html#resolve-srt-blink',
   'Compare a 40 ms subtitle gap with touching cues and an overlap','比较 40 毫秒字幕间隙、首尾相接与重叠（英文）',
   ['srt short gap','srt short cue gap','srt 40 ms gap','srt 40ms gap','subtitles blink','subtitles flicker','subtitle flicker','resolve subtitles blinking','srt flicker','srt blinking','字幕闪烁','字幕短间隙','字幕间隔太短','字幕 40 毫秒间隙']],
  ['/caption-preflight/srt-upload-troubleshooting.html#thai-font-test',
   'Thai subtitles show boxes on TV: check the font before converting','泰文字幕显示方框：先核对播放器字体（英文）',
   ['thai subtitles show boxes','thai srt shows boxes','thai subtitles no glyph','no glyph thai subtitles','thai srt no glyph','泰文字幕显示方框','泰语字幕变成方块','泰文字幕缺字']],
  ['/caption-preflight/utf8/#thai-srt',
   'Preview Windows-874 Thai subtitles before converting to UTF-8','预览 Windows-874 泰文字幕并转为 UTF-8（英文）',
   ['windows 874 srt','windows 874 thai subtitles','cp874 srt','thai srt to utf 8','泰文字幕转 utf 8','windows 874 字幕','泰语字幕转码']],
  ['/caption-preflight/webvtt-for-html-video.html#literal-timing-arrow',
   'WebVTT: keep the timing arrow, escape the one in dialogue','WebVTT：保留时间轴箭头，转义对白中的箭头（英文）',[],vttArrow],
  ['/caption-preflight/webvtt-for-html-video.html#webvtt-italic-tags',
   'Why WebVTT shows literal tags instead of italics','检查 WebVTT 字幕为何显示斜体标签（英文）',
   ['subtitles show tags instead of italics','webvtt tags shown instead of formatting','webvtt italic tags','webvtt escaped italics','webvtt shows html tags','webvtt literal tags','字幕显示斜体标签','webvtt 标签显示在字幕里','webvtt 斜体标签','字幕显示 html 标签']],
  ['/caption-preflight/webvtt-for-html-video.html#literal-browser-test',
   'Compare missing WebVTT text and double-escaped captions in your browser','用浏览器核对 WebVTT 文字丢失或二次转义（英文）',
   ['webvtt text disappears','webvtt missing speaker name','webvtt double escaping','double escaped webvtt','webvtt empty cue text','webvtt 字幕文字丢失','webvtt 说话人消失','webvtt 二次转义']],
  ['/caption-preflight/checklist-sample.html#picture-cut-control',
   'Check an SRT cue that extends past the final video','核对字幕超出成片时长，以及只改画面切点的情况（英文）',
   ['srt cue ends after the video','srt cue ends after the final video','last srt cue ends after the video','srt cue exceeds video duration','srt cue outlasts the final video','srt 最后一条字幕超出视频时长','srt 字幕结束超出成片时长','只改画面切点 字幕时间码要改吗']],
  ['/print-size-check/asymmetric-bleed-guide.html#export-preset-zero-bleed',
   'Check whether a PDF export preset removed bleed','核对 PDF 导出预设是否丢掉出血（英文）',
   ['pdf export preset strips bleed','pdf export preset removes bleed','pdf export preset ignores document bleed','pdf 导出预设丢掉出血','pdf 导出预设忽略出血']],
  ['/print-size-check/asymmetric-bleed-guide.html#matching-zero-bleed',
   'Check the final bleed minimum when both PDFs have zero bleed','两份 PDF 都是零出血时，核对成品最低出血（英文）',
   ['both pdfs have zero bleed','both pdf exports have zero bleed','pdf zero bleed but no box changes','pdf 两份都是零出血','两份 pdf 都没有出血','pdf 出血为零但对比没有变化']],
  ['/print-size-check/asymmetric-bleed-guide.html#proof-final-pdf',
   'Compare trim and bleed between proof and final PDFs','对比 PDF 样稿和成品的裁切框与出血（英文）',
   [],q=>/\bpdfs?\b/.test(q)&&(
    (/\bproof\b/.test(q)&&/\b(?:final|press)\b/.test(q)&&/\b(?:trim|bleed)\b/.test(q))||
    (/样稿|打样/.test(q)&&/成品|终稿/.test(q)&&/裁切|出血/.test(q)))],
  ['/collections/commerce/soft-404-after-migration.html#redirect-inventory-acceptance',
   'Find approved URLs missing from both redirect maps','找出两份跳转表都遗漏的已批准网址（英文）',
   ['approved urls missing from both redirect maps','urls are missing from both redirect maps','url missing from both redirect maps','redirect missing from both exports','两份跳转表都漏了同一个网址','两份重定向表同时漏掉网址']],
  ['/collections/commerce/soft-404-after-migration.html#redirect-section-bookmark',
   'Verify whether a redirect preserves or loses a bookmarked section','核对重定向后是否保留原页面锚点（英文）',
   [],redirectBookmark],
  ['/collections/commerce/soft-404-after-migration.html#cloudflare-bulk-redirect-csv',
   'Check a Cloudflare Bulk Redirects CSV and its expected destinations','核对 Cloudflare 批量重定向 CSV 与预期落点（英文）',
   [],q=>/\bcloudflare\b/.test(q)&&/\bbulk redirects?\b|批量(?:重定向|跳转)/.test(q)&&
     /\bcsv\b|\bheaders?\b|表头|\b(?:preserve query string|target query)\b|查询参数/.test(q)],
  ['/collections/commerce/r-read-csv-duplicate-column-names.html#reproduce',
   'Reproduce how base R read.csv renames duplicate CSV headings','复现 R read.csv 如何重命名 CSV 重复列名（英文）',
   [],baseRHeaderRepair],
  ['/collections/commerce/csv-duplicate-header-case.html#papaparse-transform-header-suffix',
   'Reproduce a Papa Parse header suffix that overwrites a value','复现 Papa Parse 表头改名后覆盖原列值（英文）',
   [],papaHeaderCollision],
  ['/collections/commerce/csv-duplicate-header-case.html#tabularis-csv-suffix',
   'Find the duplicate heading created by a CSV import rename','定位 CSV 导入自动改名后产生的重复列名（英文）',
   [],(q,baseRSyntax)=>!baseRHeaderRepair(q,baseRSyntax)&&!papaHeaderCollision(q)&&/\bcsv\b/.test(q)&&(
     (/\btabularis\b/.test(q)&&/\bduplicate (?:column names?|headers?)\b|重复列|列名重复/.test(q))||
     (/\b(?:import\w*|preview)\b|导入|预览/.test(q)&&
      /\b(?:automatic(?:ally)? renam\w*|auto renam\w*|generated suffix\w*|existing suffix\w*)\b|自动(?:改名|重命名|加后缀)|生成(?:的)?后缀/.test(q)&&
      /\b(?:duplicate\w*|collis\w*)\b|重复|冲突/.test(q)&&/\b(?:columns?|headers?|headings?)\b|列名|表头|重复列/.test(q)))],
  ['/collections/commerce/supplier-statement-ap-exception-handoff.html#ambiguous-credit-reference',
   'Review two supplier credits that share one reference','核对共用一个参考号的两笔供应商贷项（英文）',
   ['two supplier credits share the same reference','two credit notes share the same reference','两笔供应商贷项共用一个参考号','两张贷项单参考号相同']],
  ['/collections/commerce/inventory-handoff.html#same-case-price-smaller-pack',
   'Compare cash needed when a supplier case gets smaller at the same price','核对箱价不变、装箱量减少后的整单采购金额（英文）',
   [],
   q=>/\b(?:case|carton|pack)\b|每箱|装箱/.test(q)&&/\b(?:smaller|fewer units|size decreased)\b|减少|变少/.test(q)&&
     /\b(?:same (?:case )?price|price stayed flat|price unchanged|unchanged case price)\b|箱价不变|箱价没变/.test(q)],
  ['/collections/commerce/stock-import-and-lot-delivery.html#item-master-key-and-unit',
   'Separate duplicate item keys from missing case conversion factors','区分重复物料键与缺失的箱装换算系数（英文）',
   [],
   q=>/\b(?:item master|item codes?|sku)\b|物料编码|物料主数据/.test(q)&&/\b(?:duplicate\w*|same|repeated)\b|重复|同一个/.test(q)&&
     /\b(?:unit|uom|pack|case) (?:conversion|factor)\b|单位换算|箱装换算/.test(q)],
  ['/collections/commerce/variant-media-and-catalog-prices.html#supplier-sku-child-probe',
   'Test whether the importer reads the XML SKU child or attribute','核对导入器读取 XML SKU 子元素还是属性（英文）',
   ['xml sku child or attribute','supplier xml sku child vs attribute','xml sku 子元素还是属性','供应商 xml sku 子元素和属性同名']],
  ['/redirect-desk/sample-review.html#review-scope',
   'Ask about a US$19 review of an existing Shopify redirect map','咨询现有 Shopify 跳转表的 19 美元人工复核（英文）',
   [],q=>/\bshopify\b/.test(q)&&/\bredirects?\b|跳转|重定向/.test(q)&&
    /\b(?:csv|map)\b|跳转表|重定向表/.test(q)&&
    /\b(?:review|audit|validate|validation)\b|审核|复核|验收/.test(q)&&
    /\b(?:hire|paid|quote|fixed price|human review|manual review)\b|付费|报价|找人|人工/.test(q)&&
    !/\b(?:free|cloudflare|crawl\w*|live urls?|create|build|generate)\b|免费|爬取|建表|生成/.test(q)],
  ['/caption-preflight/checklist-sample.html#checklist-pilot',
   'Ask about a US$19 reusable English SRT delivery checklist','咨询可复用英文 SRT 交付清单（19 美元，英文）',
   [],q=>/\bsrt\b/.test(q)&&/\bchecklist\b|清单/.test(q)&&
    /\b(?:reusable|recurr\w*|weekly|delivery brief|adapt\w*|our)\b|复用|每周|交付规范|定制/.test(q)&&
    /\b(?:hire|paid|quote|fixed price)\b|付费|报价|找人/.test(q)&&
    !/\b(?:free|translat\w*|transcri\w*|repair)\b|免费|翻译|转录|修复/.test(q)],
  ['/collections/commerce/questionnaire-full-page-capture-handoff.html#one-path-qa-pilot',
   'Ask about a US$75 QA report for one staging flow','咨询单条预发布流程的 75 美元 QA 报告（英文）',
   [],q=>/\b(?:staging|pre release|pre launch)\b|预发布|测试环境/.test(q)&&
    /\b(?:onboarding|questionnaire)\b|注册流程|引导流程|问卷/.test(q)&&
    /\b(?:hire|paid|fixed price|quote)\b|付费|报价|找人/.test(q)&&
    /\b(?:qa|smoke test|test report|qa report)\b|验收|测试报告/.test(q)],
  ['/collections/commerce/questionnaire-full-page-capture-handoff.html#onboarding-observation-card',
   'Record a stalled onboarding step so someone else can retest it','记录卡住的引导流程，让别人能独立复测（英文）',
   [],q=>/\b(?:onboarding|questionnaire)\b|注册流程|引导流程|问卷/.test(q)&&
    /\b(?:stuck|stalls?|stalled|hangs?)\b|卡住|卡在/.test(q)&&
    /\b(?:saving|continue|review)\b|保存|继续|审核/.test(q)&&
    /\b(?:retest|reproduce|report|evidence)\b|复测|复现|报告|证据/.test(q)],
  ['/tools/bigquery-ndjson-physical-record-review/#billing-log-completeness',
   'Compare a truncated JSONL export with a complete file and a manifest count','对照 JSONL 截断样例、完整文件与清单记录数（英文）',
   [],incompleteJsonLines],
  ['/tools/geojson-antimeridian-bbox-readback/#split-bbox',
   'STAC Item Search: split a dateline bbox and merge the two result sets','STAC 跨日界线检索：拆分边界框，合并两组结果（英文）',
   [],stacDateline],
  ['/collections/print/map-delivery-coordinate-readback.html#turf-wrapped-bbox-shortcut',
   'Compare Turf point-in-polygon results with and without a wrapped bbox','对照 Turf 传入跨日界线边界框前后的点位结果（英文）',
   [],q=>/\bturf\b/.test(q)&&/\b(?:bbox|bounding box)\b|边界框/.test(q)&&
    /\b(?:wrap(?:ped|ping)?|antimeridian|date ?line)\b|跨(?:日期变更线|日界线|反经线)/.test(q)&&
    /\b(?:false|outside|reject\w*|miss\w*)\b|误判|判为外部|判为框外|漏判/.test(q)],
  ['/caption-preflight/srt-upload-troubleshooting.html#blank-line-inside-srt-cue',
   'Find the blank line that breaks a cue in an SRT','定位切断 SRT 字幕正文的空行（英文）',
   [],q=>/\bsrt\b/.test(q)&&(
    /\b(?:blank|empty|whitespace only) lines? (?:inside|within|in the middle of) (?:(?:a|the) )?(?:srt )?(?:cue(?: text| payload)?|subtitle text|caption text)\b/.test(q)||
    /(?:正文|字幕文本|字幕内容).{0,8}(?:里|中|内部).{0,10}空(?:白)?行/.test(q))],
  ['/collections/commerce/bank-csv-import-checklist.html#camt053-page-balance-continuity',
   'Check whether booked balances carry forward between camt.053 pages','区分 camt.053 页码连续与过账余额衔接（英文）',
   [],q=>/\bcamt ?053\b/.test(q)&&/\b(?:pages?|pagination)\b|页码|分页|跨页/.test(q)&&
    /\bbalances?\b|余额/.test(q)&&
    /\b(?:opening|closing|booked|carry|continuity|differs?|difference|mismatch)\b|差|不一致|衔接|承接|连续/.test(q)],
  ['/collections/commerce/spreadsheet-export-readback.html#php-csv-quoted-newline',
   'Compare PHP CSV readers on quoted newlines and escaped quotes','对比 PHP CSV 引号内换行与转义导致的错行（英文）',
   ['php csv quoted newline','php csv multiline field','str_getcsv multiline','str_getcsv quoted newline','php csv 引号内换行','str_getcsv 跨行']],
  ['/collections/commerce/spreadsheet-export-readback.html#php-csv-trailing-backslash',
   'Reproduce a CSV record swallowed by PHP’s backslash escape','复现 PHP CSV 反斜杠吞行（英文）',
   [],q=>/\bfgetcsv\b/.test(q)?(/\b(?:backslash|escape)\b|反斜杠|转义/.test(q)&&/\b(?:row|rows|record|records|trailing|ends)\b|吞|少|下一行|末尾/.test(q)):
    /\bphp\b/.test(q)&&/\bcsv\b/.test(q)&&/\bbackslash\b|反斜杠/.test(q)&&/\b(?:trailing|literal|row|rows|record|records|ends)\b|吞|少|下一行|末尾/.test(q)],
  ['/collections/commerce/spreadsheet-export-readback.html#csv-quoted-tab-delimiter',
   'Compare CSV and TSV when a quoted tab splits an import preview','对照 CSV 与 TSV，检查引号内的制表符导致错列（英文）',
   [],q=>/\bcsv\b/.test(q)&&(
    /\b(?:quoted tabs?|tabs? inside (?:a |the )?quoted (?:field|cell|note))\b/.test(q)&&
    /\b(?:clipboard|paste\w*|preview\w*|delimit\w*|split\w*|misread\w*|tsv)\b/.test(q)||
    /引号.{0,10}(?:制表符|\btab\b)/.test(q)&&/错列|分隔|拆列|剪贴板|粘贴|\btsv\b/.test(q))],
  ['/collections/print/epub-container-and-isbn-handoff.html#mixed-idml-page-sizes',
   'List the page sizes in an IDML before choosing a reference','先查看 IDML 中的不同页面尺寸与对应位置（英文）',[],mixedIdml],
  ['/tools/idml-document-page-size-review/#read-idml-page-bounds',
   'Read page width and height from IDML without opening InDesign','不用打开 InDesign，读取 IDML 页面的宽度与高度（英文）',
   [],q=>/\bidml\b/.test(q)&&/\b(?:page (?:bounds|size|dimensions)|geometricbounds)\b|页面尺寸|页尺寸|页面宽高/.test(q)&&
    /\bwithout (?:opening |using )?indesign\b|\b(?:by hand|designmap)\b|(?:不用|无需|不打开).{0,12}indesign|手算/.test(q)],
  ['/collections/commerce/spreadsheet-export-readback.html#csv-quoted-empty-preview',
   'Check quoted empty CSV records that disappear in a preview','核对 CSV 预览中消失的引号空记录（英文）',
   [],q=>/\bcsv\b/.test(q)&&/\b(?:opencode|preview\w*)\b|预览/.test(q)&&
    /\b(?:quoted empty|empty quoted) (?:single column )?(?:fields?|cells?|values?|records?|strings?)\b|引号(?:包裹的|括起的)?\s*(?:空值|空字段|空字符串|空记录)/.test(q)&&
    /\b(?:skip\w*|drop\w*|miss\w*|disappear\w*|lost|loses|omit\w*|vanish\w*)\b|漏|跳过|不显示|少行|丢|消失/.test(q)],
  ['/collections/commerce/questionnaire-full-page-capture-handoff.html#question-bank-import-sample',
   'Plan a Moodle question-bank import spot check that covers rare configurations','抽查 Moodle 导入题库，覆盖少见题型和配置（英文）',
   [],q=>/\bmoodle\b/.test(q)&&/\bquestion bank\b|题库/.test(q)&&
    /\b(?:import\w*|migrat\w*)\b|导入|迁移/.test(q)&&/\b(?:spot check|sampl\w*|audit|qa|validat\w*)\b|抽查|抽检|核对|验收/.test(q)],
  ['/collections/commerce/questionnaire-full-page-capture-handoff.html#commission-import-acceptance',
   'Check missing, short or duplicate commission receipts after import','核对导入后漏付、少付和重复的佣金回执（英文）',
   [],q=>/\bcommissions?\b|佣金/.test(q)&&/\b(?:import\w*|csv)\b|导入/.test(q)&&
    /\b(?:missing|short paid|underpaid|duplicate\w*)\b|少一笔|少付|漏付|漏一笔|重复/.test(q)],
  ['/collections/commerce/shopify-sales-payout-bank-check.html#monthly-reconciliation-report',
   'Find Shopify’s monthly reconciliation report and check a deposit across months','查找 Shopify 月度对账报告、核对跨月到账（英文）',
   [],q=>/\bshopify\b/.test(q)&&(
    (/\b(?:monthly|month end|last month)\b|月度|每月|月末/.test(q)&&/\b(?:reconciliation|payout|payments activity) report\b|对账报告|对账单/.test(q))||
    (/\bpayouts?\b|打款|结算/.test(q)&&/\b(?:next|following) month\b|跨月|下月|下个月/.test(q)&&/\b(?:bank|deposit|arriv\w*|posted)\b|到账|入账/.test(q)))],
  ['/print-size-check/metric-frame-guide.html#a4-to-36x48-poster',
   'Check an A4 raster at 36 × 48 inches: crop versus borders','核对 A4 放大到 36 × 48 英寸的裁切、留边与 PPI（英文）',
   [],q=>/\ba4\b/.test(q)&&/\b36(?:x| x | by )48\b/.test(q)&&/\b(?:print|poster|ppi|dpi|pdf)\b|海报|印刷|放大/.test(q)],
  ['/collections/commerce/bank-csv-import-checklist.html#bank-account-vs-local-currency',
   'Separate the posted account amount from the original local amount','区分银行 CSV 的账户入账金额与原交易币种金额（英文）',
   [],q=>/\bbank(?: statement)? csv\b|银行 ?csv/.test(q)&&/\b(?:local|foreign) (?:amount|currency)\b|本地金额|原币金额|外币金额/.test(q)&&/\b(?:account|statement|posted) (?:amount|currency)\b|账户金额|入账金额|账单金额/.test(q)],
  ['/tools/csv-record-physical-line-locator/#psv-line-numbers',
   'Trace line 4 in a pipe-delimited file with a quoted newline','定位竖线分隔文件中跨行的记录（英文）',[],pipePosition],
  ['/collections/commerce/csv-duplicate-header-case.html#pipe-delimited-header',
   'Why a pipe-delimited header looks like one column','竖线分隔的表头为何只读出一列（英文）',[],pipeHeader],
  ['/caption-preflight/webvtt-for-html-video.html#get-cue-by-id',
   'Compare getCueById on repeated and unique WebVTT IDs','对比 WebVTT 重复编号和唯一编号的 getCueById 结果（英文）',[],q=>!offlineCueLookup(q)&&cueLookup(q)],
  ['/caption-preflight/webvtt-for-html-video.html#separate-numbered-webvtt-exports',
   'Check for repeated cue IDs after joining numbered WebVTT exports','核对合并 WebVTT 后重复的字幕编号（英文）',
   [],q=>/\bwebvtt\b/.test(q)&&/\b(?:join(?:ing|ed)?|merg(?:e|ing|ed)|combin(?:e|ing|ed))\b|合并|拼接/.test(q)&&
    /\b(?:duplicate|repeated) cue (?:ids?|identifiers?|numbers?)\b|(?:字幕 ?编号|cue ?id).{0,5}重复|重复.{0,5}(?:字幕 ?编号|cue ?id)/.test(q)],
  ['/collections/commerce/spreadsheet-export-readback.html#csv-position-only-handoff',
   'Share a CSV error position without sharing the file','只分享 CSV 报错行号，不发送原文件（英文）',
   ['share csv error line without sharing the file','csv importer error position without customer data','csv 报错行号不发原文件','只分享 csv 报错行号']],
  ['/collections/commerce/pcb-bom-and-placement-handoff.html#kicad-bom-csv',
   'Check grouped BOM rows against individual KiCad placements','用 KiCad 贴装文件核对分组物料清单（英文）',[],bomPlacement],
  ['/collections/print/font-and-spot-plate-handoff.html#truetype-glyph-range',
   'Trace a TrueType glyph with no outline but a nonzero advance','核对没有轮廓但有前进宽度的 TrueType 字形（英文）',[],glyphSpan],
  ['/collections/commerce/pcb-bom-and-placement-handoff.html#kicad-rotation-across-zero',
   'KiCad rotation: compare 359° to 1° at two tolerances','KiCad 旋转跨零：对比两种容差下的 359° 到 1°（英文）',
   [],placementAngle],
  ['/collections/commerce/pcb-bom-and-placement-handoff.html#kicad-variant-pos-readback',
   'Check FIT and DNP references in a KiCad variant position export','核对 KiCad 变体贴装文件里的应装和不装位号（英文）',
   ['kicad variant pos still includes dnp','kicad variant position export missing fitted parts','kicad 变体贴装仍有不装元件','kicad 变体 pos 漏了应装元件']],
  ['/print-size-check/collection-guide-sample.html#scope',
   'Ask about a US$15 buyer-facing print size guide for up to 10 artworks','咨询 15 美元买家印刷尺寸说明（最多 10 件已有作品，英文）',
   [],q=>!/\b(?:free|diy|template|widget|install|resize|design)\b|免费|自己|模板|插件|改尺寸|设计/.test(q)&&
     /\b(?:hire|paid|quote|fixed price)\b|找人|付费|报价/.test(q)&&
     /\b(?:wall art|artworks?)\b|挂画|画作|作品/.test(q)&&
     /\b(?:buyer facing (?:print )?size guide|listing print size guide)\b|买家印刷尺寸说明|商品页印刷尺寸说明/.test(q)],
  ['/print-size-check/collection-guide-sample.html#choose-guide-format',
   'Download a free buyer print-size note for your listing','下载免费商品页买家印刷尺寸说明模板（英文）',
   ['free buyer print size note for wall art','free wall art listing buyer size guide template','免费挂画买家印刷尺寸说明模板','免费商品页买家印刷尺寸说明']],
  ['/print-size-check/collection-guide-sample.html#worksheet-brief',
   'Check print dimensions from Excel, Google Sheets or a regional CSV','检查 Excel、谷歌表格或分号 CSV 印刷尺寸（英文）',
   ['paste print dimensions from excel','check wall art sizes from google sheets','从 Excel 粘贴印刷尺寸','谷歌表格批量检查挂画尺寸','print dimensions csv with semicolons','print size worksheet decimal comma','印刷尺寸表 分号 csv','印刷尺寸表用小数逗号']],
  ['/caption-preflight/webvtt-for-html-video.html#cdn-captions',
   'Check CDN and cross-origin permissions for a caption track','排查 CDN 或跨域字幕加载（英文）',
   [],q=>subtitleWord.test(q)&&cdnWord.test(q)],
  ['/caption-preflight/webvtt-for-html-video.html#served-vtt-check',
   'Compare three successful HTTP responses before assuming the caption track is valid','对照 HTTP 200 下有效字幕、HTML 和改后缀的 SRT（英文）',
   [],q=>subtitleWord.test(q)&&!cdnWord.test(q)&&!webvttHour(q)&&!servedFormatMismatch(q)&&/\b200\b/.test(q)],
  ['/caption-preflight/webvtt-for-html-video.html#served-format-not-url',
   'Check the WebVTT response when the URL says SRT','网址标 SRT 时核对实际返回的 WebVTT（英文）',
   [],q=>!cdnWord.test(q)&&!webvttHour(q)&&servedFormatMismatch(q)],
  ['/caption-preflight/webvtt-for-html-video.html#one-digit-webvtt-hour',
   'Compare a single-digit WebVTT hour with its padded control','对照 WebVTT 小时只写一位和补零写法（英文）',
   [],q=>!cdnWord.test(q)&&webvttHour(q)],
  ['/collections/commerce/variant-media-and-catalog-prices.html#supplier-variant-parent-review',
   'Check whether each supplier SKU is under the right Shopify product','核对供应商 SKU 是否归到正确的 Shopify 商品（英文）',
   ['shopify variant belongs to the wrong product','supplier sku has the wrong product handle','shopify variant assigned to wrong product','变体归错商品','sku 对应的商品 handle 错了']],
  ['/collections/commerce/bank-csv-import-checklist.html#multiline-date-reject',
   'Account for a bank CSV transaction missing after import','核对银行 CSV 导入时漏掉的交易（英文）',
   ['bank csv import missing a transaction','bank csv import skipped a transaction','bank csv invalid date silently dropped','bank statement csv missing a transaction after import','银行 csv 导入少了一笔','银行 csv 导入少一笔','银行 csv 无效日期被静默跳过','银行 csv 日期错误少了交易']],
  ['/collections/commerce/spreadsheet-export-readback.html#csv-parser-acceptance-receipt',
   'Check whether a CSV reader changed line breaks inside quoted fields','核对 CSV 读取器是否改了引号内换行（英文）',
   ['csv row count matches but quoted newlines changed','csv crlf inside quoted fields becomes lf','csv 行数相同但引号内换行被改','csv 引号内 crlf 被转成 lf']],
  ['/collections/commerce/spreadsheet-export-readback.html#chronstream-acceptance',
   'Run the two OpenChronology stream acceptance cases','复跑 OpenChronology 的两个流验收用例（英文）',
   ['chronstream acceptance','chronstream second header','openchronology test fixtures','chronstream 重复头部','openchronology 验收样例']],
  ['/collections/commerce/timesheet-export-discrepancy-preview.html#minimum-versus-increment',
   'Compare minimum billable minutes with rounding to an increment','比较最低计费分钟数与工时按步长取整（英文）',
   ['minimum billable minutes','minimum billable time versus rounding','minimum billing increment vs rounding','minimum charge vs time rounding','minimum time charge vs rounding','per entry minimum vs rounding','最低计费分钟','最低计费时间和取整','最低计费时长和工时取整','最少计费分钟与舍入']],
  ['/collections/commerce/spreadsheet-export-readback.html#parquet-logical-types',
   'Compare Parquet DECIMAL widths and decode a negative UTC nanosecond','对照 Parquet 小数字节宽度与负数 UTC 时间戳（英文）',
   [],q=>['fixed-decimal-precision-fit','utc-logical-timestamp-readback'].includes(parquetTask(q))],
  ['/collections/commerce/spreadsheet-export-readback.html#duckdb-parquet-footer-counts',
   'Read Parquet footer row counts and row groups with DuckDB SQL','用 DuckDB SQL 读取 Parquet 页脚总行数和行组（英文）',
   [],q=>parquetTask(q)==='row-group-count-tieout'],
  ['/caption-preflight/checklist-sample.html#shorts-portrait-sidecar',
   'Hand off a portrait MP4 with a separate SRT','交付竖屏 MP4 和单独的 SRT 字幕（英文）',
   ['portrait mp4 plus editable srt','portrait mp4 and separate srt','native 1080 x 1920 mp4 plus srt','竖屏 mp4 和独立 srt','竖屏 mp4 加外挂 srt']],
  ['/collections/commerce/spreadsheet-export-readback.html#csv-redirected-output',
   'Separate extra CSV rows from a UTF-8 decoding failure','区分 CSV 多出空行和 UTF-8 解码失败（英文）',
   ['csv crcrlf','csv cr cr lf','windows csv extra blank rows','sqlite utils redirected output','windows 导出 csv 多出空行','csv 双回车','csv 重定向多出空行']],
 ].map(([url,en,zh,phrases,matchQuery])=>({url,label:isEnglish?en:zh,tasks:prepareTasks(phrases),matchQuery}));
 const related=document.createElement('section'),relatedTitle=document.createElement('h3'),relatedList=document.createElement('ul');
 related.id='related-worked-guides';
 relatedTitle.id='related-worked-guides-title';
 relatedTitle.textContent=isEnglish?'Matching worked guides':'匹配的使用示例';
 related.setAttribute('aria-labelledby',relatedTitle.id);
 related.append(relatedTitle,relatedList);
 related.hidden=true;
 grid.before(related);
 let lastGuideQuery=null,lastGuideInput='',lastBaseRSyntax=false,guideCount=0;
 function showRelatedGuides(query,raw){
  const textSearch=query&&!query.startsWith('/')&&query!=='!';
  const guideInput=textSearch?searchKey(raw.normalize('NFKC').replace(/(\d)\s*[x×]\s*(?=\d)/gi,'$1 x ')):'';
  // The punctuation distinguishes base R read.csv from pandas read_csv.
  const baseRSyntax=Boolean(textSearch&&/\bread\s*\.\s*csv\b/i.test(raw.normalize('NFKC')));
  if(query===lastGuideQuery&&guideInput===lastGuideInput&&baseRSyntax===lastBaseRSyntax)return guideCount;
  lastGuideQuery=query;
  lastGuideInput=guideInput;
  lastBaseRSyntax=baseRSyntax;
  const matched=textSearch?guideMatches.filter(({tasks,matchQuery})=>matchQuery?matchQuery(guideInput,baseRSyntax):taskScore(tasks,query,' '+query+' ')):[];
  const links=matched.map(({url,label})=>{
   const li=document.createElement('li'),a=document.createElement('a');
   a.href=url;a.textContent=label;li.append(a);return li;
  });
  relatedList.replaceChildren(...links);
  related.hidden=!links.length;
  return guideCount=links.length;
 }
 const other=document.querySelector('#other-directory-results'),otherList=other?.querySelector('ul');
 const otherMore=other&&document.createElement('button');
 const initialOtherLimit=4,otherBatch=12;
 if(otherMore){
  otherList.id='other-directory-list';
  otherMore.type='button';otherMore.id='other-directory-more';
  otherMore.setAttribute('aria-controls',otherList.id);
  otherMore.hidden=true;other.append(otherMore);
 }
 const remoteState=document.querySelector('#other-directory-state'), retry=document.querySelector('#retry-directory-index');
 const checkOther=document.querySelector('#check-other-categories');
 let otherIndex=null,indexLoading=false,indexUnavailable=false,lookupTimer=null,expandedQuery=null;
 let otherLimit=initialOtherLimit,otherRenderQuery=null,otherRendered=0;
 const searchable=cards.map((node,index)=>({node,index,category:node.dataset.category}));
 // URL lookup is opt-in. Browsing or typing a name should not resolve every link.
 const toolPath=item=>item.path??=pathKey(item.node.querySelector('h3 a').pathname);
 function prepareItem(item){
  if(item.names)return item;
  const {node}=item;
  const names=[node.dataset.nameEn,node.dataset.nameZh,node.querySelector('h3').textContent].filter(Boolean).map(normalize);
  const aliases=normalize(node.dataset.aliases||'');
  return Object.assign(item,{names,aliases,tasks:prepareTasks(JSON.parse(node.dataset.taskPhrases||'[]')),
   text:normalize(node.dataset.tags+' '+names.join(' ')+' '+aliases+' '+node.textContent)});
 }
 // Prepare only while a visitor is about to search. A paste or early
 // keystroke can still finish the same cached items synchronously.
 if(typeof window.requestIdleCallback==='function'){
  let next=0, pending=null;
  function warm(deadline){
   pending=null;
   if(document.activeElement!==input||input.value)return;
   const end=performance.now()+Math.min(4,deadline.timeRemaining());
   while(next<searchable.length&&performance.now()<end)prepareItem(searchable[next++]);
   schedule();
  }
  function schedule(){
   if(next<searchable.length&&!searchable[searchable.length-1].names&&pending===null&&!input.value)pending=window.requestIdleCallback(warm);
  }
  input.addEventListener('focus',schedule);
  if(document.activeElement===input)schedule();
 }
 const displaced=new Set();
 let filter=filterForHash(), lastQuery=null, lastFilter=null, limit=pageSize, currentCards=[];
 let cachedQuery=null, cachedFilter=null, localMatches=[], otherMatches=0, composing=false;
 let visibleNodes=new Set(cards.filter(node=>!node.hidden));
 function relevance({names,aliases},query,terms,task){
  if(names.includes(query))return 1000;
  if(task)return task;
  if(names.some(name=>name.startsWith(query)))return 3;
  if(names.some(name=>terms.every(term=>name.includes(term))))return 2;
  return terms.every(term=>aliases.includes(term))?1:0;
 }
 function loadOtherIndex(){
  if(!other||indexLoading||indexUnavailable||otherIndex)return;
  indexLoading=true;
  const deadline=new AbortController();
  const timeout=setTimeout(()=>deadline.abort(),8000);
  // The fixed same-origin index URL does not contain the typed search.
  fetch(directory.dataset.directoryIndex,{credentials:'omit',signal:deadline.signal}).then(r=>{
   if(!r.ok)throw Error('Directory index unavailable.');
   return r.json();
  }).then(rows=>{
   if(!Array.isArray(rows))throw Error('Invalid directory index.');
   otherIndex=rows.flatMap(({url,group,en,zh,text,aliases,tasks},index)=>{
    if(group===directory.dataset.directoryGroup||typeof url!=='string'||!/^\/(?!\/)[a-z0-9_\/.-]+$/i.test(url))return [];
    const names=[en,zh].filter(Boolean).map(normalize),terms=normalize(aliases);
    return [{url,index,name:isEnglish?en:zh,names,aliases:terms,tasks:prepareTasks(Array.isArray(tasks)?tasks:[]),text:normalize(text+' '+names.join(' ')+' '+terms)}];
   });
  }).catch(()=>{indexUnavailable=true;}).finally(()=>{clearTimeout(timeout);indexLoading=false;update();});
 }
 function showRemoteState(message,canRetry=false){
  if(remoteState){
   if(remoteState.textContent!==message)remoteState.textContent=message;
   remoteState.hidden=!message;
  }
  if(retry)retry.hidden=!canRetry;
 }
 function otherResults(query,terms,shown,guidesFound){
  if(!other)return 0;
  other.hidden=true;
  otherMore.hidden=true;
  if(query!==otherRenderQuery){
   otherRenderQuery=query;otherRendered=0;otherList.replaceChildren();
  }
  if(lookupTimer!==null){clearTimeout(lookupTimer);lookupTimer=null;}
  const pathSearch=query.startsWith('/');
  // A worked guide already answers the query. Let the visitor decide whether
  // to download the other-category index, just as with local tool results.
  const offer=Boolean(checkOther&&query&&!pathSearch&&(shown||guidesFound)&&query!==expandedQuery);
  if(checkOther)checkOther.hidden=!offer;
  if(offer||!query||query==='!'||(shown&&(pathSearch||!checkOther))){showRemoteState('');return 0;}
  if(indexUnavailable){showRemoteState(isEnglish?'Could not check other categories.':'无法检查其他分类。',true);return 0;}
  if(!otherIndex){
   showRemoteState(indexLoading?(isEnglish?'Checking other categories…':'正在检查其他分类…'):'');
   if(!indexLoading)lookupTimer=setTimeout(()=>{lookupTimer=null;loadOtherIndex();update();},300);
   return 0;
  }
  const wordQuery=' '+query+' ';
  const symptom=pathSearch?'':taskPath(query);
  const matches=otherIndex.flatMap(x=>{
   if(pathSearch)return pathKey(x.url)===query?[{...x,score:1000}]:[];
   const task=symptom&&x.url==='/'+symptom+'/'?900:taskScore(x.tasks,query,wordQuery);
   if(x.url==='/tools/excel-mixed-reference-copy-readback/'&&outsideExcelCopy(query))return [];
   if(x.url==='/tools/ttml-media-frame-multiplier-readback/'&&subtitleConversion(query))return [];
   if(x.url==='/tools/usps-postcard-dimension-screen/'&&postageOnly.test(query))return [];
   if(symptom==='tools/geojson-antimeridian-line-jump-check'&&x.url==='/tools/geojson-antimeridian-bbox-readback/')return [];
   return task||terms.every(t=>x.text.includes(t))?[{...x,score:relevance(x,query,terms,task)}]:[];
  }).sort((a,b)=>b.score-a.score||a.index-b.index);
  if(!matches.length){showRemoteState(isEnglish?'No matches in other categories.':'其他分类也没有匹配的工具。');return 0;}
  showRemoteState('');
  const visibleCount=Math.min(matches.length,otherLimit);
  for(const {url,name} of matches.slice(otherRendered,visibleCount)){
   const li=document.createElement('li'),a=document.createElement('a');
   a.href=url;a.textContent=name;li.append(a);otherList.append(li);
  }
  otherRendered=visibleCount;
  other.querySelector('p').textContent=isEnglish
   ?'Matching tools in other categories ('+visibleCount+' of '+matches.length+'):'
   :'其他分类中的工具（显示 '+visibleCount+' / '+matches.length+' 项）：';
  const next=Math.min(otherBatch,matches.length-visibleCount);
  otherMore.hidden=!next;
  otherMore.textContent=next?(isEnglish?'Show '+next+' more from other categories':'再显示 '+next+' 个其他分类工具'):'';
  other.hidden=false;
  return matches.length;
 }
 function localResults(query,terms){
  if(query===cachedQuery&&filter===cachedFilter)return;
  cachedQuery=query;cachedFilter=filter;
  localMatches=[];otherMatches=0;
  const wordQuery=' '+query+' ';
  const pathSearch=query.startsWith('/'),textSearch=query&&!pathSearch&&query!=='!';
  const symptom=textSearch?taskPath(query):'';
  for(const item of searchable){
   if(textSearch)prepareItem(item);
   const {node,text,category}=item;
   const outsideCategory=filter!=='all'&&filter!==category;
   const task=symptom&&node.dataset.tool===symptom?900:textSearch?taskScore(item.tasks,query,wordQuery):0;
   if(node.dataset.tool==='tools/excel-mixed-reference-copy-readback'&&textSearch&&outsideExcelCopy(query))continue;
   if(node.dataset.tool==='tools/ttml-media-frame-multiplier-readback'&&textSearch&&subtitleConversion(query))continue;
   if(node.dataset.tool==='tools/usps-postcard-dimension-screen'&&postageOnly.test(query))continue;
   if(symptom==='tools/geojson-antimeridian-line-jump-check'&&node.dataset.tool==='tools/geojson-antimeridian-bbox-readback')continue;
   const matches=!query||(pathSearch?toolPath(item)===query:textSearch&&(task||terms.every(t=>text.includes(t))));
   if(outsideCategory&&matches)otherMatches++;
   if(!outsideCategory&&matches)localMatches.push(textSearch?{node,index:item.index,score:relevance(item,query,terms,task)}:item);
  }
  if(query)localMatches.sort((a,b)=>b.score-a.score||a.index-b.index);
 }
 function update(){
  const query=composing?(lastQuery||''):searchKey(input.value), terms=query?query.split(' '):[];
  if(query!==lastQuery||filter!==lastFilter){limit=pageSize;otherLimit=initialOtherLimit;expandedQuery=null;lastQuery=query;lastFilter=filter;}
  localResults(query,terms);
  currentCards=localMatches.slice(0,limit);
  const visible=new Set(currentCards.map(({node})=>node));
  for(const node of visibleNodes)if(!visible.has(node))node.hidden=true;
  for(const node of visible)if(!visibleNodes.has(node))node.hidden=false;
  visibleNodes=visible;
  // Reorder the actual DOM so reading and keyboard order match the visible search order.
  // Hidden cards do not affect reading order; leave them where they are until reset.
  if(query){
   let at=grid.firstElementChild;
   for(const {node,index} of currentCards){
    if(node===at)at=at.nextElementSibling;
    else{grid.insertBefore(node,at);displaced.add(index);}
   }
  }else if(displaced.size){
   // Undisturbed cards retain their relative order. Restore from the end
   // so each moved card can use its original successor as a stable anchor.
   for(const index of [...displaced].sort((a,b)=>b-a)){
    const node=cards[index],next=cards[index+1]||null;
    if(node.nextElementSibling!==next)grid.insertBefore(node,next);
   }
   displaced.clear();
  }
  const n=currentCards.length,total=localMatches.length;
  const guidesFound=composing?guideCount:showRelatedGuides(query,input.value);
  const crossCategory=otherResults(query,terms,total,guidesFound);
  const count=isEnglish?'Showing '+n+' of '+total+' tools':'显示 '+n+' / '+total+' 个工具';
  if(paged){
   counter.hidden=total===0;
   if(counter.textContent!==count)counter.textContent=count;
   pager.hidden=n===total;
   if(!pager.hidden){
    const next=Math.min(pageSize,total-n);
    more.textContent=isEnglish?'Show '+next+' more':'再显示 '+next+' 个';
    showAll.textContent=isEnglish?'Show all '+total:'显示全部 '+total+' 个';
    showAll.hidden=next===total-n;
   }
  }
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
  empty.hidden=n>0;
  const extension=!composing&&!total&&!otherMatches&&!crossCategory?fileExtension(input.value):null;
  fileType.hidden=!extension;
  const extensionLabel=extension?(isEnglish?'Show .'+extension+' tools':'查看 .'+extension+' 工具'):'';
  if(fileType.textContent!==extensionLabel)fileType.textContent=extensionLabel;
  outside.hidden=!buttons.length||!query||!otherMatches;
  outside.textContent=outside.hidden?'':isEnglish?'Search all categories ('+otherMatches+(otherMatches===1?' match)':' matches)'):'搜索全部分类（'+otherMatches+' 项匹配）';
  const announcement=count+(crossCategory?(isEnglish?'; showing '+otherRendered+' of '+crossCategory+' from other categories':'；显示 '+otherRendered+' / '+crossCategory+' 个其他分类工具'):
   !outside.hidden?(isEnglish?'; '+otherMatches+' found in other categories':'；其他分类有 '+otherMatches+' 项匹配'):'')+
   (guidesFound?(isEnglish?'; '+guidesFound+' matching worked guide'+(guidesFound===1?'':'s'):'；'+guidesFound+' 项使用示例匹配'):'');
  if(status.textContent!==announcement)status.textContent=announcement;
 }
 function reveal(all){
  const previous=currentCards.length;
  limit=all?Infinity:limit+pageSize;update();
  currentCards[previous]?.node.querySelector('h3 a')?.focus();
 }
 // Only fixed category names are shared. Free-text searches never enter the URL.
 function choose(category){filter=category;history.replaceState(history.state,'',categoryHashes[category]||'#tools');update();}
 function onHash(){filter=filterForHash();update();if(filter!=='all')directory.scrollIntoView();}
 // First Enter selects a destination; activation stays native to the link.
 const keyHelp=document.createElement('span');
 keyHelp.id='search-key-help';keyHelp.className='sr';
 keyHelp.textContent=isEnglish?'Enter focuses the first matching tool or guide. Escape returns to search.':'按回车键聚焦首个匹配的工具或指南，按 Escape 返回搜索。';
 input.closest('label').after(keyHelp);
 input.setAttribute('aria-describedby',keyHelp.id);
 input.setAttribute('enterkeyhint','search');
 const plainKey=e=>!composing&&!e.isComposing&&e.keyCode!==229&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey;
 let jumpTarget=null;
 input.addEventListener('keydown',event=>{
  if(event.key!=='Enter'||!plainKey(event)||!input.value.trim())return;
  const link=currentCards[0]?.node.querySelector('h3 a')||
   (!related.hidden&&relatedList.querySelector('a'))||
   (other&&!other.hidden&&otherList.querySelector('a'));
  if(!link)return;
  event.preventDefault();
  jumpTarget=link;
  link.focus();
 });
 directory.addEventListener('keydown',event=>{
  if(!jumpTarget||event.target!==jumpTarget||!plainKey(event))return;
  if(event.key==='Enter'&&event.repeat)event.preventDefault();
  if(event.key==='Escape'){event.preventDefault();input.focus();}
 });
 directory.addEventListener('focusout',event=>{if(event.target===jumpTarget)jumpTarget=null;});
 input.addEventListener('compositionstart',()=>{composing=true;});
 input.addEventListener('compositionend',()=>{composing=false;update();});
 input.addEventListener('input',event=>{if(!composing&&!event.isComposing)update();});
 buttons.forEach(b=>b.addEventListener('click',()=>choose(b.dataset.filter)));
 outside.addEventListener('click',()=>{choose('all');input.focus()});
 fileType.addEventListener('click',()=>{
  const extension=fileExtension(input.value);
  if(fileType.hidden||!extension)return;
  input.value='.'+extension;
  if(buttons.length&&filter!=='all')choose('all');else update();
  input.focus();
 });
 checkOther?.addEventListener('click',()=>{expandedQuery=lastQuery;loadOtherIndex();input.focus();update();});
 retry?.addEventListener('click',()=>{indexUnavailable=false;loadOtherIndex();input.focus();update();});
 otherMore?.addEventListener('click',()=>{
  const previous=otherRendered;
  otherLimit+=otherBatch;update();
  otherList.children[previous]?.querySelector('a')?.focus();
 });
 if(paged){
  more.addEventListener('click',()=>reveal(false));
  showAll.addEventListener('click',()=>reveal(true));
 }
 window.addEventListener('hashchange',onHash);
 if(other)window.addEventListener('online',()=>{indexUnavailable=false;update()});
 document.querySelector('#reset').addEventListener('click',()=>{input.value='';if(buttons.length)choose('all');else update();input.focus()});
 if(buttons.length)document.querySelector('.filters').hidden=false;
 input.placeholder=isEnglish?'Name, task, file type, or Kit URL…':'搜索名称、用途、文件类型或 Kit 链接…';
 input.closest('label').hidden=false;update();
 if(filter!=='all')directory.scrollIntoView();
})();
