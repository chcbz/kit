"""Render the static directories and their sitemap entries; individual tools are not rewritten."""
from urllib.parse import urljoin
import argparse, hashlib, json, html, os, pathlib, unicodedata
import xml.etree.ElementTree as ET
P=pathlib.Path(__file__).resolve().parent
parser=argparse.ArgumentParser(description=__doc__)
mode=parser.add_mutually_exclusive_group()
mode.add_argument('--directories-only', action='store_true', help='Refresh navigation and its assets without rewriting sitemap.xml.')
mode.add_argument('--sitemap-only', action='store_true', help='Refresh sitemap.xml without rewriting navigation or its assets.')
parser.add_argument('--published-inventory', action='store_true',
                    help='Rebuild against the existing manifest without publishing search entries staged for unbuilt tools.')
args=parser.parse_args()
OUT=pathlib.Path(os.environ.get('KIT_PORTAL_OUT',str(P.parent/'public')))
items=json.loads((P/'catalog.json').read_text(encoding='utf-8'))
manifest=OUT/'portal-assets/tools-manifest.json'
if args.sitemap_only and not manifest.is_file():
 parser.error('--sitemap-only requires an existing published tools manifest')
bulk_slugs=set()
if manifest.exists():
 bulk_items=json.loads(manifest.read_text(encoding='utf-8'))
 for item in bulk_items:
  if item.get('exampleFragment') not in ('example','worked-example'):
   raise ValueError(f"Invalid example fragment for {item['slug']}")
 bulk_slugs={item['slug'] for item in bulk_items}
 items.extend(bulk_items)
if len({item['slug'] for item in items})!=len(items) or len({item.get('url','/'+item['slug']+'/') for item in items})!=len(items):
 raise ValueError('Duplicate tool slug or public URL in directory')
aliases=json.loads((P/'search-aliases.json').read_text(encoding='utf-8'))
task_phrases=json.loads((P/'task-search.json').read_text(encoding='utf-8'))
known_slugs={item['slug'] for item in items}
if args.published_inventory:
 if not manifest.is_file():
  parser.error('--published-inventory requires an existing tool manifest')
 for entries in (aliases,task_phrases):
  for slug in sorted(entries.keys()-known_slugs):
   print(f"Skipping search entry outside published inventory: {slug}")
   del entries[slug]
elif manifest.exists():
 if not aliases.keys()<=known_slugs:
  raise ValueError('Search aliases refer to unknown tools')
 if not task_phrases.keys()<=known_slugs:
  raise ValueError('Task phrases refer to unknown tools')
seen_phrases=set()
for slug,phrases in task_phrases.items():
 if not isinstance(phrases,list) or not 1<=len(phrases)<=12:
  raise ValueError(f'Expected a short list of task phrases for {slug}')
 for phrase in phrases:
  if not isinstance(phrase,str) or not 4<=len(phrase)<=100:
   raise ValueError(f'Invalid task phrase for {slug}')
  key=' '.join(''.join(c if unicodedata.category(c)[0] in 'LNM' else ' ' for c in unicodedata.normalize('NFKC',phrase).lower()).split())
  if not key or key in seen_phrases:
   raise ValueError(f'Duplicate or empty normalized task phrase for {slug}')
  seen_phrases.add(key)
groups={
 'route':('Commerce and migration','电商与迁店'),
 'print':('Print and design','印刷与设计'),
 'caption':('Subtitles and media','字幕与媒体'),
}
directory_batch=24
def homepage_items():
 # Keep all three work areas discoverable in the first browse batch.
 queues=[iter([x for x in items if x['theme']==theme]) for theme in groups]
 first=[]
 while len(first)<directory_batch:
  added=False
  for queue in queues:
   item=next(queue,None)
   if item is not None:
    first.append(item);added=True
    if len(first)==directory_batch:break
  if not added:break
 pinned={x['slug'] for x in first}
 return first+[x for x in items if x['slug'] not in pinned]
def item_url(item):
 return item.get('url','/'+item['slug']+'/')
def duplicated_tags(item):
 # Generated tags were the two names and two descriptions glued together.
 # Keep custom tags for standalone cards or future manifests with extra terms.
 return (item['slug'] in bulk_slugs and
         item['tags']==' '.join([item['name'],item.get('zhName',item['name']),item['en'][2],item['zh'][2]]))
def item_search_text(item):
 custom_tags='' if duplicated_tags(item) else item['tags']
 return ' '.join(filter(None,[custom_tags, *item['en'][:3], *item['zh'][:3]]))
search_entries=[
 {'url':item_url(x),'group':x['theme'],'en':x['name'],'zh':x.get('zhName',x['name']),
  'text':item_search_text(x),'aliases':aliases.get(x['slug'],''),'tasks':task_phrases.get(x['slug'],[])} for x in items
]
def index_json(rows):
 return json.dumps(rows,ensure_ascii=False,separators=(',',':'))
search_index=index_json(search_entries)
fallback_indexes={}
for group in groups:
 index=index_json([row for row in search_entries if row['group']!=group])
 revision=hashlib.sha256(index.encode()).hexdigest()[:12]
 fallback_indexes[group]=(f'portal-assets/directory-outside-{group}.json',revision,index)
filter_revision=hashlib.sha256((P/'filter.js').read_bytes()).hexdigest()[:12]
style_revision=hashlib.sha256((P/'main.css').read_bytes()).hexdigest()[:12]
collections={
 'route':('commerce','Shopify redirects, catalog import, inventory counts, and shipping checks.', '查 Shopify 跳转、导入商品表、核对库存和配送。'),
 'print':('print','Check pixel resolution, bleed, booklet layout, paper, and print-ready dimensions.', '核对图片分辨率、出血、书册拼版、用纸和成品尺寸。'),
 'caption':('media','Check SRT delivery, subtitle timing and encoding, and audio or video handoffs.', '检查 SRT 交付、字幕时间轴和编码，以及音视频交接。'),
}
inventory_guide='/collections/commerce/inventory-handoff.html'
shopify_write_guide='/collections/commerce/shopify-inventory-write-review.html'
webvtt_guide='/caption-preflight/webvtt-for-html-video.html'
booklet_guide='/collections/print/booklet-proof.html'
bound_bleed_guide='/collections/print/book-interior-binding-bleed.html'
cover_reserve_guide='/collections/print/cover-barcode-reserve-proof.html'
drawing_bookmark_guide='/collections/print/pdf-drawing-bookmark-proof.html'
reorder_labels_guide='/collections/print/pdf-reorder-label-proof.html'
delivery_manifest_guide='/collections/media/compare-sha256-delivery-manifests.html'
paypal_guide='/collections/commerce/paypal-capture-fee-handoff.html'
bank_csv_guide='/collections/commerce/bank-csv-import-checklist.html'
soft404_guide='/collections/commerce/soft-404-after-migration.html'
guide_routes={
 'route':[
  ('/tools/web-manifest-start-url-resolution/#pwa-routes','PWA','Check why a PWA opens the install page','排查 PWA 启动时打开安装页（英文）'),
  ('/collections/commerce/shopify-sales-payout-bank-check.html#refund-next-payout','Shopify','Trace a Shopify refund in the next payout','核对 Shopify 跨月退款与下一笔打款（英文）'),
  (bank_csv_guide,'CSV','Check a bank CSV before and after import','银行 CSV 导入前后核对清单（英文）'),
  ('/collections/commerce/supplier-statement-ap-exception-handoff.html','AP','Compare supplier statements with the AP ledger','供应商对账单与应付明细核对（英文）'),
  ('/collections/commerce/timesheet-export-discrepancy-preview.html','TIME','Compare final timesheets without relying on totals','工时表交接：合计相同也要核对逐行差异'),
  ('/collections/commerce/parcel-weight-unit-preview.html','kg/lb','Review a parcel quote and invoice in different units','复核 kg 报价与 lb 账单的计费重量'),
  ('/collections/commerce/csv-blank-records-pandas.html','CSV','Explain row counts that differ after a pandas CSV import','排查 pandas 导入 CSV 前后行数差异'),
  ('/collections/commerce/catalog-capture-product-link.html','CSV','Review captured product links and prices before delivery','交付前复核采集表的商品链接与价格'),
  ('/collections/commerce/woocommerce-csv-update-identity.html','Woo','Check ID, SKU and GTIN before a WooCommerce CSV update','更新 WooCommerce CSV 前核对 ID、SKU 与 GTIN'),
  ('/collections/commerce/refund-and-void-credit-handoff.html','CSV','Distinguish refunds from voided credits','区分退款与已作废贷项（英文）'),
  ('/collections/commerce/shopify-discount-code-triage.html','Shopify','Retest a Shopify discount code with a control','用对照组复测 Shopify 折扣码（英文）'),
  ('/collections/commerce/spreadsheet-export-readback.html','XLSX','Catch damaged dates and identifiers in export files','检查导出表损坏的日期和编号（英文）'),
  ('/collections/commerce/spreadsheet-export-readback.html#csv-parser-fixtures','CSV','Test a CSV importer with 16 files and a lost line break','用 16 份样本和一份换行丢失对照测试 CSV 导入（英文）'),
  ('/tools/zip-delivery-case-collision-review/#windows-zip-names','ZIP','Check ZIP names that Windows reserves','检查 ZIP 里的 Windows 保留名称（英文）'),
  ('/collections/commerce/spreadsheet-export-readback.html#contact-import','CRM','Review duplicate contact emails before a CSV import','CRM 导入前复核联系人邮箱重复（英文）'),
 ],
 'print':[
  ('/tools/png-physical-placement-size-review/#figure-width-ppi','PNG','Check a PNG at journal column width','核对论文插图在单栏和双栏的分辨率（英文）'),
  ('/tools/iiif-edge-tile-region-readback/#edge-rounding','IIIF','Check an IIIF edge tile that is one pixel off','核对 IIIF 边缘分块为何差一个像素（英文）'),
  ('/collections/print/pdf-column-reading-order-proof.html','TXT','Catch interleaved PDF columns in a TXT handoff','PDF 转 TXT：文字没丢，顺序却串栏'),
  ('/collections/print/epub-primary-reading-order.html','EPUB','Compare the chapter order before EPUB release','EPUB 发布前核对章节顺序（英文）'),
  ('/collections/print/pdf-flatten-field-readback.html','PDF','Check if a filled value survives PDF flattening','核对 PDF 扁平化后填写值是否保留'),
  ('/collections/print/two-up-scan-slot-preview.html','PDF','Check scan order by slot in a two-up PDF','按左右格复核双拼 PDF 扫描顺序'),
  ('/collections/print/iiif-delivered-edge-tile-preview.html','IIIF','Compare expected and delivered edge tile pixels','IIIF 边缘分块：核对预期与实收像素'),
  ('/collections/print/iiif-search-target-readback.html','IIIF','Replay three IIIF search result targets','复现 IIIF 搜索结果的三种目标'),
  ('/collections/print/map-delivery-coordinate-readback.html','GIS','Check shifted raster coordinates before handoff','地图交付前检查栅格坐标偏移（英文）'),
  ('/collections/print/maplibre-line-gradient-troubleshooting.html','GIS','Troubleshoot a missing MapLibre line gradient','排查 MapLibre 线渐变不显示（英文）'),
 ],
 'caption':[
  ('/tools/mp4-pasp-display-aspect-preview/#sd-test-clips','MP4','Test 720 × 576 clips with different pixel ratios','下载非方形像素测试视频（英文）'),
  ('/caption-preflight/srt-upload-troubleshooting.html#reversed-srt-time','SRT','Separate zero-length subtitles from reversed times','区分零时长和起止时间颠倒的字幕（英文）'),
  ('/caption-preflight/checklist-sample.html#ffprobe-srt-duration','SRT','Compare the final subtitle with the video length from ffprobe','用 ffprobe 核对末条字幕与成片时长（英文）'),
  ('/tools/ffprobe-chapter-boundary-audit/#m4b-readback-example','M4B','Compare detached chapter metadata with the final M4B audiobook','对照有声书章节元数据与最终 M4B 文件（英文）'),
  ('/caption-preflight/#maximum-duration','SRT','Check how long each subtitle stays on screen','核对每条字幕是否超过最长显示时长（英文）'),
  ('/collections/media/json-feed-release-readback.html','JSON','Check a JSON Feed that skips items or loops','排查 JSON Feed 缺条目或循环翻页（英文）'),
  ('/collections/media/mkv-subtitle-flags-handoff.html','MKV','Check default and forced subtitle flags','检查默认与强制字幕轨标记（英文）'),
 ],
}
handoff_examples={
 'print':('gallery-row-layout','right-clearance-example','Space frames around a wall switch','为墙面开关预留位置'),
 'caption':('sequence-gap-list','worked-example','Export missing EXR frame ranges','导出 EXR 缺帧区间'),
 'route':('refund-unit-ceiling','worked-example','Export over-limit return requests','导出超量退货复核单'),
}
def collection_path(lang,group):
 return ('/zh' if lang=='zh' else '')+f'/collections/{collections[group][0]}/'
paths=(
 ('epub-voice-path', 'Find gaps in EPUB read-aloud audio', '查找 EPUB 朗读音频间隙', 'tools/epub-smil-audio-clip-continuity-review', 'Check the declared total duration separately', '另查声明的有声书总时长', 'tools/epub-overlay-duration-total-tieout'),
 ('zip-folder-path', 'Check ZIP names against a folder', '解压前对比 ZIP 与目标文件夹', 'tools/zip-delivery-case-collision-review', 'Names look garbled? Inspect the UTF-8 flag', '文件名乱码？检查 UTF-8 标记', 'tools/zip-filename-utf8-flag-review'),
 ('migration-path','Compare two redirect exports','对比两份跳转表','redirect-desk/compare',
  'Then group conflicts for merchant approval','再把冲突整理成商家签核表','redirect-desk/signoff'),
 ('print-path','Check which print sizes fit','检查图片适用的印刷尺寸','print-size-check',
  'Need bleed? Calculate the artboard separately','需要出血？另算画板尺寸','tools/asymmetric-bleed-artboard'),
 ('caption-path','Check an SRT before delivery','交付前预检 SRT','caption-preflight',
  'Convert to UTF-8 if your importer requires it','若导入方要求 UTF-8，再转换编码','caption-preflight/utf8'),
 ('caption-cue-identity-path','Locate repeated WebVTT cue IDs','定位 WebVTT 字幕标识重复','tools/webvtt-cue-identifier-uniqueness-review',
  'Review karaoke cue timestamps separately','另查卡拉 OK 字幕行内时间','tools/webvtt-inline-timestamp-window'),
)
def save(rel,txt):
 p=OUT/rel;data=txt.encode('utf-8')
 try:
  if p.read_bytes()==data:return
 except FileNotFoundError:
  pass
 p.parent.mkdir(parents=True,exist_ok=True);tmp=p.with_name(f'{p.name}.new-{os.getpid()}');tmp.write_bytes(data);tmp.replace(p)
def page(lang,selected=None):
 en=lang=='en'
 def l(a,b):return a if en else b
 def link(x):return item_url(x)
 included=homepage_items() if selected is None else [x for x in items if x['theme']==selected]
 cards=[];filters=[];guides=[]
 if selected=='route' and (OUT/'tools/csv-import-receipt-key-tieout/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/csv-import-receipt-key-tieout/#worked-example"><small>CSV</small><span>{l("Find a missing row after a successful CSV import","复现 CSV 导入成功但导出少一行（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/woo-flat-rate-class-coverage/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/woo-flat-rate-class-coverage/#maintenance-workflow"><small>WooCommerce</small><span>{l("Find missing flat-rate shipping class costs by zone","按配送区域查找漏配的 WooCommerce 固定运费（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected in ('print','caption') and (OUT/'tools/proof-contact-sheet-index/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/proof-contact-sheet-index/#example"><small>PHOTO</small><span>{l("Find filenames from proof sheet page, row and column","按校样页码、行号和列号反查选片文件名（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/'print-size-check/metric-frame-guide.html').is_file():
  guides.append(f'<a class="guide" href="/print-size-check/metric-frame-guide.html#a1-a2-photo-print"><small>A2</small><span>{l("Check A2 photo pixels, crop and bleed","核对 A2 照片像素、裁切和出血（英文）")}</span><b aria-hidden="true">↗</b></a>')
  if 'id="gimp-poster-fit-proof"' in (OUT/'print-size-check/metric-frame-guide.html').read_text(encoding='utf-8'):
   guides.append(f'<a class="guide" href="/print-size-check/metric-frame-guide.html#gimp-poster-fit-proof"><small>GIMP</small><span>{l("See what changing PPI, cropping and borders do to the file","实测改 PPI、裁切与留边如何改变文件（英文）")}</span><b aria-hidden="true">↗</b></a>')
 for i,x in enumerate(included,1):
  slug=html.escape(x['slug'],quote=True);name=html.escape(x['name'] if en else x.get('zhName',x['name']));cat,title,desc,g=map(html.escape,x[lang]);url=html.escape(link(x),quote=True);idx=f'{i:02}'
  icon=f'<span class="icon {x["theme"]}" aria-hidden="true"></span>'
  job=f'<p class="job">{title}</p>' if title else ''
  # Visible text and the alternate title are already searched by filter.js.
  hidden_terms=x['zh' if en else 'en'][2] if duplicated_tags(x) else x['tags']
  search_text=html.escape(hidden_terms,quote=True); terms=html.escape(aliases.get(x['slug'],''),quote=True)
  en_name=x['name']; zh_name=x.get('zhName',en_name)
  alias_attr=f' data-aliases="{terms}"' if terms else ''
  alternate=html.escape(zh_name if en else en_name,quote=True)
  name_attr=f' data-name-{"zh" if en else "en"}="{alternate}"' if en_name!=zh_name else ''
  tasks=json.dumps(task_phrases[x['slug']],ensure_ascii=False,separators=(',',':')) if x['slug'] in task_phrases else ''
  task_attr=(" data-task-phrases='"+html.escape(tasks,quote=False).replace("'",'&#39;')+"'") if tasks else ''
  sample=''
  if x['slug'] in bulk_slugs:
   fragment=x['exampleFragment']
   label=l('Try mismatch example','试用错位示例') if x['slug']=='tools/bilingual-cue-pairer' else l('Try example','试用示例')
   sample=f'<a class="try-example" href="{url}#{fragment}" aria-label="{label}: {name}">{label}</a>'
  # One descriptive link per tool. The example is intentionally a separate action.
  cards.append(f'<article class="card" data-tool="{slug}" data-category="{x["theme"]}" data-tags="{search_text}"{alias_attr}{name_attr}{task_attr}><div class="cardhead">{icon}<small>{idx} / {html.escape(x["format"])}</small></div><p class="category">{cat}</p><h3><a class="go" href="{url}">{name}</a></h3>{job}<p class="desc">{desc}</p>{sample}</article>')
  if x.get('guide') and g:
   u=html.escape(urljoin(link(x),x['guide']),quote=True)
   guides.append(f'<a class="guide" href="{u}"><small>{idx}</small><span>{g}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route':
  guides.append(f'<a class="guide" href="/redirect-desk/check.html#paste-csv"><small>Shopify</small><span>{l("Check Shopify redirect loops from Excel or Google Sheets","粘贴 Excel 或 Google 表格，检查 Shopify 跳转循环（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected in (None,'route') and (OUT/inventory_guide.lstrip('/')).is_file():
  guides.append(f'<a class="guide" href="{inventory_guide}"><small>CSV</small><span>{l("Count, availability, and bin transfer","库存盘点、可售核算和库位补货（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/shopify_write_guide.lstrip('/')).is_file():
  guide_url=shopify_write_guide+('#zh-note' if lang=='zh' else '')
  guides.append(f'<a class="guide" href="{guide_url}"><small>API</small><span>{l("Investigate a Shopify inventory old-value mismatch","排查 Shopify 库存旧值不符")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route':
  for url,anchor,kind,en_title,zh_title in (
   ('/collections/commerce/pwa-open-with-handoff.html','declaration','PWA','Diagnose a PWA missing from Open with','排查已安装的 PWA 为何未出现在打开方式中（英文）'),
   ('/collections/commerce/csv-duplicate-header-case.html','papaparse-transform-header-suffix','CSV','Reproduce a Papa Parse header suffix that overwrites a value','复现 Papa Parse 表头改名后覆盖原列值（英文）'),
   ('/collections/commerce/csv-duplicate-header-case.html','pandas-literal-tsv-header','TSV','Check whether pandas converted distinct TSV headings into duplicates','排查 pandas 将不同 TSV 表头读成重复列名（英文）'),
   ('/collections/print/pdf-column-reading-order-proof.html','invoice-amount-readback','PDF','Find wrong invoice line amounts even when the totals match','发票总额相同也要核对明细金额（英文）'),
   (soft404_guide,'redirect-section-bookmark','HTTP','Verify whether a redirect preserves or loses a bookmarked section','核对重定向后是否保留原页面锚点（英文）'),
  ):
   source=OUT/url.lstrip('/')
   if source.is_file() and f'id="{anchor}"' in source.read_text(encoding='utf-8'):
    guides.append(f'<a class="guide" href="{url}#{anchor}"><small>{kind}</small><span>{l(en_title,zh_title)}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/stripe-charge-amount-handoff.html').is_file():
  stripe_guide='/collections/commerce/stripe-charge-amount-handoff.html'+('#zh-note' if lang=='zh' else '')
  guides.append(f'<a class="guide" href="{stripe_guide}"><small>CSV</small><span>{l("Share Stripe amount findings without sharing prices","用脱敏 CSV 交接 Stripe 金额异常")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/paypal_guide.lstrip('/')).is_file():
  paypal_url=paypal_guide+('#zh-note' if lang=='zh' else '')
  guides.append(f'<a class="guide" href="{paypal_url}"><small>CSV</small><span>{l("Hand off missing PayPal capture fees","交接 PayPal 捕获手续费异常")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="{paypal_guide}#net-vs-receivable"><small>JSON</small><span>{l("Distinguish PayPal net from the amount credited after FX","区分 PayPal 原币净额和换汇后入账金额（英文）")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="{paypal_guide}#partial-refund"><small>JSON</small><span>{l("Investigate PayPal orders stuck on partially refunded","排查 PayPal 订单为何仍显示部分退款（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'receipt-gap-review/workflow-invite.html').is_file():
  guides.append(f'<a class="guide" href="/receipt-gap-review/workflow-invite.html#blank-client-request"><small>CSV</small><span>{l("Request missing month-end receipts without sending the ledger","月结催收缺失票据：客户跟进模板（英文）")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="/receipt-gap-review/workflow-invite.html#receipt-index-template"><small>CSV</small><span>{l("Build a private receipt index from documents","用空白 CSV 整理票据清单（英文）")}</span><b aria-hidden="true">↗</b></a>')
  if (OUT/'tools/bank-statement-export-balance-tieout/index.html').is_file():
   guides.append(f'<a class="guide" href="/receipt-gap-review/workflow-invite.html#bank-export-repeated-id"><small>CSV</small><span>{l("Find repeated bank CSV transaction IDs without dropping rows","查银行流水重复交易 ID，保留原始记录（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/dispatch-receipt-cutoff-proof.html').is_file():
  guides.append(f'<a class="guide" href="/collections/commerce/dispatch-receipt-cutoff-proof.html{l("#worked-example","#zh")}"><small>CSV</small><span>{l("Separate dispatched units from on-time accepted receipts","区分发齐、签收迟到和缺少签收证据")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/google-noindex-header-meta-check/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/google-noindex-header-meta-check/#noindex-inputs"><small>SEO</small><span>{l("Check saved HTTP headers and HTML for noindex","导入响应头与 HTML 检查 noindex")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="/tools/google-noindex-header-meta-check/#example"><small>SEO</small><span>{l("Troubleshoot Search Console excluded by noindex","排查 Search Console 被 noindex 排除")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/canonical-header-html-conflict-check/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/canonical-header-html-conflict-check/#canonical-inputs"><small>SEO</small><span>{l("Compare canonical declarations in your saved HTML and headers","导入本地 HTML 与响应头核对 canonical")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="/tools/canonical-header-html-conflict-check/#example"><small>SEO</small><span>{l("Find duplicate or conflicting canonical URLs","检查页面是否声明两个不同的 canonical")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/google-robots-txt-fetch-status-check/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/google-robots-txt-fetch-status-check/#example"><small>SEO</small><span>{l("Distinguish a robots.txt fetch failure from a crawl rule","区分 robots.txt 抓取失败和规则限制")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/robots-txt-user-agent-group-check/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/robots-txt-user-agent-group-check/#example"><small>SEO</small><span>{l("Find a Disallow rule shared by multiple robots.txt agents","检查 robots.txt 哪些爬虫共用 Disallow")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/googlebot-robots-path-match/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/googlebot-robots-path-match/#robots-path-inputs"><small>SEO</small><span>{l("Find the robots.txt rule that blocks a sitemap URL","定位阻止站点地图网址的 robots.txt 规则")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/redirect-utm-hop-check/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/redirect-utm-hop-check/#utm-hop-inputs"><small>UTM</small><span>{l("Find where a redirect drops campaign tags, without sharing the HAR","定位丢失 UTM 的跳转，不必共享原始 HAR（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/sitemap-redirect-canonical-capture-check/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/sitemap-redirect-canonical-capture-check/#sitemap-audit-inputs"><small>SEO</small><span>{l("Open a sitemap and crawl capture to find old redirect URLs","导入站点地图与抓取表，找出仍在提交的旧跳转地址")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/sitemap-index-child-placement-check/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/sitemap-index-child-placement-check/#example"><small>SEO</small><span>{l("Review nested or misplaced child sitemaps","核对嵌套索引与子站点地图位置")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/sitemap-hreflang-return-link-check/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/sitemap-hreflang-return-link-check/#hreflang-inputs"><small>SEO</small><span>{l("Find missing hreflang return links in a multilingual sitemap","核对多语言站点地图的 hreflang 回链")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/sitemap-lastmod-change-review/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/sitemap-lastmod-change-review/#lastmod-inputs"><small>SEO</small><span>{l("Compare sitemap lastmod before and after a release","核对发布前后 sitemap 的 lastmod 变化")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/soft-404-evidence-check/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/soft-404-evidence-check/#soft-404-inputs"><small>SEO</small><span>{l("Check whether HTTP 200 is serving a not-found page","核对返回 HTTP 200 的页面是否实际显示找不到")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/soft404_guide.lstrip('/')).is_file():
  url=soft404_guide+('' if en else '#zh-note')
  guides.append(f'<a class="guide" href="{url}"><small>SEO</small><span>{l("Troubleshoot a soft 404 after moving a site","排查迁站后返回 200 的找不到页面")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="{soft404_guide}#cloudflare-bulk-redirect-csv"><small>CSV</small><span>{l("Check a Cloudflare Bulk Redirects CSV before launch","上线前核对 Cloudflare 批量重定向 CSV（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/r-read-csv-duplicate-column-names.html').is_file():
  guides.append(f'<a class="guide" href="/collections/commerce/r-read-csv-duplicate-column-names.html#reproduce"><small>R</small><span>{l("Reproduce duplicate CSV column names in base R","复现 R read.csv 的重复列名重命名（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'tools/redirect-utm-hop-check/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/redirect-utm-hop-check/#utm-hop-inputs"><small>UTM</small><span>{l("Find which redirect dropped a campaign tag","找出跳转链中丢失活动参数的那一跳")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/stripe-invoice-line-pagination.html').is_file():
  invoice_guide='/collections/commerce/stripe-invoice-line-pagination.html'+('#zh-note' if lang=='zh' else '')
  guides.append(f'<a class="guide" href="{invoice_guide}"><small>JSON</small><span>{l("Find overlapping Stripe invoice line pages","查找 Stripe 发票分页的重复行")}</span><b aria-hidden="true">↗</b></a>')
 if selected in (None,'caption') and (OUT/webvtt_guide.lstrip('/')).is_file():
  guides.append(f'<a class="guide" href="{webvtt_guide}"><small>VTT</small><span>{l("Add or troubleshoot WebVTT captions in HTML video","添加或排查网页视频的 WebVTT 字幕（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/delivery_manifest_guide.lstrip('/')).is_file():
  guides.append(f'<a class="guide" href="{delivery_manifest_guide}"><small>SHA</small><span>{l("Review two SHA-256 delivery manifests","复核两份 SHA-256 交付清单（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/'collections/media/vod-package-and-color-handoff.html').is_file():
  guides.append(f'<a class="guide" href="/collections/media/vod-package-and-color-handoff.html"><small>VOD</small><span>{l("Review VOD playlist timing and video tags","复核点播播放清单与视频色彩标记（英文）")}</span><b aria-hidden="true">↗</b></a>')
  if (OUT/'tools/mp4-elst-leading-empty-edit-review/index.html').is_file():
   guides.append(f'<a class="guide" href="/collections/media/vod-package-and-color-handoff.html#mp4-leading-edit"><small>MP4</small><span>{l("Check a declared gap before blaming encoded black frames","排查 MP4 开头黑屏：区分空编辑和编码黑帧")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/'collections/media/gif-loop-playback-troubleshooting.html').is_file():
  guides.append(f'<a class="guide" href="/collections/media/gif-loop-playback-troubleshooting.html"><small>GIF</small><span>{l("Troubleshoot a GIF that keeps looping","排查 GIF 动图为何无限循环（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/'collections/media/hls-joc-signaling-preview.html').is_file():
  guides.append(f'<a class="guide" href="/collections/media/hls-joc-signaling-preview.html"><small>HLS</small><span>{l("Read back JOC signaling separately from audio group references","把 JOC 声明与音轨分组引用分开核对")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/'collections/media/srt-revision-handoff.html').is_file():
  guides.append(f'<a class="guide" href="/collections/media/srt-revision-handoff.html"><small>SRT</small><span>{l("Compare two SRT revisions without renumbering noise","排除序号干扰，核对两版 SRT（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/'collections/media/portrait-mp4-orientation-handoff.html').is_file():
  portrait_guide='/collections/media/portrait-mp4-orientation-handoff.html'+('#zh-note' if not en else '')
  guides.append(f'<a class="guide" href="{portrait_guide}"><small>MP4</small><span>{l("Check portrait MP4 dimensions before caption handoff","交付前核对竖屏 MP4 原始尺寸和旋转")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/'collections/media/podcast-migration-missing-episode.html').is_file():
  podcast_guide='/collections/media/podcast-migration-missing-episode.html'+('#zh-note' if lang=='zh' else '')
  guides.append(f'<a class="guide" href="{podcast_guide}"><small>RSS</small><span>{l("Troubleshoot a missing podcast episode after migration","排查播客迁移后缺集或不能拖动")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/'collections/media/moodle-video-caption-check.html').is_file():
  guides.append(f'<a class="guide" href="/collections/media/moodle-video-caption-check.html"><small>VTT</small><span>{l("Check video captions in the Moodle learner view","在 Moodle 学员视角复核视频字幕（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/'caption-preflight/srt-delivery-student.html').is_file():
  guides.append(f'<a class="guide" href="/caption-preflight/srt-delivery-student.html"><small>SRT</small><span>{l("Assign a 10-minute caption handoff exercise","布置 10 分钟字幕交付练习：无答案学生版（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/'tools/flac-vorbis-comment-block-review/index.html').is_file():
  guides.append(f'<a class="guide" href="{delivery_manifest_guide}#flac-comment-blocks"><small>FLAC</small><span>{l("Check why two FLAC readers show different tags","排查两个 FLAC 播放器显示不同标签")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='caption' and (OUT/'collections/media/scorm-zip-launch-triage.html').is_file():
  guides.append(f'<a class="guide" href="/collections/media/scorm-zip-launch-triage.html"><small>SCORM</small><span>{l("Triage a SCORM launch failure","排查 SCORM 课程启动失败（英文）")}</span><b aria-hidden="true">↗</b></a>')
  if (OUT/'tools/canvas-imscc-question-bank-inventory/index.html').is_file():
   guides.append(f'<a class="guide" href="/collections/media/scorm-zip-launch-triage.html#canvas-question-banks"><small>IMSCC</small><span>{l("Check what Canvas exported before importing question banks","迁移 Canvas 课程前核对导出的独立题库")}</span><b aria-hidden="true">↗</b></a>')
 if selected in (None,'print') and (OUT/booklet_guide.lstrip('/')).is_file():
  guides.append(f'<a class="guide" href="{booklet_guide}"><small>16P</small><span>{l("Proof a 16-page folded booklet","复核 16 页骑马钉打样（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/bound_bleed_guide.lstrip('/')).is_file():
  url=bound_bleed_guide+('#zh-note' if not en else '')
  guides.append(f'<a class="guide" href="{url}"><small>PDF</small><span>{l("Find missing outside bleed on even pages","定位书籍偶数页外侧出血不足")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/cover_reserve_guide.lstrip('/')).is_file():
  url=cover_reserve_guide+('#zh-note' if not en else '')
  guides.append(f'<a class="guide" href="{url}"><small>PDF</small><span>{l("Check the barcode reserve on a paperback cover","检查平装封面的条码空位")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/'collections/print/ifc-revision-id-handoff.html').is_file():
  ifc_guide='/collections/print/ifc-revision-id-handoff.html'+('#zh-note' if lang=='zh' else '')
  guides.append(f'<a class="guide" href="{ifc_guide}"><small>IFC</small><span>{l("Check GlobalIds across IFC revisions","核对 IFC 两版中的构件标识")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/drawing_bookmark_guide.lstrip('/')).is_file():
  url=drawing_bookmark_guide+('#zh-note' if not en else '')
  guides.append(f'<a class="guide" href="{url}"><small>PDF</small><span>{l("Check whether a drawing bookmark opens the right sheet","复核施工图 PDF 书签是否跳到对应图纸")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/reorder_labels_guide.lstrip('/')).is_file():
  url=reorder_labels_guide+('#zh-note' if not en else '#worked-example')
  guides.append(f'<a class="guide" href="{url}"><small>PDF</small><span>{l("Check navigation labels after moving PDF pages","核对 PDF 重排后的导航页标签")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/'collections/print/font-and-spot-plate-handoff.html').is_file():
  guides.append(f'<a class="guide" href="/collections/print/font-and-spot-plate-handoff.html"><small>PDF</small><span>{l("Read back PDF fonts and spot plate names","复核成品 PDF 字体与专色版名称（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/'collections/print/pdf-text-extraction-proof.html').is_file():
  guides.append(f'<a class="guide" href="/collections/print/pdf-text-extraction-proof.html"><small>TXT</small><span>{l("Proof PDF-to-text output with three sample PDFs","用三份样例复核 PDF 转 TXT（英文）")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="/collections/print/pdf-text-extraction-proof.html#pdf-filename-row-coverage"><small>CSV</small><span>{l("Find missing and duplicate PDF filenames in an Excel handoff","按文件名核对 PDF 转 Excel 的漏项和重复项（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/'collections/print/pptx-slide-size-and-notes-preview.html').is_file():
  route='/collections/print/pptx-slide-size-and-notes-preview.html'+('' if en else '#zh')
  guides.append(f'<a class="guide" href="{route}"><small>PPTX</small><span>{l("Compare two 16:9 PowerPoint exports and check speaker notes separately","对照两个 16:9 的 PPTX，并单独复核讲者备注")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/'collections/print/pdf-form-tab-order-check.html').is_file():
  guides.append(f'<a class="guide" href="/collections/print/pdf-form-tab-order-check.html"><small>PDF</small><span>{l("Check fillable PDF keyboard order with two practice forms","用两份表单练习核对 PDF 的 Tab 焦点顺序（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/'tools/svg-import-scale-review/index.html').is_file():
  guides.append(f'<a class="guide" href="/tools/svg-import-scale-review/#svg-90-vs-96"><small>SVG</small><span>{l("Why an SVG viewport imports larger at 90 rather than 96 px/in","排查 SVG 导入变大：90 与 96 像素每英寸（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/'collections/print/epub-container-and-isbn-handoff.html').is_file():
  guides.append(f'<a class="guide" href="/collections/print/epub-container-and-isbn-handoff.html#rsc-005-meta"><small>RSC-005</small><span>{l("Compare two EPUBs with one XHTML encoding declaration error","对照 XHTML 编码声明修复前后的电子书（英文）")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="/collections/print/epub-container-and-isbn-handoff.html#xml-characters"><small>RSC-016</small><span>{l("Find an invisible XML character in an EPUB export","定位 EPUB 导出中的不可见非法字符（英文）")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="/collections/print/epub-container-and-isbn-handoff.html"><small>EPUB</small><span>{l("Check an EPUB container prefix and assigned ISBN","复核 EPUB 封装开头和分销书号（英文）")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="/collections/print/epub-container-and-isbn-handoff.html#navigation-declarations"><small>OPF</small><span>{l("Troubleshoot a missing EPUB table of contents","排查 EPUB 缺目录（英文）")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="/collections/print/epub-container-and-isbn-handoff.html#navigation-broken-heading"><small>RSC-012</small><span>{l("Find why an EPUB TOC link misses its heading","排查 EPUB 目录链接跳不到标题")}</span><b aria-hidden="true">↗</b></a>')
 if selected in (None,'route') and (OUT/'collections/commerce/localization-export-handoff.html').is_file():
  url='/collections/commerce/localization-export-handoff.html'+('' if en else '#zh-note')
  guides.append(f'<a class="guide" href="{url}"><small>L10N</small><span>{l("Choose an XLIFF or Gettext export check","按 XLIFF 或 Gettext 文件选择交付核对")}</span><b aria-hidden="true">↗</b></a>')
 for route,kind,en_title,zh_title in guide_routes.get(selected,[]):
  # URL fragments name sections, not files. Directory routes serve index.html.
  target=route.partition('#')[0].lstrip('/')
  if (OUT/target/'index.html' if target.endswith('/') else OUT/target).is_file():
   guides.append(f'<a class="guide" href="{route}"><small>{kind}</small><span>{l(en_title,zh_title)}</span><b aria-hidden="true">↗</b></a>')
 if selected=='print' and (OUT/'collections/print/pdf-column-reading-order-proof.html').is_file():
  guides.append(f'<a class="guide" href="/collections/print/pdf-column-reading-order-proof.html#pdf-table-header-tags"><small>PDF</small><span>{l("Compare visible PDF table headings with their tags","核对 PDF 表头的可见文字与语义标签")}</span><b aria-hidden="true">↗</b></a>')
  guides.append(f'<a class="guide" href="/collections/print/pdf-column-reading-order-proof.html#table-continuation"><small>CSV</small><span>{l("Check PDF continuation rows that lost their headers","核对 PDF 续页漏行和 CSV 串列")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/questionnaire-full-page-capture-handoff.html').is_file():
  guides.append(f'<a class="guide" href="/collections/commerce/questionnaire-full-page-capture-handoff.html"><small>QA</small><span>{l("Capture a questionnaire on desktop and mobile","桌面与手机问卷截图交付（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/split-shipment-invoice-handoff.html').is_file():
  guides.append(f'<a class="guide" href="/collections/commerce/split-shipment-invoice-handoff.html"><small>TSV</small><span>{l("Review tracking and billed weight separately","分开核对运单号和计费重量（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/stock-import-and-lot-delivery.html').is_file():
  guides.append(f'<a class="guide" href="/collections/commerce/stock-import-and-lot-delivery.html"><small>WMS</small><span>{l("Review stock imports and lot shelf life at receipt","复核库存导入及收货剩余效期（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/variant-media-and-catalog-prices.html').is_file():
  guides.append(f'<a class="guide" href="/collections/commerce/variant-media-and-catalog-prices.html"><small>CSV</small><span>{l("Read back variant images and catalog fixed prices","回读变体配图和市场目录固定价（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/magento-website-assignment-preview.html').is_file():
  url='/collections/commerce/magento-website-assignment-preview.html'+('' if en else '#zh')
  guides.append(f'<a class="guide" href="{url}"><small>CSV</small><span>{l("Check which Magento websites got each SKU","复核 SKU 分配到的 Magento 站点")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/marketplace-listing-before-and-after.html').is_file():
  guides.append(f'<a class="guide" href="/collections/commerce/marketplace-listing-before-and-after.html"><small>JSON</small><span>{l("Check eBay draft fields and Amazon feed issues","复核 eBay 草稿字段与 Amazon Feed 问题（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected=='route' and (OUT/'collections/commerce/merchant-price-handoff.html').is_file():
  guides.append(f'<a class="guide" href="/collections/commerce/merchant-price-handoff.html"><small>FEED</small><span>{l("Compare one ad price with storefront and checkout","复核一个商品变体的 Feed、落地页和结账价（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected in (None,'route') and (OUT/'collections/commerce/pcb-bom-and-placement-handoff.html').is_file():
  guides.append(f'<a class="guide" href="/collections/commerce/pcb-bom-and-placement-handoff.html"><small>PCB</small><span>{l("Review PCB assembly designators and coordinates","复核 PCB 装配位号与贴装坐标（英文）")}</span><b aria-hidden="true">↗</b></a>')
 if selected in handoff_examples:
  tool,bookmark,en_label,zh_label=handoff_examples[selected]
  if (OUT/'tools'/tool/'index.html').is_file():
   guides.append(f'<a class="guide" href="/tools/{tool}/#{bookmark}"><small>CSV</small><span>{l(en_label,zh_label)}</span><b aria-hidden="true">↗</b></a>')
 for group,(en_label,zh_label) in groups.items():
  group_count=sum(x['theme']==group for x in items)
  filters.append(f'<button type="button" data-filter="{group}" aria-pressed="false">{l(en_label,zh_label)} ({group_count})</button>')
 by_slug={x['slug']:x for x in included}
 path_cards=[]
 for id_,title_en,title_zh,first,next_en,next_zh,second in paths:
  if first not in by_slug or second not in by_slug:
   continue
  first_url=html.escape(link(by_slug[first]),quote=True)
  second_url=html.escape(link(by_slug[second]),quote=True)
  path_cards.append(f'<li id="{id_}"><a class="path-start" href="{first_url}">{html.escape(l(title_en,title_zh))}</a><a href="{second_url}">{html.escape(l(next_en,next_zh))}</a></li>')
 home=l('/','/zh/');en_path='/';zh_path='/zh/';heading=l('Tools for the final check.','交付前，再检查一遍。');title=l('Free CSV, redirect, print and subtitle tools · Kit','Kit 免费工具｜CSV 表格、网址跳转、印刷与字幕检查');intro=l(f'{len(items)} local tools for commerce, print and media delivery. Open any tool or start with its sample; no sign-up required.',f'{len(items)} 个电商、印刷与媒体交付工具。点击即可使用，也可以先运行示例，无需注册。')
 if selected:
  en_path=collection_path('en',selected);zh_path=collection_path('zh',selected)
  heading=l(*groups[selected]);title=f'{heading} · Kit'
  _,desc_en,desc_zh=collections[selected]
  intro=l(f'{len(included)} free browser tools. {desc_en} No sign-up.',f'{len(included)} 个免费浏览器工具。{desc_zh}无需注册。')
 # Keep navigation usable without JS; metadata uses the same words without markup.
 intro_html=html.escape(intro)
 if selected in (None,'route'):
  tasks=[
   ('/redirect-desk/check.html','a Shopify redirect CSV','Shopify 跳转表'),
   ('/tools/csv-import-header-collision-review/#csv-local-input','duplicate CSV headers','CSV 重复表头'),
  ]
  if selected=='route':
   tasks.extend([('/tools/xlsx-workbook-date-system-readback/','Excel date settings','Excel 日期系统'),
                 ('/redirect-desk/compare.html','changes between two redirect maps','两版跳转表的差异')])
  else:
   tasks.extend([('/print-size-check/','print sizes','印刷尺寸'),('/caption-preflight/','SRT timing','SRT 字幕时间轴')])
  def describe(with_links):
   labels=[f'<a href="{url}">{l(a,b)}</a>' if with_links else l(a,b) for url,a,b in tasks]
   if en:
    return f'{len(included)} free browser tools. Check '+', '.join(labels[:-1])+', or '+labels[-1]+'. No sign-up.'
   return f'{len(included)} 个免费浏览器工具。检查'+'、'.join(labels[:-1])+'或'+labels[-1]+'，无需注册。'
  intro=describe(False)
  intro_html=describe(True)
 if selected=='print' and (OUT/'print-size-check/collection-guide-sample.html').is_file():
  single=l('one image','单张图片')
  batch=l('up to 10 images or 50 spreadsheet rows','一次检查最多 10 张图片或 50 行表格数据')
  def print_intro(one,many):
   return l(f'{len(included)} free browser tools. Check print sizes for {one} or {many}. Review bleed, paper and booklet layouts. No sign-up.',
            f'{len(included)} 个免费浏览器工具。核对{one}的印刷尺寸，或{many}。也可查出血、用纸和书册拼版。无需注册。')
  intro=print_intro(single,batch)
  intro_html=print_intro(f'<a href="/print-size-check/">{single}</a>',
                         f'<a href="/print-size-check/collection-guide-sample.html#worksheet-brief">{batch}</a>')
 path=l(en_path,zh_path);other=l(zh_path,en_path)
 media_shortcuts=''
 if selected=='caption':
  quick_tasks=(
   ('/caption-preflight/#caption-input-heading','Check SRT timing','检查 SRT 时间轴'),
   ('/caption-preflight/utf8/#convert-title','Convert SRT to UTF-8','将 SRT 转为 UTF-8'),
   ('/tools/srt-webvtt-export/#webvtt-srt-file','Export WebVTT','导出 WebVTT'),
   ('/tools/webvtt-cue-time-order-review/#tool-vtt-file','Check WebVTT timing','检查 WebVTT 时间轴'),
  )
  available=[(url,label_en,label_zh) for url,label_en,label_zh in quick_tasks
             if (OUT/url.split('#',1)[0].lstrip('/')/'index.html').is_file()]
  if available:
   links=' · '.join(f'<a href="{url.replace("#","?via=kit-media-directory#",1)}">{l(label_en,label_zh)}</a>'
                   for url,label_en,label_zh in available)
   local_note=l('Open an SRT or WebVTT file from your device. These checks and conversions run in your browser without uploading the subtitle file.',
                '从设备打开 SRT 或 WebVTT 文件。以下检查和转换直接在浏览器中完成，无需上传字幕文件。')
   media_shortcuts=f'<nav id="media-subtitle-shortcuts" aria-label="{l("Subtitle shortcuts","字幕快捷入口")}"><p>{local_note}</p><p>{links}</p></nav>'
 topic_feeds={
  'print':(('print-field-notes','Print Production','Follow print production examples (RSS)','订阅印刷生产示例（英文 RSS）'),),
  'caption':(('caption-field-notes','Caption Delivery','Follow SRT and WebVTT delivery examples (RSS)','订阅 SRT 与 WebVTT 交付示例（英文 RSS）'),),
  'route':(('migration-field-notes','Website Migration','Follow website migration examples (RSS)','订阅网站迁移示例（英文 RSS）'),
           ('bookkeeping-field-notes','Bookkeeping','Follow bookkeeping handoff examples (RSS)','订阅记账交接示例（英文 RSS）')),
 }
 available_feeds=[(f'/invitations/{slug}.rss',title,english,chinese)
                  for slug,title,english,chinese in topic_feeds.get(selected,())
                  if (OUT/f'invitations/{slug}.rss').is_file()]
 examples_follow=''.join(f'<p><a href="{href}">{l(english,chinese)}</a></p>'
                         for href,_,english,chinese in available_feeds)
 topic_feed_alternates=''.join(f'<link rel="alternate" type="application/rss+xml" title="Kit Field Notes: {title}" href="https://kit.chcbz.net{href}">'
                               for href,title,_,_ in available_feeds)
 collection_links=[]
 if selected:
  collection_links.append(f'<a href="{home}#tools">{l("All Kit tools","Kit 全部工具")}</a>')
 for group,label in groups.items():
  if group!=selected:
   collection_links.append(f'<a href="{collection_path(lang,group)}">{html.escape(l(*label))}</a>')
 collection_nav=f'<nav class="collection-links" aria-label="{l("Industry directories","行业目录")}">'+''.join(collection_links)+'</nav>'
 filter_controls='' if selected else f'<div class="filters" hidden><button type="button" data-filter="all" aria-pressed="true">{l("All tools","全部工具")}</button>{"".join(filters)}</div>'
 other_search=''
 if selected:
  index_path,revision,_=fallback_indexes[selected]
  other_search=f' data-directory-group="{selected}" data-directory-index="/{index_path}?v={revision}"'
 other_results=(f'<div class="other-directory"><button type="button" id="check-other-categories" aria-controls="other-directory-results" hidden>{l("Check other categories","查看其他分类")}</button><p id="other-directory-state" role="status" hidden></p><div id="other-directory-results" hidden><p id="other-directory-heading"></p><ul aria-labelledby="other-directory-heading"></ul></div><button type="button" id="retry-directory-index" hidden>{l("Retry other categories","重试其他分类")}</button></div>' if selected else '')
 browse_all=(f' <a href="{home}#tools" id="browse-all-tools">{l("Browse all tools","浏览全部工具")}</a>' if selected else '')
 collection_id=(('' if en else 'zh-')+collections[selected][0]+'-collection') if selected else ''
 analytics_main=f' data-kit-id="{collection_id}"' if selected else ''
 analytics='<script defer src="/portal-assets/analytics.js"></script>'
 if selected:
  analytics='<script defer src="/portal-assets/tool-analytics-v1.js?v=directory-pages1"></script>' if collection_id!='media-collection' else '<script defer src="/portal-assets/tool-analytics-v1.js?v=promoted-landings1"></script>'
 canonical=f'https://kit.chcbz.net{path}'
 og={ 'type':'website','site_name':'Kit','url':canonical,'locale':l('en_US','zh_CN'),
      'locale:alternate':l('zh_CN','en_US'),'title':title,'description':intro }
 has_share_card=(OUT/'portal-assets/share-card.png').is_file()
 if has_share_card:
  og.update({'image':'https://kit.chcbz.net/portal-assets/share-card.png','image:width':'1200',
             'image:height':'630','image:alt':l('Kit / CHCBZ field tools','Kit / CHCBZ 工具集')})
 sharing=''.join(f'<meta property="og:{key}" content="{html.escape(value,quote=True)}">' for key,value in og.items())
 if has_share_card:
  sharing+='<meta name="twitter:card" content="summary_large_image">'
 # The site name belongs to the subdomain root, not to each localized directory.
 site='https://kit.chcbz.net/'
 directory={'@type':'CollectionPage','@id':canonical+'#directory','url':canonical,
            'name':title,'inLanguage':l('en','zh-CN'),'isPartOf':{'@id':site+'#website'}}
 graph=[directory]
 if canonical==site:
  graph.insert(0,{'@type':'WebSite','@id':site+'#website','url':site,'name':og['site_name'],
                  'alternateName':['Kit / CHCBZ','kit.chcbz.net']})
 if selected:
  directory['breadcrumb']={'@type':'BreadcrumbList','itemListElement':[
   {'@type':'ListItem','position':1,'name':'Kit','item':urljoin(site,home)},
   {'@type':'ListItem','position':2,'name':heading,'item':canonical}]}
 data=json.dumps({'@context':'https://schema.org','@graph':graph},ensure_ascii=False,separators=(',',':'))
 sharing+='<script type="application/ld+json">'+data.replace('<',r'\u003c')+'</script>'
 return f'''<!doctype html><html lang="{l('en','zh-CN')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title><meta name="description" content="{html.escape(intro,quote=True)}">{sharing}<link rel="canonical" href="{canonical}"><link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg"><link rel="alternate" hreflang="en" href="https://kit.chcbz.net{en_path}"><link rel="alternate" hreflang="zh-CN" href="https://kit.chcbz.net{zh_path}"><link rel="alternate" hreflang="x-default" href="https://kit.chcbz.net{en_path}"><link rel="alternate" type="application/rss+xml" title="Kit Field Notes" href="https://kit.chcbz.net/invitations/field-notes.rss">{topic_feed_alternates}<link rel="stylesheet" href="/portal-assets/main.css?v={style_revision}"><script defer src="/portal-assets/filter.js?v={filter_revision}"></script>{analytics}</head><body><a href="#tools" class="skip">{l('Skip to tools','跳至工具')}</a>
<header><div class="bar"><a class="brand" href="{home}" aria-label="Kit"><span class="mark" aria-hidden="true">K</span> Kit<span class="brandtag"> / CHCBZ</span></a><nav><a href="#tools">{l('Directory','工具目录')}</a><a href="#examples">{l('Examples','使用示例')}</a><a class="language" lang="{l('zh-CN','en')}" href="{other}">{l('中文','English')}</a></nav></div></header>
<main{analytics_main}><section class="hero"><div><p class="eyebrow">CHCBZ &nbsp;/&nbsp; FIELD TOOLS</p><h1>{heading}</h1><p class="lead">{intro_html}</p><a class="herocta" href="#tools">{l('Browse the tools','浏览工具')} ↓</a></div><div class="drawing" aria-hidden="true"><div class="drawlabel">FIG. 01 — PREFLIGHT</div><svg viewBox="0 0 300 155" fill="none"><g stroke="#aac1a7" stroke-width="1.5" stroke-linejoin="round"><path d="m45 92 87-48 124 49-90 51z"/><path d="m45 75 87-48 124 49-90 51z" fill="#234d40"/><path d="m45 58 87-48 124 49-90 51z" fill="#396b53"/><path d="m62 57 71-39 105 42-72 40z" stroke-dasharray="3 4"/></g><path d="m111 56 25 15 46-25" stroke="#d0ef87" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg><div class="drawlabel right">CSV &nbsp; / &nbsp; IMG &nbsp; / &nbsp; SRT</div></div></section>
<section id="tools"{other_search}><div class="sectionhead"><div><p class="kicker">01 &nbsp;/&nbsp; INDEX</p><h2>{l('Tool directory','工具目录')}</h2></div><label class="search" hidden><span aria-hidden="true">⌕</span><input type="search" aria-label="{l('Search tools','搜索工具')}" placeholder="{l('Search tools or file types…','搜索名称、用途或文件类型…')}"></label></div>{filter_controls}
<div class="directory-start">{media_shortcuts}
<nav class="paths" aria-labelledby="paths-title"><h2 id="paths-title">{l('Start with a task','按当前任务开始')}</h2><ul>{''.join(path_cards)}</ul></nav>
{collection_nav}
</div>
{other_results}<p id="directory-count" class="directory-count" hidden></p><div class="grid" id="directory-grid">{''.join(cards)}</div><div id="directory-pager" class="directory-pager" hidden><button type="button" id="directory-more" aria-controls="directory-grid">{l("Show more","显示更多")}</button><button type="button" id="directory-all" aria-controls="directory-grid">{l("Show all","显示全部")}</button></div><p id="status" class="sr" role="status"></p><div id="empty" hidden><span id="no-tools">{(l('No matches in this category.','当前分类没有找到匹配的工具。') if selected else l('No tools match your search.','没有找到符合条件的工具。'))}</span> <button type="button" id="reset">{l('Clear filters','清除筛选')}</button>{browse_all}</div></section>
<section id="examples"><p class="kicker">02 &nbsp;/&nbsp; FIELD NOTES</p><h2>{l('Worked examples','使用示例')}</h2>{l('','<p>门户提供中文导航，工具界面、示例与导出报告目前为英文。</p>')}<div class="guides">{''.join(guides)}</div><p><a href="/invitations/#pilot-samples">{l('Browse handoff samples by task','按任务查看完整交付样张（英文）')}</a></p>{examples_follow}</section>
<footer><strong>Kit / CHCBZ</strong><span>{l('Local processing · No sign-up','本地处理 · 无需注册')}</span><a href="/invitations/">{l('Pilot invitations','试点邀请（英文）')}</a><a href="/invitations/field-notes.rss">{l('Worked examples (RSS)','使用示例 RSS（英文）')}</a><a href="/inquire/">{l('Pilot inquiries','服务询盘')}</a><a href="/privacy.html">{l('Privacy','隐私说明')}</a></footer></main></body></html>'''
if not args.sitemap_only:
 for asset in ('main.css','filter.js','analytics.js'):
  save('portal-assets/'+asset,(P/asset).read_text())
 save('favicon.svg',(P/'favicon.svg').read_text(encoding='utf-8'))
 # Preserve the full index for previously cached directory HTML.
 save('portal-assets/directory-search.json',search_index)
 for index_path,_,index in fallback_indexes.values():
  save(index_path,index)
 save('zh/index.html',page('zh'));save('index.html',page('en'))
collection_urls=[]
for lang in ('en','zh'):
 for group in collections:
  path=collection_path(lang,group)
  if not args.sitemap_only:
   save(path.lstrip('/')+'index.html',page(lang,group))
  collection_urls.append('https://kit.chcbz.net'+path)
if manifest.exists() and not args.directories_only:
 ns='http://www.sitemaps.org/schemas/sitemap/0.9'
 ET.register_namespace('',ns)
 tag=lambda k:'{'+ns+'}'+k
 sitemap=OUT/'sitemap.xml'
 source_sitemap=P/'sitemap-static.xml'
 tree=ET.parse(sitemap if sitemap.exists() else source_sitemap) if sitemap.exists() or source_sitemap.exists() else ET.ElementTree(ET.Element(tag('urlset')))
 root=tree.getroot()
 former_tools={}
 for node in list(root):
  location=node.findtext(tag('loc')) or ''
  if location.startswith('https://kit.chcbz.net/tools/'):
   former_tools.setdefault(location,node)
   root.remove(node)
 seen={node.findtext(tag('loc')) for node in root}
 for x in items:
  url='https://kit.chcbz.net'+x.get('url','/'+x['slug']+'/')
  if url not in seen:
   if url in former_tools:
    root.append(former_tools[url])
   else:
    ET.SubElement(ET.SubElement(root,tag('url')),tag('loc')).text=url
   seen.add(url)
 for url in collection_urls:
  if url not in seen:
   ET.SubElement(ET.SubElement(root,tag('url')),tag('loc')).text=url
   seen.add(url)
 for guide in (inventory_guide,shopify_write_guide,webvtt_guide,booklet_guide,bound_bleed_guide,cover_reserve_guide,drawing_bookmark_guide,reorder_labels_guide,soft404_guide,'/redirect-desk/verify-signoff.html',
               '/receipt-gap-review/workflow-invite.html','/receipt-gap-review/month-end-receipt-exercise.html',
               '/caption-preflight/srt-delivery-classroom.html','/caption-preflight/srt-delivery-student.html',bank_csv_guide,
               '/collections/media/adr-point-label-handoff.html',delivery_manifest_guide,
               '/collections/print/epub-primary-reading-order.html',
               '/collections/media/mkv-subtitle-flags-handoff.html',
               '/collections/commerce/refund-and-void-credit-handoff.html',
               '/collections/commerce/shopify-discount-code-triage.html',
               '/collections/commerce/dispatch-receipt-cutoff-proof.html',
               '/collections/print/booklet-creep-proof.html',
               '/collections/print/font-and-spot-plate-handoff.html',
               '/collections/print/pdf-text-extraction-proof.html',
               '/collections/print/pdf-column-reading-order-proof.html',
               '/collections/print/two-up-scan-slot-preview.html',
               '/collections/print/pdf-form-tab-order-check.html',
               '/collections/print/pdf-flatten-field-readback.html',
               '/collections/print/epub-container-and-isbn-handoff.html',
               '/collections/print/map-delivery-coordinate-readback.html',
               '/collections/print/maplibre-line-gradient-troubleshooting.html',
               '/collections/print/iiif-delivered-edge-tile-preview.html',
               '/collections/print/iiif-search-target-readback.html',
               '/collections/print/ifc-revision-id-handoff.html',
               '/collections/commerce/split-shipment-invoice-handoff.html',
               '/collections/commerce/parcel-weight-unit-preview.html',
               '/collections/commerce/questionnaire-full-page-capture-handoff.html',
               '/collections/commerce/stock-import-and-lot-delivery.html',
               '/collections/commerce/variant-media-and-catalog-prices.html',
               '/collections/commerce/magento-website-assignment-preview.html',
               '/collections/commerce/catalog-capture-product-link.html',
               '/collections/commerce/woocommerce-csv-update-identity.html',
               '/collections/commerce/merchant-package-and-offer-readback.html',
               '/collections/commerce/merchant-price-handoff.html',
               '/collections/commerce/stripe-charge-amount-handoff.html',paypal_guide,
               '/collections/commerce/shopify-sales-payout-bank-check.html',
               '/collections/commerce/stripe-invoice-line-pagination.html',
               '/collections/commerce/spreadsheet-export-readback.html',
               '/collections/commerce/supplier-statement-ap-exception-handoff.html',
               '/collections/commerce/timesheet-export-discrepancy-preview.html',
               '/collections/commerce/csv-duplicate-header-case.html',
               '/collections/commerce/csv-blank-records-pandas.html',
               '/collections/commerce/marketplace-listing-before-and-after.html',
               '/collections/commerce/pcb-bom-and-placement-handoff.html',
               '/collections/commerce/localization-export-handoff.html',
               '/collections/commerce/pwa-open-with-handoff.html',
               '/collections/media/vod-package-and-color-handoff.html',
               '/collections/media/gif-loop-playback-troubleshooting.html',
               '/collections/print/pptx-slide-size-and-notes-preview.html',
               '/collections/media/hls-joc-signaling-preview.html',
               '/collections/media/json-feed-release-readback.html',
               '/collections/media/podcast-migration-missing-episode.html',
               '/collections/media/srt-revision-handoff.html',
               '/collections/media/portrait-mp4-orientation-handoff.html',
               '/collections/media/moodle-video-caption-check.html',
               '/collections/media/scorm-zip-launch-triage.html',
               '/invitations/supplier-sku-review-sample.html','/invitations/npm-package-file-handoff.html'):
  guide_url='https://kit.chcbz.net'+guide
  if guide_url not in seen and (OUT/guide.lstrip('/')).is_file():
   ET.SubElement(ET.SubElement(root,tag('url')),tag('loc')).text=guide_url
 # Keep guides ahead of tools even when discovered on the first clean build.
 root[:]=sorted(root,key=lambda n:(n.findtext(tag('loc')) or '').startswith('https://kit.chcbz.net/tools/'))
 # Editorial dates only; a catalog rebuild is not a content update.
 editorial_updates={
  'https://kit.chcbz.net/tools/png-ihdr-sample-depth-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/json-patch-array-move-index-preview/':'2026-12-16',
  'https://kit.chcbz.net/tools/stripe-balance-transaction-fee-tieout/':'2026-12-16',
  'https://kit.chcbz.net/tools/mbtiles-zoom-coverage-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/wholesale-tier-order/':'2026-12-16',
  'https://kit.chcbz.net/tools/xml10-character-codepoint-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/stripe-charge-refund-cumulative-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/podcast-feed-guid-continuity/':'2026-12-16',
  'https://kit.chcbz.net/tools/json-schema-string-length-codepoint-review/':'2026-12-17',
  'https://kit.chcbz.net/tools/postgres-copy-csv-default-marker-review/':'2026-12-21',
  'https://kit.chcbz.net/tools/bundle-build-capacity/':'2026-12-20',
  'https://kit.chcbz.net/tools/bagit-custom-tag-coverage/':'2026-12-21',
  'https://kit.chcbz.net/collections/media/gif-loop-playback-troubleshooting.html':'2026-12-17',
  'https://kit.chcbz.net/tools/accept-language-quality-weight-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/anamorphic-display-ratio/':'2026-12-15',
  'https://kit.chcbz.net/tools/apng-frame-delay-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/avro-ocf-block-sync-marker-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/bank-csv-monthly-date-shift-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/bank-csv-transaction-id-overlap-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/bank-statement-export-balance-tieout/':'2026-12-15',
  'https://kit.chcbz.net/tools/catalog-product-gallery-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/catalog-shared-product-url-variant-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/center-crop-window/':'2026-12-15',
  'https://kit.chcbz.net/tools/concat-list-builder/':'2026-12-15',
  'https://kit.chcbz.net/tools/csv-field-edge-space-roundtrip-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/discount-stack-audit/':'2026-12-15',
  'https://kit.chcbz.net/tools/dns-name-wire-octet-budget/':'2026-12-15',
  'https://kit.chcbz.net/tools/dns-srv-priority-group-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/docx-section-body-twip-budget/':'2026-12-15',
  'https://kit.chcbz.net/tools/docx-table-repeating-header-readback/':'2026-12-18',
  'https://kit.chcbz.net/tools/docx-table-grid-width-tieout/':'2026-12-15',
  'https://kit.chcbz.net/tools/epub-toc-fragment-target-review/':'2026-12-17',
  'https://kit.chcbz.net/tools/ffprobe-audio-order-handoff/':'2026-12-15',
  'https://kit.chcbz.net/tools/ffprobe-av-endpoint-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/flac-cdda-cuesheet-sector-alignment/':'2026-12-16',
  'https://kit.chcbz.net/tools/flac-seekpoint-order-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/flac-seektable-metadata-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/flac-streaminfo-audio-field-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/geotiff-single-nodata-tag-fit/':'2026-12-14',
  'https://kit.chcbz.net/tools/gettext-mo-byte-order-revision/':'2026-12-14',
  'https://kit.chcbz.net/tools/gettext-mo-table-bounds-review/':'2026-12-14',
  'https://kit.chcbz.net/tools/gif-frame-disposal-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/gif-loop-extension-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/gs1-kilogram-ai-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/gs1-variable-price-ai-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/hls-discontinuity-anchor-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/hls-implicit-byte-range-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/hls-live-media-sequence-advance/':'2026-12-15',
  'https://kit.chcbz.net/tools/hls-live-window-removal-budget/':'2026-12-20',
  'https://kit.chcbz.net/tools/hls-program-date-time-anchor-drift/':'2026-12-20',
  'https://kit.chcbz.net/tools/hls-rendition-default-audit/':'2026-12-15',
  'https://kit.chcbz.net/tools/hls-variant-bandwidth-aggregate/':'2026-12-15',
  'https://kit.chcbz.net/tools/hls-variant-rendition-group-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/hls-vod-target-duration-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/hls-webvtt-align-to-presentation-anchor/':'2026-12-16',
  'https://kit.chcbz.net/tools/hls-webvtt-segment-cue-coverage/':'2026-12-15',
  'https://kit.chcbz.net/tools/wav-pcm-header-consistency/':'2026-12-16',
  'https://kit.chcbz.net/tools/supplier-lead-time/':'2026-12-16',
  'https://kit.chcbz.net/tools/ical-vtodo-until-kind-batch-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/http-405-allow-method-header-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/shopify-inventory-change-from-quantity-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/http-content-location-target-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/http-disposition-utf8-filename-precedence/':'2026-12-15',
  'https://kit.chcbz.net/tools/http-retry-after-wait-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/ical-all-day-dtend-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/ical-timed-exclusive-end-local-day-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/json-feed-attachment-metadata-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/json-schema-dependent-required-review/':'2026-12-14',
  'https://kit.chcbz.net/tools/mp4-box-header-size-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/mp4-mdhd-media-duration-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/ogg-opus-channel-map-index-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/ogg-opus-granule-position-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/openapi-response-header-name-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/openapi-content-media-type-match-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/openexr-display-data-window-check/':'2026-12-20',
  'https://kit.chcbz.net/tools/opentype-cmap-format12-glyph-lookup/':'2026-12-15',
  'https://kit.chcbz.net/tools/opentype-head-core-field-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/opentype-hmtx-tail-metric-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/opentype-loca-glyph-byte-span-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/opentype-windows-glyph-clip-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/pandoc-citation-id-library-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/pdf-extracted-snippet-spacing-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/png-adam7-pass-coverage-review/':'2026-12-14',
  'https://kit.chcbz.net/tools/png-noninterlaced-filtered-byte-budget/':'2026-12-14',
  'https://kit.chcbz.net/tools/png-phys-density-readback/':'2026-12-14',
  'https://kit.chcbz.net/tools/podcast-enclosure-file-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/podcast-enclosure-range-handoff/':'2026-12-16',
  'https://kit.chcbz.net/tools/podcast-feed-move-301-check/':'2026-12-21',
  'https://kit.chcbz.net/tools/podcast-rss-enclosure-attribute-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/podcast-rss-episode-art-preflight/':'2026-12-15',
  'https://kit.chcbz.net/tools/podcast-rss-pubdate-order-check/':'2026-12-17',
  'https://kit.chcbz.net/tools/podcast-rss-release-date-migration-diff/':'2026-12-17',
  'https://kit.chcbz.net/tools/podcast-rss-serial-episode-number-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/podcast-rss-transcript-declaration-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/podcast-rss-transcript-migration-diff/':'2026-12-15',
  'https://kit.chcbz.net/tools/podcast-transcript-json-timing-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/postgres-copy-csv-null-review/':'2026-12-20',
  'https://kit.chcbz.net/tools/print-run-paper-mass/':'2026-12-15',
  'https://kit.chcbz.net/tools/product-variant-option-publish-order-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/python-compatible-release-prefix-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/python-wheel-filename-tag-match/':'2026-12-15',
  'https://kit.chcbz.net/tools/rectangular-sheet-imposition/':'2026-12-14',
  'https://kit.chcbz.net/tools/redirect-utm-hop-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/robots-txt-user-agent-group-check/':'2026-12-16',
  'https://kit.chcbz.net/tools/google-robots-txt-fetch-status-check/':'2026-12-16',
  'https://kit.chcbz.net/tools/googlebot-robots-path-match/':'2026-12-16',
  'https://kit.chcbz.net/tools/rss-link-checkpoint-migration-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/rss-skip-window-utc-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/sequence-gap-list/':'2026-12-16',
  'https://kit.chcbz.net/tools/shopify-variant-id-drift-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/shopify-variant-link-id-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/slate-take-filenames/':'2026-12-15',
  'https://kit.chcbz.net/tools/subsampled-crop-grid-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/svg-import-scale-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/unicode-utf8-signature-decoder-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/variant-option-collisions/':'2026-12-15',
  'https://kit.chcbz.net/tools/vcard-structured-name-component-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/wav-riff-data-extent-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/webp-animation-frame-duration-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/webvtt-cue-layout-setting-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/webvtt-inline-timestamp-window/':'2026-12-15',
  'https://kit.chcbz.net/tools/webvtt-region-reference-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/yaml-core-literal-scalar-key-collision/':'2026-12-16',
  'https://kit.chcbz.net/tools/iiif-edge-tile-region-readback/':'2026-12-20',
  'https://kit.chcbz.net/tools/png-physical-placement-size-review/':'2026-12-20',
  'https://kit.chcbz.net/tools/postgres-copy-csv-end-marker-review/':'2026-12-14',
  'https://kit.chcbz.net/tools/proof-contact-sheet-index/':'2026-12-13',
  'https://kit.chcbz.net/tools/vcard-kind-member-rule-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/blackdetect-approved-interval-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/sitemap-lastmod-change-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/csv-bank-date-order-preflight/':'2026-12-15',
  'https://kit.chcbz.net/tools/postgres-sequence-setval-next-preview/':'2026-12-17',
  'https://kit.chcbz.net/tools/peppol-payable-amount-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/json-schema-tuple-tail-migration-check/':'2026-12-16',
  'https://kit.chcbz.net/tools/sqlite-wal-header-checksum-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/stock-count-variance/':'2026-12-15',
  'https://kit.chcbz.net/tools/product-feed-enum-audit/':'2026-12-15',
  'https://kit.chcbz.net/tools/drawingml-source-crop-span-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/epub-opf-manifest-zip-member-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/shot-handle-pull/':'2026-12-16',
  'https://kit.chcbz.net/tools/text-plain-line-fragment-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/text-plain-fragment-length-integrity-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/annotation-text-position-selection-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/protobuf-timestamp-seconds-nanos-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/contact-sheet-layout/':'2026-12-15',
  'https://kit.chcbz.net/tools/webp-vp8x-canvas-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/delivery-serial-audit/':'2026-12-13',
  'https://kit.chcbz.net/tools/client-selects-reconcile/':'2026-12-13',
  'https://kit.chcbz.net/tools/http-shared-cache-freshness-precedence/':'2026-12-13',
  'https://kit.chcbz.net/tools/xliff20-segment-inline-code-review/':'2026-12-13',
  'https://kit.chcbz.net/tools/woff2-header-length-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/xml-encoding-prefix-declaration-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/opentype-style-flag-agreement-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/pdfimages-effective-ppi-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/xlsx-sheet-dimension-bounds-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/png-gama-fixed-point-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/dns-null-mx-rrset-review/':'2026-12-17',
  'https://kit.chcbz.net/tools/dns-soa-serial-rollover-order/':'2026-12-17',
  'https://kit.chcbz.net/tools/mbtiles-xyz-tms-row-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/stripe-payout-report-scope-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/podcast-episode-duration-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/podcast-opml-feed-url-preflight/':'2026-12-16',
  'https://kit.chcbz.net/tools/ffprobe-chapter-boundary-audit/':'2026-12-15',
  'https://kit.chcbz.net/tools/json-schema-exact-multipleof-preview/':'2026-12-15',
  'https://kit.chcbz.net/tools/mp4-trun-entry-byte-budget/':'2026-12-15',
  'https://kit.chcbz.net/tools/mp4-pasp-display-aspect-preview/':'2026-12-20',
  'https://kit.chcbz.net/tools/mp4-tkhd-display-dimension-readback/':'2026-12-13',
  'https://kit.chcbz.net/collections/media/portrait-mp4-orientation-handoff.html':'2026-12-13',
  'https://kit.chcbz.net/tools/sitemap-hreflang-return-link-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/wcag-placeholder-alpha-contrast-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/wcag-text-contrast-size-threshold/':'2026-12-16',
  'https://kit.chcbz.net/collections/print/epub-primary-reading-order.html':'2026-12-17',
  'https://kit.chcbz.net/tools/epub-toc-spine-coverage-review/':'2026-12-17',
  'https://kit.chcbz.net/tools/audacity-label-ranges/':'2026-12-16',
  'https://kit.chcbz.net/tools/delivery-hash-compare/':'2026-12-13',
  'https://kit.chcbz.net/tools/srt-paper-edit/':'2026-12-16',
  'https://kit.chcbz.net/tools/lyric-lrc-subtitles/':'2026-12-13',
  'https://kit.chcbz.net/tools/srt-webvtt-export/':'2026-12-13',
  'https://kit.chcbz.net/caption-preflight/worked-example.html':'2026-12-14',
  'https://kit.chcbz.net/collections/commerce/merchant-package-and-offer-readback.html':'2026-12-08',
  'https://kit.chcbz.net/collections/commerce/inventory-handoff.html':'2026-12-20',
  'https://kit.chcbz.net/tools/supplier-case-order/':'2026-12-15',
  'https://kit.chcbz.net/collections/commerce/supplier-statement-ap-exception-handoff.html':'2026-12-17',
  'https://kit.chcbz.net/collections/commerce/soft-404-after-migration.html':'2026-12-20',
  'https://kit.chcbz.net/tools/unicode-bidi-isolate-balance-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/lufs-meter-verdict-compare/':'2026-12-15',
  'https://kit.chcbz.net/tools/billing-time-entry-rounding-scope/':'2026-12-15',
  'https://kit.chcbz.net/collections/commerce/timesheet-export-discrepancy-preview.html':'2026-12-13',
  'https://kit.chcbz.net/tools/clip-subtitle-extract/':'2026-12-13',
  'https://kit.chcbz.net/tools/pdf-production-box-audit/':'2026-12-16',
  'https://kit.chcbz.net/tools/perfect-bind-cover-spine/':'2026-12-17',
  'https://kit.chcbz.net/tools/webvtt-cue-identifier-uniqueness-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/webvtt-style-block-boundary-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/webvtt-track-inline-timestamp-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/dxf-insunits-handoff-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/openapi-path-parameter-binding-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/gdal-world-file-pixel-center-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/bank-confirmed-ledger-split-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/http-cache-corrected-age-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/wms-epsg4326-bbox-axis-preview/':'2026-12-15',
  'https://kit.chcbz.net/tools/pdf-all-page-bleed-minimum-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/pdf-bound-interior-bleed-preflight/':'2026-12-14',
  'https://kit.chcbz.net/tools/csv-record-terminator-review/':'2026-12-07',
  'https://kit.chcbz.net/print-size-check/asymmetric-bleed-guide.html':'2026-12-12',
  'https://kit.chcbz.net/invitations/':'2026-12-20',
  'https://kit.chcbz.net/tools/web-manifest-open-with-extension-drift/':'2026-12-07',
 'https://kit.chcbz.net/tools/web-manifest-launch-handler-drift-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/ical-recurrence-override-key-review/':'2026-12-07',
  'https://kit.chcbz.net/tools/ical-recurrence-range-roundtrip-check/':'2026-12-17',
  'https://kit.chcbz.net/tools/cue-file-index-bounds-review/':'2026-12-20',
  'https://kit.chcbz.net/tools/adr-three-beep/':'2026-12-20',
  'https://kit.chcbz.net/tools/ical-nominal-duration-dst-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/campaign-tag-coverage/':'2026-12-07',
  'https://kit.chcbz.net/collections/media/pcm-storage-width.html':'2026-12-16',
  'https://kit.chcbz.net/tools/pcm-payload-size/':'2026-12-16',
  'https://kit.chcbz.net/collections/commerce/pwa-open-with-handoff.html':'2026-12-17',
  'https://kit.chcbz.net/tools/gs1-sscc-label-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/web-manifest-navigation-prefix-boundary/':'2026-12-16',
  'https://kit.chcbz.net/tools/web-manifest-start-url-resolution/':'2026-12-21',
  'https://kit.chcbz.net/tools/web-manifest-effective-scope-preview/':'2026-12-16',
  'https://kit.chcbz.net/tools/web-manifest-install-id-migration/':'2026-12-16',
  'https://kit.chcbz.net/tools/web-manifest-maskable-artwork-bounds/':'2026-12-16',
  'https://kit.chcbz.net/tools/web-manifest-icon-png-sizes-check/':'2026-12-16',
  'https://kit.chcbz.net/tools/mail-one-click-unsubscribe-header-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/zip-local-file-data-start-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/unicode-whitespace-inventory-review/':'2026-12-16',
  'https://kit.chcbz.net/collections/commerce/catalog-capture-product-link.html':'2026-12-06',
  'https://kit.chcbz.net/tools/catalog-capture-product-link-review/':'2026-12-14',
  'https://kit.chcbz.net/tools/tilejson-endpoint-origin-review/':'2026-12-06',
  'https://kit.chcbz.net/tools/docx-adjacent-numbering-instance-review/':'2026-12-06',
  'https://kit.chcbz.net/tools/mp4-sync-sample-table-readback/':'2026-12-16',
  'https://kit.chcbz.net/collections/print/pdf-column-reading-order-proof.html':'2026-12-12',
 'https://kit.chcbz.net/tools/pdf-extracted-txt-line-order-review/':'2026-12-07',
 'https://kit.chcbz.net/tools/refund-unit-ceiling/':'2026-12-07',
 'https://kit.chcbz.net/tools/woo-csv-variation-parent-preflight/':'2026-12-14',
 'https://kit.chcbz.net/tools/woo-disabled-variation-axis-audit/':'2026-12-17',
 'https://kit.chcbz.net/collections/commerce/woocommerce-csv-update-identity.html':'2026-12-17',
  'https://kit.chcbz.net/collections/print/pdf-text-extraction-proof.html':'2026-12-15',
  'https://kit.chcbz.net/caption-preflight/':'2026-12-17',
  'https://kit.chcbz.net/caption-preflight/checklist-sample.html':'2026-12-15',
  'https://kit.chcbz.net/tools/month-end-receipt-reply-control/':'2026-12-16',
  'https://kit.chcbz.net/tools/csv-negative-apostrophe-roundtrip-review/':'2026-12-16',
  'https://kit.chcbz.net/caption-preflight/srt-delivery-classroom.html':'2026-12-13',
  'https://kit.chcbz.net/caption-preflight/srt-delivery-student.html':'2026-12-13',
  'https://kit.chcbz.net/invitations/npm-package-file-handoff.html':'2026-12-06',
  'https://kit.chcbz.net'+cover_reserve_guide:'2026-12-17',
  'https://kit.chcbz.net'+bound_bleed_guide:'2026-12-17',
  'https://kit.chcbz.net'+drawing_bookmark_guide:'2026-12-06',
  'https://kit.chcbz.net'+reorder_labels_guide:'2026-12-06',
  'https://kit.chcbz.net/collections/print/map-delivery-coordinate-readback.html':'2026-12-21',
  'https://kit.chcbz.net/collections/print/iiif-delivered-edge-tile-preview.html':'2026-12-12',
  'https://kit.chcbz.net/tools/tilejson-vector-layer-zoom-check/':'2026-12-14',
  'https://kit.chcbz.net/tools/tilejson-scheme-request-row-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/tilejson-start-view-coverage-check/':'2026-12-12',
  'https://kit.chcbz.net/tools/shopify-product-csv-variant-target-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/shopify-variant-inventory-policy-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/ical-rrule-until-kind-review/':'2026-12-17',
  'https://kit.chcbz.net/tools/stripe-charge-captured-amount-review/':'2026-12-10',
    'https://kit.chcbz.net/tools/bigquery-ndjson-physical-record-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/csvw-string-list-separator-preview/':'2026-12-15',
    'https://kit.chcbz.net/tools/http-redirect-captured-hop-linkage-review/':'2026-12-20',
    'https://kit.chcbz.net/tools/openapi-server-variable-substitution-review/':'2026-12-08',
  'https://kit.chcbz.net/tools/odoo-external-id-model-scope-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/json-schema-required-presence-review/':'2026-12-20',
  'https://kit.chcbz.net/tools/unicode-normalized-key-collision-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/wcag-reflow-overflow-readback/':'2026-12-08',
  'https://kit.chcbz.net/tools/json-locale-dotted-key-collision-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/itip-event-revision-order/':'2026-12-15',
  'https://kit.chcbz.net/tools/toml-dotted-assignment-collision-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/apng-animation-control-frame-count-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/tilejson-layer-id-delta-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/cbor-integer-argument-width-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/sitemap-child-url-coverage-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/csv-blank-record-count-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/turntable-frame-plan/':'2026-12-16',
  'https://kit.chcbz.net/tools/mail-utf8-header-line-length-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/json-schema-unevaluated-property-coverage/':'2026-12-16',
  'https://kit.chcbz.net/tools/dns-soa-negative-cache-ttl-preview/':'2026-12-16',
  'https://kit.chcbz.net/tools/weighted-mat-borders/':'2026-12-20',
  'https://kit.chcbz.net/tools/semver-release-precedence-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/npm-full-caret-stable-window/':'2026-12-16',
  'https://kit.chcbz.net/tools/moulding-stock-cutlist/':'2026-12-16',
  'https://kit.chcbz.net/tools/tiff-scan-page-orientation-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/sitemap-uncompressed-limit-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/amazon-listings-feed-issue-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/cbor-indefinite-string-chunk-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/locale-lookup-truncation-preview/':'2026-12-15',
  'https://kit.chcbz.net/tools/shopify-requires-shipping-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/press-colour-station-count/':'2026-12-15',
  'https://kit.chcbz.net/tools/stripe-monthly-anchor-day-preview/':'2026-12-15',
  'https://kit.chcbz.net/tools/filename-title-fit-preserve-extension/':'2026-12-15',
  'https://kit.chcbz.net/collections/print/epub-container-and-isbn-handoff.html':'2026-12-17',
  'https://kit.chcbz.net/tools/epub-opf-cover-declaration-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/merchant-feed-expiry-refresh-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/epub-package-identifier-reference-readback/':'2026-12-14',
  'https://kit.chcbz.net/tools/idml-document-page-size-review/':'2026-12-14',
  'https://kit.chcbz.net/tools/sqlite-csv-destination-column-review/':'2026-12-13',
  'https://kit.chcbz.net/caption-preflight/utf8/':'2026-12-15',
  'https://kit.chcbz.net/caption-preflight/srt-upload-troubleshooting.html':'2026-12-17',
  'https://kit.chcbz.net/tools/subtitle-millisecond-rounding-collapse-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/actual-firefly-dry-run-report-compare/':'2026-12-15',
  'https://kit.chcbz.net/tools/png-single-chunk-crc32-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/webp-animation-frame-disposal-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/webp-riff-padding-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/edition-number-slips/':'2026-12-15',
  'https://kit.chcbz.net/tools/protobuf-wire-message-field-span-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/protobuf-packed-scalar-payload-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/protobuf-duration-sign-protojson-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/grpc-message-length-prefix-boundary-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/canonical-header-html-conflict-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/stripe-volume-graduated-tier-comparison/':'2026-12-15',
  'https://kit.chcbz.net/tools/kml-linestring-coordinate-tuple-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/stl-binary-facet-length-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/usps-postcard-dimension-screen/':'2026-12-15',
  'https://kit.chcbz.net/tools/cbor-sequence-item-boundary-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/vcard-folded-line-octet-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/wcag-text-spacing-test-value-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/lot-receipt-shelf-days-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/heic-still-item-export-count-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/postgres-copy-csv-header-match-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/merchant-variant-axis-gaps/':'2026-12-15',
  'https://kit.chcbz.net/tools/sqlite-bind-parameter-batch-plan/':'2026-12-15',
  'https://kit.chcbz.net/tools/drop-frame-slate/':'2026-12-15',
  'https://kit.chcbz.net/tools/odf-first-mimetype-zip-member-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/openapi-operation-id-uniqueness-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/openapi-equivalent-path-template-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/openapi-operation-parameter-override-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/openapi-response-code-precedence-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/srt-missing-cue-separator-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/print-spot-plate-name-readback/':'2026-12-16',
  'https://kit.chcbz.net/collections/print/font-and-spot-plate-handoff.html':'2026-12-17',
  'https://kit.chcbz.net/tools/linear-barcode-quiet-zone-proof/':'2026-12-20',
  'https://kit.chcbz.net/tools/zip-delivery-case-collision-review/':'2026-12-21',
  'https://kit.chcbz.net/tools/csv-multiline-field-roundtrip-review/':'2026-12-13',
  'https://kit.chcbz.net/tools/crm-contact-import-email-overlap-check/':'2026-12-17',
  'https://kit.chcbz.net/tools/jpeg-icc-app2-segment-coverage/':'2026-12-06',
  'https://kit.chcbz.net/tools/csv-repeated-header-row-review/':'2026-12-10',
  'https://kit.chcbz.net/tools/csv-import-header-collision-review/':'2026-12-15',
  'https://kit.chcbz.net/collections/commerce/csv-duplicate-header-case.html':'2026-12-17',
  'https://kit.chcbz.net/tools/utf8-txt-hidden-character-locator/':'2026-12-15',
  'https://kit.chcbz.net/tools/srt-shot-edge-distance/':'2026-12-15',
  'https://kit.chcbz.net/tools/bilingual-cue-pairer/':'2026-12-16',
  'https://kit.chcbz.net/tools/webvtt-cue-time-order-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/caption-drift-two-anchor/':'2026-12-13',
  'https://kit.chcbz.net/caption-preflight/fix-srt-drift.html':'2026-12-17',
  'https://kit.chcbz.net/collections/print/maplibre-line-gradient-troubleshooting.html':'2026-12-17',
  'https://kit.chcbz.net/collections/commerce/spreadsheet-export-readback.html':'2026-12-17',
  'https://kit.chcbz.net/collections/commerce/questionnaire-full-page-capture-handoff.html':'2026-12-13',
  'https://kit.chcbz.net'+bank_csv_guide:'2026-12-17',
  'https://kit.chcbz.net/tools/bank-csv-amount-direction-preflight/':'2026-12-13',
  'https://kit.chcbz.net/tools/catalog-product-page-capture-check/':'2026-12-13',
  'https://kit.chcbz.net/tools/bin-replenishment-moves/':'2026-12-13',
  'https://kit.chcbz.net/redirect-desk/sample-review.html':'2026-12-17',
  'https://kit.chcbz.net/tools/gltf-required-extension-receiver-check/':'2026-12-21',
  'https://kit.chcbz.net/redirect-desk/':'2026-12-16',
  'https://kit.chcbz.net/redirect-desk/check.html':'2026-12-16',
  'https://kit.chcbz.net/redirect-desk/signoff/':'2026-12-13',
  'https://kit.chcbz.net/redirect-desk/signoff-invite.html':'2026-12-13',
  'https://kit.chcbz.net/redirect-desk/compare.html':'2026-12-17',
  'https://kit.chcbz.net/redirect-desk/verify-signoff.html':'2026-12-13',
  'https://kit.chcbz.net/tools/xlsx-workbook-date-system-readback/':'2026-12-14',
  'https://kit.chcbz.net/tools/xlsx-import-epoch-shift-review/':'2026-12-13',
  'https://kit.chcbz.net/tools/json-i-json-duplicate-member-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/json-binary64-integer-precision-review/':'2026-12-15',
  'https://kit.chcbz.net/collections/commerce/pcb-bom-and-placement-handoff.html':'2026-12-17',
  'https://kit.chcbz.net/tools/pcb-bom-placement-designator-check/':'2026-12-21',
  'https://kit.chcbz.net/collections/media/srt-revision-handoff.html':'2026-12-15',
  'https://kit.chcbz.net/tools/srt-revision-ignore-numbers/':'2026-12-16',
  'https://kit.chcbz.net/collections/media/scorm-zip-launch-triage.html':'2026-12-07',
  'https://kit.chcbz.net/tools/csv-record-physical-line-locator/':'2026-12-17',
  'https://kit.chcbz.net/tools/rss-item-title-description-coverage/':'2026-12-16',
  'https://kit.chcbz.net/tools/podcast-rss-duplicate-enclosure-urls/':'2026-12-15',
  'https://kit.chcbz.net/tools/music-usage-cue-sheet/':'2026-12-14',
  'https://kit.chcbz.net/tools/png-chunk-type-property-bits/':'2026-12-14',
  'https://kit.chcbz.net/tools/image-alt-backlog/':'2026-12-14',
  'https://kit.chcbz.net/tools/git-lfs-release-artifact-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/bagit-payload-oxum-readback/':'2026-12-14',
  'https://kit.chcbz.net/tools/json-pointer-exact-value-readback/':'2026-12-20',
  'https://kit.chcbz.net/tools/csv-import-retry-key-multiplicity-review/':'2026-12-19',
  'https://kit.chcbz.net/tools/ical-tzid-vtimezone-coverage-review/':'2026-12-19',
  'https://kit.chcbz.net/tools/spreadsheet-print-area-block-coverage/':'2026-12-19',
  'https://kit.chcbz.net/tools/training-routine-csv-set-rep-preflight/':'2026-12-19',
  'https://kit.chcbz.net/tools/csv-import-iso-date-readback-review/':'2026-12-18',
  'https://kit.chcbz.net/tools/csv-import-receipt-key-tieout/':'2026-12-18',
  'https://kit.chcbz.net'+delivery_manifest_guide:'2026-12-20',
  'https://kit.chcbz.net/tools/ifc-revision-globalid-inventory-review/':'2026-12-15',
  'https://kit.chcbz.net/collections/print/ifc-revision-id-handoff.html':'2026-12-21',
  'https://kit.chcbz.net/tools/unicode-utf16-unpaired-surrogate-review/':'2026-12-21',
  'https://kit.chcbz.net/tools/gdal-srcwin-output-corner-check/':'2026-12-21',
  'https://kit.chcbz.net/tools/gdal-map-point-containing-pixel/':'2026-12-21',
  'https://kit.chcbz.net/tools/flac-vorbis-comment-block-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/mp4-elst-leading-empty-edit-review/':'2026-12-14',
  'https://kit.chcbz.net/tools/ttml-media-frame-multiplier-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/ttml-media-tick-cue-readback/':'2026-12-14',
  'https://kit.chcbz.net/tools/annotation-text-quote-context-locator/':'2026-12-14',
  'https://kit.chcbz.net/tools/json-schema-oneof-branch-outcome-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/json-schema-contains-match-count-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/json-schema-prefixitem-type-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/protobuf-wire-field-key-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/purchase-uom-net-receipt-review/':'2026-12-07',
  'https://kit.chcbz.net/tools/purchase-receipt-pack-label-quantity-review/':'2026-12-07',
  'https://kit.chcbz.net/tools/packaging-label-listing-log-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/gerber-job-zip-layer-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/supplier-ap-balance-bridge-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/sdh-voiceover-marker-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/srt-ass-alignment-marker-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/webvtt-cue-written-line-budget/':'2026-12-16',
  'https://kit.chcbz.net/tools/srt-paginated-export-boundary-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/subtitle-offset-copy/':'2026-12-16',
  'https://kit.chcbz.net/tools/podcast-rss-chapters-readiness/':'2026-12-16',
  'https://kit.chcbz.net/tools/podcast-rss-itunes-block-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/flac-streaminfo-md5-handoff-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/catalog-gtin-normalized-sharing-review/':'2026-12-07',
  'https://kit.chcbz.net/tools/xml-namespace-expanded-name-readback/':'2026-12-07',
  'https://kit.chcbz.net/collections/commerce/variant-media-and-catalog-prices.html':'2026-12-17',
  'https://kit.chcbz.net/collections/media/vod-package-and-color-handoff.html':'2026-12-15',
  'https://kit.chcbz.net/tools/hls-webvtt-timestamp-map-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/csv-money-integer-scale-readback/':'2026-12-07',
  'https://kit.chcbz.net/tools/excel-export-sheet-capacity-split/':'2026-12-16',
  'https://kit.chcbz.net/tools/csv-identifier-roundtrip-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/pandas-merge-null-key-preview/':'2026-12-15',
  'https://kit.chcbz.net/collections/commerce/csv-blank-records-pandas.html':'2026-12-17',
  'https://kit.chcbz.net/tools/csv-logical-record-width-review/':'2026-12-17',
  'https://kit.chcbz.net/tools/csv-composite-key-integer-collision/':'2026-12-15',
  'https://kit.chcbz.net/tools/duckdb-csv-generated-column-alias-review/':'2026-12-14',
  'https://kit.chcbz.net/tools/duckdb-csv-bom-quoted-prefix-review/':'2026-12-13',
  'https://kit.chcbz.net/tools/pdf-rotated-page-userunit-size/':'2026-12-07',
  'https://kit.chcbz.net/tools/ocr-sidecar-page-coverage/':'2026-12-15',
  'https://kit.chcbz.net/tools/epub-page-list-spine-order-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/epub-nav-landmarks-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/epub-nav-page-list-declaration-review/':'2026-12-20',
  'https://kit.chcbz.net/tools/epub-overlay-duration-total-tieout/':'2026-12-17',
  'https://kit.chcbz.net/tools/receipt-pilot-csv-capacity-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/receipt-close-export-scope-check/':'2026-12-15',
  'https://kit.chcbz.net/tools/returns-disposition/':'2026-12-15',
  'https://kit.chcbz.net/tools/catalog-gtin-export-preservation-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/voided-label-credit-followup/':'2026-12-15',
  'https://kit.chcbz.net/collections/commerce/refund-and-void-credit-handoff.html':'2026-12-15',
  'https://kit.chcbz.net/tools/poster-tube-clearance/':'2026-12-16',
  'https://kit.chcbz.net/tools/shopify-order-discount-allocation-tieout/':'2026-12-16',
  'https://kit.chcbz.net/tools/xsd-whitespace-facet-preview/':'2026-12-16',
  'https://kit.chcbz.net/tools/excel-mixed-reference-copy-readback/':'2026-12-16',
  'https://kit.chcbz.net/tools/xsd-particle-occurrence-count-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/xsd-decimal-digit-facet-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/mp4-stts-decode-duration-tieout/':'2026-12-16',
  'https://kit.chcbz.net/tools/mp4-stts-decode-cadence-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/dxf-reference-line-length-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/pdf-page-size-outliers/':'2026-12-15',
  'https://kit.chcbz.net/tools/epub-smil-audio-clip-continuity-review/':'2026-12-20',
  'https://kit.chcbz.net/tools/zip-unicode-path-name-crc-review/':'2026-12-14',
  'https://kit.chcbz.net/tools/woo-media-attachment-reregistration-review/':'2026-12-07',
  'https://kit.chcbz.net/tools/zip-filename-utf8-flag-review/':'2026-12-07',
  'https://kit.chcbz.net/print-size-check/':'2026-12-20',
  'https://kit.chcbz.net/print-size-check/crop-guide.html':'2026-12-13',
  'https://kit.chcbz.net/print-size-check/metric-frame-guide.html':'2026-12-17',
  'https://kit.chcbz.net/print-size-check/collection-guide-sample.html':'2026-12-16',
  'https://kit.chcbz.net'+webvtt_guide:'2026-12-20',
  'https://kit.chcbz.net/tools/webvtt-export-cue-preservation-review/':'2026-12-16',
  'https://kit.chcbz.net/collections/commerce/localization-export-handoff.html':'2026-12-07',
  'https://kit.chcbz.net/tools/gettext-po-source-duplicate-key-review/':'2026-12-07',
  'https://kit.chcbz.net/collections/commerce/dispatch-receipt-cutoff-proof.html':'2026-12-07',
  'https://kit.chcbz.net/receipt-gap-review/workflow-invite.html':'2026-12-15',
  'https://kit.chcbz.net/receipt-gap-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/parquet-row-group-count-tieout/':'2026-12-16',
  'https://kit.chcbz.net/tools/iiif-image-output-limit-check/':'2026-12-20',
  'https://kit.chcbz.net/tools/pcb-placement-coordinate-readback/':'2026-12-18',
  'https://kit.chcbz.net/tools/purchase-order-receiving/':'2026-12-14',
  'https://kit.chcbz.net/tools/csv-saved-mapping-header-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/xlsx-shared-string-index-bounds/':'2026-12-15',
  'https://kit.chcbz.net/tools/json-schema-no-additional-property-review/':'2026-12-20',
  'https://kit.chcbz.net/tools/jcard-property-group-placement-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/jcard-version-first-property-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/gs1-itip-piece-coverage-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/toml-single-line-string-escape-readback/':'2026-12-15',
  'https://kit.chcbz.net/tools/unicode-normalized-concatenation-seam/':'2026-12-15',
  'https://kit.chcbz.net/tools/odf-encrypted-entry-size-metadata-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/excel-date-system-serial-readback/':'2026-12-13',
  'https://kit.chcbz.net/tools/geojson-antimeridian-bbox-readback/':'2026-12-17',
  'https://kit.chcbz.net/tools/woo-flat-rate-class-coverage/':'2026-12-12',
  'https://kit.chcbz.net/tools/atom-entry-required-element-counts/':'2026-12-13',
  'https://kit.chcbz.net/tools/atom-entry-author-fallback/':'2026-12-13',
  'https://kit.chcbz.net/tools/atom-entry-alternate-link-fallback/':'2026-12-13',
  'https://kit.chcbz.net/tools/atom-entry-summary-trigger/':'2026-12-13',
  'https://kit.chcbz.net/tools/webvtt-cue-payload-arrow-review/':'2026-12-16',
  'https://kit.chcbz.net/tools/atom-archive-previous-chain-review/':'2026-12-13',
  'https://kit.chcbz.net/collections/media/podcast-migration-missing-episode.html':'2026-12-15',
  'https://kit.chcbz.net/collections/print/pdf-form-tab-order-check.html':'2026-12-05',
  'https://kit.chcbz.net/tools/stripe-invoice-line-page-handoff/':'2026-12-15',
  'https://kit.chcbz.net/collections/commerce/stripe-invoice-line-pagination.html':'2026-12-17',
  'https://kit.chcbz.net/collections/commerce/paypal-capture-fee-handoff.html':'2026-12-10',
  'https://kit.chcbz.net/collections/commerce/stripe-charge-amount-handoff.html':'2026-12-10',
  'https://kit.chcbz.net/tools/payout-itemized-net-tieout/':'2026-12-13',
  'https://kit.chcbz.net/collections/commerce/shopify-sales-payout-bank-check.html':'2026-12-20',
  'https://kit.chcbz.net/tools/xml-duplicate-expanded-attribute-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/http-single-content-range-byte-count/':'2026-12-15',
  'https://kit.chcbz.net/tools/http-if-range-strong-etag-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/gettext-msgfmt-default-eligibility/':'2026-12-15',
  'https://kit.chcbz.net/collections/print/iiif-search-target-readback.html':'2026-12-15',
  'https://kit.chcbz.net/tools/geopackage-binary-header-wkb-offset/':'2026-12-20',
  'https://kit.chcbz.net/tools/mkv-font-attachment-media-type-review/':'2026-12-15',
  'https://kit.chcbz.net/tools/receipt-installment-allocation-cap/':'2026-12-15',
  'https://kit.chcbz.net/tools/camt053-pagination-sequence-review/':'2026-12-11',
 }
 for node in root:
  updated=editorial_updates.get(node.findtext(tag('loc')))
  if updated:
   stamp=node.find(tag('lastmod'))
   if stamp is None: stamp=ET.SubElement(node,tag('lastmod'))
   # Static editorial pages may already carry a newer dated revision.
   stamp.text=max(stamp.text or '',updated)
 # Only instructional images shown in the article, not social cards or uploads.
 image_ns='http://www.google.com/schemas/sitemap-image/1.1'
 ET.register_namespace('image',image_ns)
 image_tag='{'+image_ns+'}image'
 illustrations={
  'https://kit.chcbz.net'+webvtt_guide:('webvtt-clock.png',),
  'https://kit.chcbz.net/collections/commerce/soft-404-after-migration.html':('redirect-final-200-comparison.png',),
  'https://kit.chcbz.net/collections/print/ifc-revision-id-handoff.html':('ifc-door-duplicate-globalid.png',),
  'https://kit.chcbz.net/collections/print/map-delivery-coordinate-readback.html':('wms-bbox-axis-order.png',),
  'https://kit.chcbz.net/receipt-gap-review/workflow-invite.html':('offsetting-ledger-splits.png',),
  'https://kit.chcbz.net/collections/commerce/csv-blank-records-pandas.html':('csv-line-vs-record.png',),
  'https://kit.chcbz.net/caption-preflight/worked-example.html':('srt-three-cue-overlap.png',),
  'https://kit.chcbz.net/print-size-check/':('square-frame-fit.png',),
  'https://kit.chcbz.net/print-size-check/metric-frame-guide.html':(
   'gimp-poster-metadata-only.png','gimp-poster-fill.png','gimp-poster-fit.png'),
  'https://kit.chcbz.net/collections/commerce/pcb-bom-and-placement-handoff.html':('kicad-rotation.png',),
 }
 for node in root:
  page_url=node.findtext(tag('loc'))
  if page_url not in illustrations: continue
  for child in node.findall(image_tag): node.remove(child)
  page=OUT/page_url.removeprefix('https://kit.chcbz.net/')
  if page_url.endswith('/'): page=page/'index.html'
  if not page.is_file(): continue
  body=page.read_text(encoding='utf-8')
  for name in illustrations[page_url]:
   if f'<img src="{name}"' not in body or not (page.parent/name).is_file(): continue
   entry=ET.SubElement(node,image_tag)
   ET.SubElement(entry,'{'+image_ns+'}loc').text=urljoin(page_url,name)
 save('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n'+ET.tostring(root,encoding='unicode')+'\n')
