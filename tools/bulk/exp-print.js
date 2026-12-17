'use strict';
globalThis.KitPack=(()=>{
 const fail=m=>{throw Error(m);};
 const mm=(v,label,zero=false,unit='mm')=>{
  const m=/^(\d{1,6})(?:\.(\d{1,3}))?$/.exec(String(v));
  if(!m)fail(label+': enter '+(unit==='px'?'pixels':'millimetres')+' with up to three decimal places.');
  const n=Number(m[1])*1000+Number((m[2]||'').padEnd(3,'0'));
  if(!zero&&n===0)fail(label+': size must be positive.');
  return n;
 };
 const fmt=x=>String(x/1000);
 const svgTrial=(previewWidth,previewHeight)=>({svgWidth:'96px',svgHeight:'48px',previewUnits:'in',previewWidth,previewHeight,tolerance:'0.01'});
 const svgTrials={pointFit:svgTrial('1.333333','0.666667'),cssFit:svgTrial('1','0.5'),mixedFit:svgTrial('1','0.666667'),
  olderFit:{...svgTrial('1','2'),svgWidth:'90px',svgHeight:'180px'}};
 const ocrMergeFixture={pages:'4',src:'physical_page\tpdf_text\tsidecar_text\n1\tyes\tyes\n2\tyes\tno\n3\tyes\tno\n4\tyes\tyes'};
 const ocrPresence=state=>({pages:'1',src:'physical_page\tpdf_text\tsidecar_text\n1\t'+state+'\tyes'});
 const ocrDemos={ocrMergedRange:ocrMergeFixture,bothPresent:ocrPresence('yes'),pdfUnknown:ocrPresence('unknown')};
 const ocrRows=src=>String(src??'').replace(/^\uFEFF/,'').split(/\r\n?|\n/).filter(s=>s.trim()).join('\n');
 const ocrMergeSidecar='Page one\f[OCR skipped on page(s) 2-3]\fPage four';
 const packagePlates={
  plan:'sku\tside\tspot\nBOX-06\toutside\tCutContour\nBOX-06\toutside\tCrease\nBOX-12\toutside\tCutContour\nBOX-12\toutside\tCrease\nBOX-25\toutside\tCutContour\nBOX-25\toutside\tCrease',
  observed:'sku\tside\tspot\nBOX-06\toutside\tCutContour\nBOX-06\toutside\tCrease\nBOX-12\toutside\tCutContour\nBOX-12\toutside\tcrease'
 };
 const plateSampleText=v=>String(v??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
 function plateInventory(raw,label){
  const src=String(raw??'').replace(/^\uFEFF/,'');
  if(src.length>160000)fail(label+': use at most 160,000 characters.');
  const lines=src.split(/\r\n?|\n/),groups=new Map(),head=lines.shift();
  if(lines.at(-1)==='')lines.pop();
  const batch=head==='sku\tside\tspot';
  if((!batch&&head!=='side\tspot')||lines.length>2000)fail(label+': use side/spot or sku/side/spot TSV and at most 2,000 rows.');
  for(const [i,row] of lines.entries()){
   if(!row)continue;
   const parts=row.split('\t'),scope=parts.slice(0,-1),spot=parts.at(-1),line=i+2;
   if(parts.length!==(batch?3:2)||scope.some(x=>!x)||parts.some(x=>x!==x.trim()||x.length>160||/[\u0000-\u001f\u007f]/.test(x)))
    fail(label+' line '+line+': supply '+(batch?'a SKU, side and spot name':'a side and spot name')+' in separate tab fields.');
   const key=JSON.stringify(scope),old=groups.get(key);
   if(old&&(old.empty||!spot||old.names.has(spot)))fail(label+' line '+line+': duplicate or mixed blank/nonblank rows for this side.');
   if(!old)groups.set(key,{scope,firstLine:line,empty:!spot,names:new Map(spot?[[spot,line]]:[])});
   else old.names.set(spot,line);
  }
  return {batch,groups};
 }
 function plateComparison({plan,observed}){
  const {groups:a,batch}=plateInventory(plan,'Approved'),obs=plateInventory(observed,'Observed'),b=obs.groups,findings=[];
  if(batch!==obs.batch)fail('Use the same TSV header in both inventories; do not mix single-job and SKU rows.');
  if(!a.size)fail('Provide at least one approved sheet side.');
  let checked=0,missingSides=0;
  const quote=x=>JSON.stringify(x);
  const title=({scope})=>scope.map(quote).join(' / ');
  const finding=(scope,approvedLine,observedLine,code,message)=>
   findings.push({approvedLine,observedLine,code,detail:scope+': '+message});
  for(const [key,left] of a){
   const right=b.get(key),side=title(left);
   if(!right){missingSides++;finding(side,left.firstLine,'','side_unobserved','no observations supplied for this side');continue;}
   checked++;
   for(const [n,line] of left.names)
    if(!right.names.has(n))finding(side,line,'','plate_missing','approved plate missing: '+quote(n));
   for(const [n,line] of right.names)
    if(!left.names.has(n))finding(side,'',line,'plate_unplanned','unplanned observed plate: '+quote(n));
  }
  for(const [key,right] of b)
   if(!a.has(key))finding(title(right),'',right.firstLine,'side_unplanned','observed side not in approved plan');
  return {batch,approved:a.size,checked,missingSides,findings};
 }
 const trimEdge={width:'210',height:'297',tolerance:'0.05',pages:'page\ttrim_width_mm\ttrim_height_mm\trotate\n1\t210.05\t297.05\t0'};
 function trimReview({width,height,tolerance,pages}){
   const w=mm(width,'Expected width'),h=mm(height,'Expected height'),limit=mm(tolerance,'Tolerance',true);
   const rows=String(pages??'').replace(/^\uFEFF/,'').split(/\r\n?|\n/),seen=new Set(), notes=[],csv=['page,width_delta_mm,height_delta_mm,outside_tolerance'];
   if(rows.shift()!=='page\ttrim_width_mm\ttrim_height_mm\trotate'||rows.length>2001)fail('Use the sample tab-separated header and at most 2,000 pages.');
   for(const [i,row] of rows.entries()){
    if(!row.trim())continue;
    const fields=row.split('\t');
    const page=Number(fields[0]);
    if(fields.length!==4||!/^\d{1,7}$/.test(fields[0])||page<1||seen.has(page))fail('Line '+(i+2)+': needs four cells and a unique positive page number.');
    const rotation=fields[3];
    if(!['0','90','180','270','-90','-180','-270'].includes(rotation))fail('Page '+page+': use a quarter-turn rotation in degrees.');
    let a=mm(fields[1],'Page '+page+' width'),b=mm(fields[2],'Page '+page+' height');
    if(Number(rotation)%180!==0)[a,b]=[b,a];
    const wide=Math.abs(a-w)>limit,tall=Math.abs(b-h)>limit;
    if(wide||tall)csv.push([page,fmt(a-w),fmt(b-h),wide&&tall?'both':wide?'width':'height'].join(','));
    if(wide||tall)notes.push('Page '+page+': '+fmt(a)+' × '+fmt(b)+' mm after rotation');
    seen.add(page);
   }
   if(!seen.size)fail('Enter at least one page.');
   return {csv:csv.join('\r\n')+'\r\n',text:['Pages checked: '+seen.size,'Outliers: '+notes.length,...notes].join('\n')};
 }
 return [{id:'pdf-page-size-outliers',title:'PDF trim size and rotation outliers',zh:'PDF 裁切页尺寸与旋转异页',
  desc:'Compare a multi-page trim-size inventory to the requested upright size after page rotation. Uses measurements you enter, not the PDF itself.',
  zhDesc:'将逐页裁切尺寸按页面旋转换算，再与要求的成品方向和尺寸对比；不读取 PDF。',
  evidence:['https://github.com/pdfcpu/pdfcpu/issues/809','https://manpages.debian.org/trixie/poppler-utils/pdfinfo.1.en.html'],
  fields:[['width','Expected displayed trim width (mm)','210','number'],['height','Expected displayed trim height (mm)','297','number'],
   ['tolerance','Allowed difference per axis (mm)','0.05','number'],['pages','Tab-separated: page, trim_width_mm, trim_height_mm, rotate','page\ttrim_width_mm\ttrim_height_mm\trotate\n1\t210.01\t297\t0\n2\t297\t210.01\t90\n3\t420\t297\t0','area']],
  quickDemos:{trimEdge,trimStrict:{...trimEdge,tolerance:'0.049'}},
  isFictionalRun({pages}){return [trimEdge.pages,this.fields[3][2]].includes(plateSampleText(pages));},
  validateTsvFile(key,text){trimReview({...trimEdge,pages:text});},
  holdFailedFileInputs:true,failedFileLabels:{pages:'trim inventory'},
  reviewCsv(input){return trimReview(input).csv;},
  run(input){return trimReview(input).text;
  },expected:'Pages checked: 3\nOutliers: 1\nPage 3: 420 × 297 mm after rotation'},
 {id:'poster-seam-artwork-review',title:'Tiled poster seam and artwork clearance review',zh:'拼贴海报接缝与关键图文避让复核',
  desc:'Check supplied final tile seams against lettering or other no-seam zones, allowing an optional safety margin. Does not predict printer seams or generate tiles.',
  zhDesc:'按手头的实际拼贴接缝检查是否穿过文字等禁缝区域，可设安全距离；不预测接缝，不生成打印分片。',
  evidence:['https://github.com/jorzyrockz-crypto/Publisher/pull/59','https://helpx.adobe.com/acrobat/kb/print-posters-banners-acrobat-reader.html'],
  fields:[['width','Final poster width in mm (X from left)','600','number'],['height','Final poster height in mm (Y from top)','400','number'],
   ['buffer','Extra review margin around each protected zone (mm)','2','number'],
   ['seams','Tab-separated: axis (X vertical or Y horizontal), mm','axis\tmm\nX\t198\nX\t395\nY\t200','area'],
   ['zones','Tab-separated: label, left_mm, top_mm, right_mm, bottom_mm','label\tleft_mm\ttop_mm\tright_mm\tbottom_mm\nTitle\t200\t20\t280\t65\nPhoto caption\t280\t193\t355\t205','area']],
  run({width,height,buffer,seams,zones}){
   const w=mm(width,'Width'),h=mm(height,'Height'),margin=mm(buffer,'Margin',true);
   const read=(raw,header,limit)=>{
    const val=String(raw??'').replace(/^\uFEFF/,'');
    if(val.length>100000)fail('Paste at most 100,000 characters per list.');
    const lines=val.split(/\r\n?|\n/);
    if(lines.shift()!==header)fail('Use the example tab-separated headers.');
    const body=lines.map((v,i)=>({cells:v.split('\t'),line:i+2})).filter(x=>x.cells.join('').trim());
    if(!body.length||body.length>limit)fail('Provide 1 to '+limit+' data rows.');
    return body;
   };
   const used=new Set();
   const cuts=read(seams,'axis\tmm',150).map(({cells,line})=>{
    if(cells.length!==2||!['X','Y'].includes(cells[0]))fail('Seam line '+line+': use X or Y and one position.');
    const [axis,value]=cells,n=mm(value,'Seam line '+line);
    if(n>=(axis==='X'?w:h)||used.has(axis+':'+n))fail('Seam line '+line+': seams must be unique and inside the poster.');
    used.add(axis+':'+n);
    return {axis,n};
   });
   const areas=read(zones,'label\tleft_mm\ttop_mm\tright_mm\tbottom_mm',200),notes=[];
   for(const {cells,line} of areas){
    const [label,...numbers]=cells;
    if(cells.length!==5||!label.trim()||label.length>100||/[\u0000-\u001f\u007f]/u.test(label))fail('Protected zone line '+line+': expected a plain label and four bounds.');
    const [l,t,r,b]=numbers.map(v=>mm(v,'Protected zone line '+line,true));
    if(l>=r||t>=b||r>w||b>h)fail('Protected zone line '+line+': use ordered bounds inside the poster.');
    const hits=cuts.filter(({axis,n})=>axis==='X'?l-margin<=n&&n<=r+margin:t-margin<=n&&n<=b+margin);
    if(hits.length)notes.push('Zone line '+line+' ('+label+'): '+hits.map(({axis,n})=>axis+' '+fmt(n)+' mm').join(', '));
   }
   return ['Seams checked: '+cuts.length,'Zones checked: '+areas.length,'Zones to review: '+notes.length,...notes].join('\n');
  },expected:'Seams checked: 3\nZones checked: 2\nZones to review: 2\nZone line 2 (Title): X 198 mm\nZone line 3 (Photo caption): Y 200 mm'},
 {id:'scan-removed-page-reference-map',title:'Duplex scan reference map after removing checked pages',zh:'双面扫描删页后旧页码对应表',
  desc:'Map existing physical page references after removing confirmed blank backs. Reports removed references explicitly; does not inspect, reorder or delete pages.',
  zhDesc:'根据人工确认删除的空白背页换算物理页码，明确标出已删引用；不检测、重排或删除文件。',
  evidence:['https://github.com/ocrmypdf/OCRmyPDF/issues/12','https://github.com/ocrmypdf/OCRmyPDF/issues/1032','https://helpx.adobe.com/acrobat/using/manipulating-deleting-renumbering-pdf-pages.html'],
  fields:[['pages','Original number of physical pages, counting from 1','12','number'],
   ['removed','Confirmed removals: comma-separated page numbers or inclusive ranges','2, 6-7, 11','area'],
   ['refs','Old physical page references, space- or comma-separated','1, 2, 3, 7, 8, 12','area']],
  run({pages,removed,refs}){
   const int=(v,label,limit)=>{
    const s=String(v);
    if(!/^[1-9]\d{0,4}$/.test(s)||Number(s)>limit)fail(label+': expected a whole page from 1 to '+limit+'.');
    return Number(s);
   };
   const total=int(pages,'Original page count',20000);
   const input=(v,label)=>{
    const s=String(v??'').trim();
    if(!s||s.length>20000)fail(label+': enter a nonempty list of up to 20,000 characters.');
    return s;
   };
   const cut=new Uint8Array(total+1);
   let removedCount=0;
   for(const token of input(removed,'Removed pages').split(',')){
    const parts=token.trim().split('-').map(x=>x.trim());
    if(parts.length>2)fail('Removed pages: use individual numbers or ascending ranges.');
    const start=int(parts[0],'Removed page',total),end=int(parts.at(-1),'Removed page',total);
    if(start>end)fail('Removed ranges must be ascending.');
    for(let i=start;i<=end;i++){
     if(cut[i])fail('Removed page '+i+' appears more than once.');
     cut[i]=1;removedCount++;
    }
   }
   if(removedCount===total)fail('The delivered scan must retain at least one page.');
   const kept=new Uint32Array(total+1);
   for(let n=1;n<=total;n++)kept[n]=kept[n-1]+(cut[n]?0:1);
   const list=input(refs,'References').split(/[\s,]+/);
   if(list.length>2000)fail('Use at most 2,000 page references.');
   const notes=list.map((token,i)=>{
    const n=int(token,'Reference '+(i+1),total);
    return 'Old '+n+' → '+(cut[n]?'removed':'new '+kept[n]);
   });
   return ['Page count after confirmed removals: '+kept[total],...notes].join('\n');
  },expected:'Page count after confirmed removals: 8\nOld 1 → new 1\nOld 2 → removed\nOld 3 → new 2\nOld 7 → removed\nOld 8 → new 5\nOld 12 → new 8'},
 {id:'ocr-sidecar-page-coverage',title:'OCR sidecar and PDF text-layer coverage review',zh:'OCR 旁车文本与 PDF 文字层覆盖复核',
  desc:'Reconcile verified text presence per physical page. Distinguish PDF-only text, sidecar-only text and pages still needing review. Does not run OCR.',
  zhDesc:'按物理页对照已核验的文字覆盖，区分仅 PDF、有旁车无 PDF、以及待人工检查的页；不运行 OCR。',
  evidence:['https://github.com/ocrmypdf/OCRmyPDF/issues/622','https://ocrmypdf.readthedocs.io/en/latest/cookbook.html'],
  fields:[['pages','Expected physical pages, counting from 1','5','number'],
   ['src','Tab-separated physical_page, pdf_text, sidecar_text (yes, no, unknown)','physical_page\tpdf_text\tsidecar_text\n1\tyes\tyes\n2\tyes\tno\n3\tno\tyes\n4\tunknown\tno','area']],
  quickDemos:ocrDemos,ocrMergeSidecar,
  isFictionalRun:({pages,src})=>Object.values(ocrDemos).some(d=>pages===d.pages&&ocrRows(src)===d.src),
  validateTsvFile(_key,src){this.compare({pages:'2000',src});},
  preserveEditedExamplePeers:true,
  clearExamplePeersWhen:key=>key==='src',
  isFictionalField:(key,value)=>key==='pages'&&['1','4','5'].includes(value),
  compare({pages,src}){
   const pageCount=String(pages);
   if(!/^[1-9]\d{0,3}$/.test(pageCount)||Number(pageCount)>2000)fail('Enter 1 to 2,000 physical pages.');
   const total=Number(pageCount), raw=String(src??'').replace(/^\uFEFF/,'');
   if(raw.length>100000)fail('Paste up to 100,000 characters of page coverage.');
   const lines=raw.split(/\r\n?|\n/),data=new Map();
   if(lines.shift()!=='physical_page\tpdf_text\tsidecar_text')fail('Use the exact tab-separated example header.');
   const states=['yes','no','unknown'];
   for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    const row=line.split('\t'),n=Number(row[0]);
    if(row.length!==3||!/^[1-9]\d{0,3}$/.test(row[0])||n>total||data.has(n)||!row.slice(1).every(x=>states.includes(x)))fail('Line '+(i+2)+': use a unique physical page in range and two valid states.');
    data.set(n,row.slice(1));
   }
   if(!data.size)fail('Enter at least one page coverage row.');
   const notes=[];let concordant=0;
   for(let n=1;n<=total;n++){
    const status=data.get(n);
    if(!status){notes.push([n,'missing_observation','no coverage row']);continue;}
    const [pdf,sidecar]=status;
    if(pdf==='yes'&&sidecar==='yes'){concordant++;continue;}
    const [issue,label]=status.includes('unknown')?['unverified_text_presence','unverified text presence']:
      pdf==='yes'?['pdf_only','PDF text only (may be expected)']:
      sidecar==='yes'?['sidecar_only','sidecar text only; verify delivered PDF']:
      ['neither_text_layer','no text recorded in either; inspect the page'];
    notes.push([n,issue,label]);
   }
   return {total,concordant,notes};
  },
  run(values){
   const {total,concordant,notes}=this.compare(values);
   return ['Physical pages expected: '+total,'Text recorded in both: '+concordant,...notes.map(([page,,label])=>'Page '+page+': '+label)].join('\n');
  },
  reviewCsv(values){
   return ['physical_page,review_state',...this.compare(values).notes.map(([page,issue])=>page+','+issue)].join('\r\n')+'\r\n';
  },expected:'Physical pages expected: 5\nText recorded in both: 1\nPage 2: PDF text only (may be expected)\nPage 3: sidecar text only; verify delivered PDF\nPage 4: unverified text presence\nPage 5: no coverage row'},
 {id:'pdf-trim-overlay-origin-review',title:'PDF revision trim origin overlay review',zh:'两版 PDF 裁切原点叠图复核',
  desc:'Compare two pages’ TrimBox origins relative to their MediaBoxes. If trim sizes match, calculate the alignment shift for the second page. No PDF parsing or artwork comparison.',
  zhDesc:'对照两页 TrimBox 相对于各自 MediaBox 的原点；净尺寸相同时计算新版叠图平移量，不读 PDF 或比较画面。',
  evidence:['https://printplanet.com/threads/when-two-pdfs-share-a-trim-size-but-have-different-page-origins.295961/','https://github.com/jsvine/pdfplumber/issues/1426','https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf'],
  fields:[['baseMedia','Baseline MediaBox (unrotated points: left bottom right top)','-10 -8 214 308','text'],['baseTrim','Baseline TrimBox','0 0 200 300','text'],
   ['revMedia','Revision MediaBox (same coordinate convention)','0 0 224 316','text'],['revTrim','Revision TrimBox','16 8 216 308','text']],
  run({baseMedia,baseTrim,revMedia,revTrim}){
   const unit=1000000n;
   const box=(raw,label)=>{
    const tokens=String(raw??'').trim().split(/\s+/);
    if(tokens.length!==4)fail(label+': supply four space-separated coordinates.');
    const a=tokens.map(x=>{
     const m=/^(-?)(\d{1,8})(?:\.(\d{1,6}))?$/.exec(x);
     if(!m)fail(label+': use signed decimal points with at most six fractional digits.');
     return (m[1]?-1n:1n)*(BigInt(m[2])*unit+BigInt((m[3]||'').padEnd(6,'0')));
    });
    if(a[0]>=a[2]||a[1]>=a[3])fail(label+': right and top must exceed left and bottom.');
    return a;
   };
   const inspect=(m,t,label)=>{
    const [ml,mb,mr,mt]=box(m,label+' MediaBox'),[tl,tb,tr,tt]=box(t,label+' TrimBox');
    if(tl<ml||tb<mb||tr>mr||tt>mt)fail(label+': TrimBox must fit inside MediaBox.');
    return [tl-ml,tb-mb,tr-tl,tt-tb];
   };
   const f=v=>{
    const n=v<0n?-v:v,s=(n%unit).toString().padStart(6,'0').replace(/0+$/,'');
    return (v<0n?'-':'')+(n/unit)+(s?'.'+s:'');
   };
   const [ax,ay,aw,ah]=inspect(baseMedia,baseTrim,'Baseline'),[bx,by,bw,bh]=inspect(revMedia,revTrim,'Revision');
   const result=['Baseline trim origin within media: '+f(ax)+', '+f(ay)+' pt','Revision trim origin within media: '+f(bx)+', '+f(by)+' pt'];
   if(aw!==bw||ah!==bh)result.push('Trim sizes differ: '+f(aw)+' × '+f(ah)+' vs '+f(bw)+' × '+f(bh)+' pt. No alignment shift suggested.');
   else result.push('Trim sizes match: '+f(aw)+' × '+f(ah)+' pt','With MediaBox origins coincident, shift revision on x/y: '+f(ax-bx)+', '+f(ay-by)+' pt');
   return result.join('\n');
  },expected:'Baseline trim origin within media: 10, 8 pt\nRevision trim origin within media: 16, 8 pt\nTrim sizes match: 200 × 300 pt\nWith MediaBox origins coincident, shift revision on x/y: -6, 0 pt'},
 {id:'two-pass-scan-stacking-plan',title:'Two-pass simplex scan stacking plan',zh:'双次单面扫描交替页序表',
  desc:'Compose a front/back page order for separately scanned passes. Supports reversed backs and one confirmed omitted final blank; never reads or merges PDFs.',
  zhDesc:'给分两次扫描的正反面排出交替页序，可指定反面倒序和省略最后一张空白背面；不读取或合并 PDF。',
  evidence:['https://github.com/mowi12/sway-things/issues/440','https://github.com/mtblck/collated/issues/67','https://github.com/Stirling-Tools/Stirling-PDF/issues/414'],
  fields:[['fronts','Pages in the front pass, in physical sheet order','4','number'],['backs','Pages in the back pass','3','number'],
   ['order','Back pass order: same or reversed','reversed','text'],['omitted','Last physical sheet’s blank back omitted: yes or no','yes','text']],
  run({fronts,backs,order,omitted}){
   const parse=(v,label)=>{
    const s=String(v);
    if(!/^(0|[1-9]\d{0,3})$/.test(s)||Number(s)>2000)fail(label+': enter a whole number from 0 to 2,000.');
    return Number(s);
   };
   const nf=parse(fronts,'Front count'),nb=parse(backs,'Back count');
   if(!nf)fail('At least one front is required.');
   if(order!=='same'&&order!=='reversed')fail('Choose same or reversed for the back pass.');
   if(omitted!=='yes'&&omitted!=='no')fail('Enter yes or no for the final blank.');
   if(nb!==nf-(omitted==='yes'?1:0))fail('Counts do not match the stated final blank. Verify missing sides before reordering.');
   const lines=[];let page=0;
   for(let i=1;i<=nf;i++){
    lines.push('Output '+(++page)+': front pass page '+i);
    if(i<=nb)lines.push('Output '+(++page)+': back pass page '+(order==='same'?i:nb-i+1));
   }
   return ['Output pages: '+page,...lines].join('\n');
  },expected:'Output pages: 7\nOutput 1: front pass page 1\nOutput 2: back pass page 3\nOutput 3: front pass page 2\nOutput 4: back pass page 2\nOutput 5: front pass page 3\nOutput 6: back pass page 1\nOutput 7: front pass page 4'},
 {id:'svg-import-scale-review',title:'SVG viewport and import scale review',zh:'SVG 声明尺寸与导入比例复核',
  desc:'Compare declared SVG dimensions with an imported viewport in mm or inches. Check whether both pixel axes fit the older 90 px/in convention; no artwork upload.',
  zhDesc:'用毫米或英寸比较 SVG 声明尺寸与导入画板；核查像素双轴是否符合旧版每英寸 90 像素换算。无需上传图档。',
  evidence:['https://github.com/Snapmaker/Luban/issues/502','https://github.com/johannesnoordanus/svg2gcode/issues/10','https://www.w3.org/TR/css-values-4/#absolute-lengths','https://inkscape.org/release/inkscape-0.92/'],
  fields:[['svgWidth','Declared SVG root width (mm, cm, in, pt or px)','96px','text'],['svgHeight','Declared SVG root height','50mm','text'],
   ['previewUnits','Units shown by the destination app','','text'],
   ['previewWidth','Observed viewport width in the selected units','25.4','number'],['previewHeight','Observed viewport height in the selected units','49.98','number'],
   ['tolerance','Allowed difference per axis (mm, inclusive)','0.01','number']],
  validateDeclaredPair(width,height){
   return [['Declared width',width],['Declared height',height]].map(([label,value])=>{
    const m=/^(\d{1,6}(?:\.\d{1,3})?)(mm|cm|in|pt|px)$/.exec(String(value).trim());
    if(!m)fail(label+': use an explicit absolute length such as 96px or 50mm.');
    return [mm(m[1],label),m[2]];
   });
  },
  quickDemos:svgTrials,
  isFictionalRun(input){return Object.values(svgTrials).some(trial=>Object.keys(trial).every(key=>trial[key]===input[key]));},
  viewportReview({svgWidth,svgHeight,previewWidth,previewHeight,tolerance,previewUnits=''}){
   const [rootWidth,rootHeight]=this.validateDeclaredPair(svgWidth,svgHeight);
   const units={mm:[1,1],cm:[10,1],in:[127,5],pt:[127,360],px:[127,480]};
   const declared=([value,unit])=>{
    const [n,d]=units[unit];
    return [value*n,d];
   };
   const max=mm(tolerance,'Allowance',true);
   if(!['','mm','in'].includes(previewUnits))fail('Choose millimetres or inches for the observed viewport.');
   const toObserved=(value,label)=>{
    if(previewUnits!=='in'){
     const v=mm(value,label);
     return [BigInt(v),1n,fmt(v)+' mm'];
    }
    const m=/^(\d{1,6})(?:\.(\d{1,6}))?$/.exec(String(value));
    if(!m)fail(label+': enter inches with up to six decimal places.');
    const n=BigInt(m[1])*1000000n+BigInt((m[2]||'').padEnd(6,'0'));
    if(n===0n)fail(label+': size must be positive.');
    return [n*127n,5000n,String(value)+' in'];
   };
   const fits=([n,d],[a,b])=>{
    const delta=a*BigInt(d)-BigInt(n)*b;
    return (delta<0n?-delta:delta)<=BigInt(max)*BigInt(d)*b;
   };
   const axes=[['Width',rootWidth,previewWidth],['Height',rootHeight,previewHeight]].map(([label,root,observed])=>{
    const actual=toObserved(observed,'Observed '+label.toLowerCase());
    const [n,d]=declared(root),within=fits([n,d],actual);
    const declaredMm=(n/d/1000).toFixed(6).replace(/\.?0+$/,'');
    const rates=root[1]==='px'?[96,90,72].filter(rate=>fits([root[0]*127,5*rate],actual)):[];
    return {label,declaredMm,observed:actual[2],within,rates};
   });
   if(rootWidth[1]!=='px'||rootHeight[1]!=='px')return {axes,hint:'',message:''};
   const common=axes[0].rates.filter(rate=>axes[1].rates.includes(rate));
   const unique=common.length===1&&common[0];
   const message=unique===90||unique===72?
    'Both pixel axes fit '+unique+' px/in rather than 96 px/in at this tolerance. '+
      (unique===72?'This is consistent with treating pixel counts as PDF points. ':'')+
      'Check the destination import convention; this does not prove the cause.':
    unique===96?'Both axes fit the CSS reference of 96 px/in.':
    common.length?'Multiple shared fits: '+common.join(', ')+' px/in. The tolerance cannot distinguish them.':
    'No shared fit at 96, 90 or 72 px/in. '+axes.map(x=>x.label+': '+(x.rates.length?x.rates.join(', ')+' px/in':'no fit')+'.').join(' ')+
      ' Check both viewport measurements before assuming a uniform scale.';
   const hint=unique===90||unique===72?'both_fit_'+unique+'_px_per_in':unique===96?'':common.length?'ambiguous_density':'no_shared_density';
   return {axes,hint,message};
  },
  run(input){
   const {axes,message}=this.viewportReview(input);
   return [...axes.map(x=>x.label+': declared '+x.declaredMm+' mm; observed '+x.observed+'; '+(x.within?'within tolerance':'outside tolerance')),
    ...(message?[message]:[])].join('\n');
  },
  reviewCsv(input){
   const {axes,hint}=this.viewportReview(input);
   return ['axis,declared_mm,observed,observed_unit,result,hint',...axes.map(x=>[
    x.label.toLowerCase(),x.declaredMm,...x.observed.split(' '),x.within?'within_tolerance':'outside_tolerance',hint].join(','))].join('\r\n')+'\r\n';
  },expected:'Width: declared 25.4 mm; observed 25.4 mm; within tolerance\nHeight: declared 50 mm; observed 49.98 mm; outside tolerance'},
 {id:'pdf-export-page-label-check',title:'Extracted PDF page-label handoff check',zh:'PDF 抽页后导航页标签核对',
  desc:'Compare two local TSV lists of final PDF navigation labels by physical page. Distinguishes a missing observation from an intentionally blank label. Does not read or edit a PDF.',
  zhDesc:'本地打开两份 TSV，按交付 PDF 的最终物理页序核对导航标签，区分无观察记录和刻意留空。不读取或编辑 PDF。',
  evidence:['https://github.com/pdfcpu/pdfcpu/issues/1318','https://github.com/qpdf/qpdf/issues/1060','https://pymupdf.readthedocs.io/en/latest/document.html'],
  fields:[['wanted','Expected TSV: physical_page, label (final position starting at 1)','physical_page\tlabel\n1\tii\n2\t158\n3\t159\n4\t','area'],
   ['observed','Observed TSV: physical_page, label (empty label still requires the tab)','physical_page\tlabel\n1\tii\n2\t2\n4\t\n5\t160','area'],
   ['pageCount','Independent final PDF page count (optional; up to 2,000)','', 'number']],
  labelLossExample:{wanted:'physical_page\tlabel\n1\ti\n2\tA-10',observed:'physical_page\tlabel\n1\t1\n2\t2',pageCount:'2'},
  isFictionalRun({wanted,observed}){
    const clean=x=>String(x??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'');
    const w=clean(wanted),o=clean(observed);
    const reorder='physical_page\tlabel\n1\tB-7\n2\ti\n3\tA-40';
    const position='physical_page\tlabel\n1\ti\n2\tA-40\n3\tB-7';
    return w===this.labelLossExample.wanted&&o===this.labelLossExample.observed ||
      w===reorder&&(o===position||o===reorder);
  },
  exampleIgnoreFields:['pageCount'],
  readLabels(value,name){
    const s=String(value??'').replace(/^\uFEFF/,'');
    const rows=s.split(/\r\n?|\n/),map=new Map();
    if(rows.at(-1)==='')rows.pop();
    if(s.length>160000||rows.shift()!=='physical_page\tlabel'||rows.length>2000)fail(name+': use the sample TSV header and at most 2,000 rows.');
    for(const [i,row] of rows.entries()){
     if(row==='')continue;
     const [page,label,...rest]=row.split('\t');
     if(!/^[1-9]\d{0,6}$/.test(page)||label===undefined||rest.length||label.length>120||/[\u0000-\u001f\u007f]/.test(label)||map.has(Number(page)))
      fail(name+' line '+(i+2)+': enter a unique, positive physical page and one label cell.');
     map.set(Number(page),label);
    }
   return map;
  },
  validateTsvFile(key,value){
   if(key!=='wanted'&&key!=='observed')fail('Choose the expected or observed label list.');
   const labels=this.readLabels(value,key==='wanted'?'Expected':'Observed');
   if(key==='wanted'&&!labels.size)fail('Provide at least one expected page label.');
  },
  run({wanted,observed,pageCount=''}){
   const target=this.readLabels(wanted,'Expected'),actual=this.readLabels(observed,'Observed'),notes=[];
   if(!target.size)fail('Provide at least one expected page label.');
   const count=String(pageCount);
   if(count&&(!/^[1-9]\d{0,3}$/.test(count)||Number(count)>2000))fail('Final PDF page count: enter 1 to 2,000, or leave it blank.');
   const total=Number(count);
   const listed=[...new Set([...target.keys(),...actual.keys()])].sort((a,b)=>a-b);
   if(total&&listed.at(-1)>total)fail('Page '+listed.at(-1)+' is above the supplied final PDF page count. Check the lists and the document revision.');
   const pages=total?Array.from({length:total},(_,i)=>i+1):listed;
   const show=s=>s===''?'(blank)':JSON.stringify(s);
   for(const p of pages){
    if(!target.has(p)&&!actual.has(p))notes.push('Page '+p+': absent from both lists; inspect this position');
    else if(!target.has(p))notes.push('Page '+p+': observed only '+show(actual.get(p)));
    else if(!actual.has(p))notes.push('Page '+p+': no observed row; expected '+show(target.get(p)));
    else if(target.get(p)!==actual.get(p))notes.push('Page '+p+': expected '+show(target.get(p))+', observed '+show(actual.get(p)));
   }
   return [...(total?['Independent page count supplied: '+total]:[]),'Expected positions: '+target.size,'Observed positions: '+actual.size,'Positions to review: '+notes.length,...notes].join('\n');
  },expected:'Expected positions: 4\nObserved positions: 4\nPositions to review: 3\nPage 2: expected "158", observed "2"\nPage 3: no observed row; expected "159"\nPage 5: observed only "160"'},
 {id:'iiif-full-canvas-ratio-review',title:'IIIF full-canvas image ratio review',zh:'IIIF 满画布图像比例复核',
  desc:'Compare canvas and image dimensions for full-frame painting handoffs. Scaled images with the same ratio match; intentional crops or partial painting targets are outside scope.',
  zhDesc:'对照满画布交付的画布与图像尺寸。等比例缩放可以通过；不检查刻意裁切或局部画布。',
  evidence:['https://github.com/UniversalViewer/universalviewer/issues/778','https://iiif.io/api/presentation/3.0/#canvas'],
  fields:[['tolerance','Allowed relative aspect-ratio difference (%, 0 to 10, up to two decimals)','0.1','number'],
   ['sizes','Full-frame rows (TSV): canvas, canvas_width, canvas_height, image_width, image_height','canvas\tcanvas_width\tcanvas_height\timage_width\timage_height\nCover\t1200\t1600\t2400\t3200\nFoldout\t1600\t1200\t2400\t3200','area']],
  run({tolerance,sizes}){
   const pct=/^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(String(tolerance));
   if(!pct)fail('Tolerance: enter 0 to 10 percent with up to two decimals.');
   const bp=BigInt(pct[1])*100n+BigInt((pct[2]||'').padEnd(2,'0'));
   if(bp>1000n)fail('Tolerance: enter 0 to 10 percent.');
   const s=String(sizes??'').replace(/^\uFEFF/,''),lines=s.split(/\r\n?|\n/),used=new Set(),notes=[];
   if(lines.at(-1)==='')lines.pop();
   if(s.length>160000||lines.shift()!=='canvas\tcanvas_width\tcanvas_height\timage_width\timage_height'||lines.length>1000)
    fail('Use the sample TSV header and at most 1,000 canvases.');
   for(const [i,row] of lines.entries()){
    if(row==='')continue;
    const [id,...n]=row.split('\t');
    if(!id.trim()||id.length>120||/[\u0000-\u001f\u007f]/.test(id)||used.has(id)||n.length!==4||n.some(x=>!/^[1-9]\d{0,7}$/.test(x)))
     fail('Line '+(i+2)+': enter a unique canvas ID and four positive whole-pixel dimensions.');
    used.add(id);
    const [cw,ch,iw,ih]=n.map(BigInt),base=cw*ih,delta=iw*ch-base;
    if((delta<0n?-delta:delta)*10000n>base*bp)
     notes.push(id+': canvas '+cw+' × '+ch+'; image '+iw+' × '+ih);
   }
   if(!used.size)fail('Provide at least one full-canvas row.');
   return ['Full-canvas rows checked: '+used.size,'Ratio mismatches: '+notes.length,...notes].join('\n');
  },expected:'Full-canvas rows checked: 2\nRatio mismatches: 1\nFoldout: canvas 1600 × 1200; image 2400 × 3200'},
 {id:'epub-body-reading-order-handoff',title:'EPUB primary reading-order handoff',zh:'EPUB 正文阅读顺序交付复核',
  desc:'Compare editor-approved chapter IDs to the primary spine or extracted output order. Paste matching IDs or locally read them from an extracted OPF; does not open or validate a whole EPUB.',
  zhDesc:'将编辑确认的章节 ID 顺序与主书脊顺序或提取结果对照。可粘贴相同 ID 或本地读取已提取的 OPF；不读取整个 EPUB 或验证其合规性。',
  evidence:['https://github.com/oscarbol09/audiobard/issues/77','https://github.com/ignatenkofi/docshelf-mcp/issues/29','https://www.w3.org/TR/epub-33/#sec-spine-elem'],
  fields:[['planned','Approved primary chapter IDs, one per line (case-sensitive)','preface\nchapter-1\nchapter-10','area'],
   ['delivered','Delivered primary IDs in reading order, one per line','preface\nchapter-10\nchapter-1\nnotes','area']],
  compare({planned,delivered}){
   const read=(value,name)=>{
    const s=String(value??'').replace(/^\uFEFF/,''),lines=s.split(/\r\n?|\n/),items=[];
    if(lines.at(-1)==='')lines.pop();
    if(s.length>160000||lines.length>2000)fail(name+': use at most 2,000 IDs.');
    for(const [i,id] of lines.entries()){
     if(!id)continue;
     if(id!==id.trim()||id.length>160||/[\u0000-\u001f\u007f]/.test(id))fail(name+' line '+(i+1)+': enter one ID without surrounding whitespace.');
     items.push(id);
    }
    return items;
   };
   const a=read(planned,'Approved'),b=read(delivered,'Delivered'),findings=[];
   if(!a.length)fail('Provide at least one approved chapter ID.');
   for(let i=0;i<Math.max(a.length,b.length);i++){
    if(a[i]===b[i])continue;
    findings.push({position:i+1,issue:b[i]===undefined?'missing':a[i]===undefined?'extra':'mismatch',approved:a[i],delivered:b[i]});
   }
   return {a,b,findings};
  },
  run(values){
   const {a,b,findings}=this.compare(values);
   const notes=findings.map(({position,issue,approved,delivered})=>'Position '+position+': '+(
    issue==='missing'?'missing '+JSON.stringify(approved):issue==='extra'?'extra '+JSON.stringify(delivered):
      'expected '+JSON.stringify(approved)+', found '+JSON.stringify(delivered)));
   return ['Approved IDs: '+a.length,'Delivered IDs: '+b.length,'Positions to review: '+notes.length,...notes].join('\n');
  },
  reviewCsv(values){
   return ['reading_position,issue',...this.compare(values).findings.map(({position,issue})=>position+','+issue)].join('\r\n')+'\r\n';
  },expected:'Approved IDs: 3\nDelivered IDs: 4\nPositions to review: 3\nPosition 2: expected "chapter-1", found "chapter-10"\nPosition 3: expected "chapter-10", found "chapter-1"\nPosition 4: extra "notes"'},
 {id:'linear-barcode-quiet-zone-proof',title:'Linear barcode quiet-zone proof check',zh:'一维条码左右静区打样复核',
  desc:'Compare measured left and right blank margins against a supplied module width and required module counts. Does not read a barcode or certify scanning.',
  zhDesc:'按提供的模块宽度和指定模块数核对实测左右留白。不识别条码，不保证扫描或验收。',
  evidence:['https://github.com/woo-j/OkapiBarcode/issues/129','https://github.com/bwipp/postscriptbarcode/issues/245'],
  fields:[['unit','Measurement unit','mm','text'],['module','Measured narrow module width','0.33','number'],
   ['left','Measured left blank margin','3.50','number'],['right','Measured right blank margin','3.00','number'],
   ['minLeft','Required left modules, from your specification','11','number'],['minRight','Required right modules, from your specification','7','number'],
   ['uncertainty','Optional ± bound on each measured length','0','number']],
  resetDependentFields:{unit:['module','left','right','uncertainty']},
  resetDependentMessage:'Lengths cleared; re-enter them in the selected unit. Module counts were kept.',
  quickDemos:{
   ean13Symmetric:{unit:'px',module:'3',left:'27',right:'28',minLeft:'11',minRight:'7',uncertainty:'0'},
   ean13Redistributed:{unit:'px',module:'3',left:'33',right:'22',minLeft:'11',minRight:'7',uncertainty:'0'}
  },
  isFictionalRun(values){
   if(Number(values.minLeft)!==11||Number(values.minRight)!==7||Number(values.uncertainty??'')!==0)return false;
   const matches=triples=>triples.some(([module,left,right])=>
    Number(values.module)===module&&Number(values.left)===left&&Number(values.right)===right);
   if(values.unit==='px')return matches([[3,27,28],[3,33,22],[3,33,28]]);
   // Keep pasted copies of the previous nominal-300-dpi examples out of use totals.
   return (values.unit??'mm')==='mm'&&matches([[0.254,2.286,2.371],[0.254,2.794,1.863]]);
  },
  normalizeExample(key,value){return key==='uncertainty'&&value===''?'0':value;},
  run({unit='mm',module,left,right,minLeft,minRight,uncertainty}){
   if(unit!=='mm'&&unit!=='px')fail('Choose millimetres or pixels.');
   const length=(value,label,zero=false)=>mm(String(value).replace(/^\.(?=\d)/,'0.'),label,zero,unit);
   const width=length(module,'Module width'),bound=length(String(uncertainty??'').trim()||'0','Measurement bound',true);
   if(bound>=width)fail('Measurement bound must be smaller than the measured module width.');
   const units=(raw,label)=>{
    if(!/^[1-9]\d?$/.test(String(raw)))fail(label+': use a whole number of modules, 1 to 99.');
    return Number(raw);
   };
   const compare=(label,raw,minimum)=>{
    const measured=length(raw,label+' blank margin',true),count=units(minimum,label+' minimum'),required=width*count;
    if(!bound)return {measured,required,text:label+': '+fmt(measured)+' '+unit+' measured; '+fmt(required)+' '+unit+' required; '+(measured<required?fmt(required-measured)+' '+unit+' short':'meets supplied minimum')};
    const low=Math.max(0,measured-bound),high=measured+bound;
    const min=(width-bound)*count,max=(width+bound)*count;
    const status=low>=max?'meets supplied minimum across bounds':high<min?'short across bounds':'inconclusive; remeasure before deciding';
    return {text:label+': '+fmt(low)+'–'+fmt(high)+' '+unit+' possible margin; '+fmt(min)+'–'+fmt(max)+' '+unit+' possible requirement; '+status};
   };
   const l=compare('Left',left,minLeft),r=compare('Right',right,minRight);
   const lines=[l.text,r.text];
   if(!bound){
    // Thousandths of the selected unit. A positive offset moves the symbol right.
    const lo=l.required-l.measured,hi=r.measured-r.required;
    if(lo>hi)lines.push('Shifting alone cannot fit. Total clear space is '+fmt(lo-hi)+' '+unit+' short.');
    else if(lo>0||hi<0){
     const step=unit==='px'?1000:1;
     const move=lo>0?Math.ceil(lo/step)*step:Math.floor(hi/step)*step;
     if(move<lo||move>hi)lines.push('No whole-pixel shift fits both margins. Recheck the export at native resolution.');
     else lines.push('Fixed width: shift the symbol '+(move>0?'right ':'left ')+fmt(Math.abs(move))+' '+unit+
      ' without scaling. New margins: '+fmt(l.measured+move)+' '+unit+' left, '+fmt(r.measured-move)+' '+unit+' right. Remeasure the proof.');
    }
   }
   return [...lines,
    ...(unit==='px'?['Image proportions only; printed size and scanning were not verified.']:[])].join('\n');
  },expected:'Left: 3.5 mm measured; 3.63 mm required; 0.13 mm short\nRight: 3 mm measured; 2.31 mm required; meets supplied minimum\nFixed width: shift the symbol right 0.13 mm without scaling. New margins: 3.63 mm left, 2.87 mm right. Remeasure the proof.'},
 {id:'saddle-stitch-creep-shift-table',title:'Saddle-stitched booklet creep shift table',zh:'骑马订小册子逐张爬移复核表',
  desc:'Break a bindery-approved total two-page spread creep value into approximate per-page shifts. Uses the Adobe outer/inner anchor convention; does not estimate creep from paper stock.',
  zhDesc:'把装订方已确认的整跨页爬移量换算成逐张单页位移。采用 Adobe 外张／内张固定约定，不从纸厚推算爬移。',
  evidence:['https://helpx.adobe.com/indesign/desktop/print/print-booklets/adjust-creep-settings-in-booklets.html','https://helpx.adobe.com/indesign/desktop/print/print-booklets/impose-documents-for-booklet-printing.html'],
  fields:[['sheets','Sheets in one nested saddle-stitched booklet','4','number'],
   ['creep','Approved signed total spread creep in points (not per page)','-24','number']],
  run({sheets,creep}){
   if(!/^[1-9]\d{0,2}$/.test(String(sheets))||Number(sheets)>128)fail('Enter 1 to 128 sheets in one nested booklet.');
   const p=/^(-?)(\d{1,4})(?:\.(\d{1,3}))?$/.exec(String(creep));
   if(!p)fail('Enter signed creep in points with up to three decimal places.');
   const n=Number(sheets),mag=BigInt(p[2])*1000n+BigInt((p[3]||'').padEnd(3,'0')),negative=p[1]==='-';
   if(n===1&&mag>0n)fail('A one-sheet booklet has no creep steps. Enter zero.');
   const denom=2n*BigInt(Math.max(n-1,1));
   const rows=Array.from({length:n},(_,i)=>{
    const step=BigInt(negative?i:n-1-i),exact=mag*step;
    if(exact===0n)return 'Sheet '+(i+1)+': 0 pt per page';
    const rounded=(exact+denom/2n)/denom;
    return 'Sheet '+(i+1)+': '+(rounded===0n?'<0.001':fmt(Number(rounded)))+' pt per page '+(negative?'toward':'away from')+' the spine';
   });
   return ['Sheets (outer → inner): '+n,'Anchor: '+(mag===0n?'no shift':negative?'outermost':'innermost'),...rows].join('\n');
  },expected:'Sheets (outer → inner): 4\nAnchor: outermost\nSheet 1: 0 pt per page\nSheet 2: 4 pt per page toward the spine\nSheet 3: 8 pt per page toward the spine\nSheet 4: 12 pt per page toward the spine'},
  {id:'pdffonts-embedding-handoff',title:'PDF font embedding handoff from pdffonts',zh:'PDF 字体嵌入报告复核',
   desc:'Review font embedding in a Poppler pdffonts report and optionally compare expected font names. Neither check verifies glyphs or licensing.',
   zhDesc:'复核 Poppler pdffonts 报告的字体嵌入，并可对照预期字体名称。两项检查均不验证字形或许可。',
   evidence:['https://github.com/xournalpp/xournalpp/issues/7346','https://github.com/storytold/gridcraft/issues/3529','https://github.com/storytold/gridcraft/issues/3724','https://manpages.debian.org/trixie/poppler-utils/pdffonts.1.en.html'],
   exampleIgnoreFields:['names'],
   fields:[['src','Paste standard output from: pdffonts FILE (omit the shell command and errors)',
    'name                                 type              encoding         emb sub uni object ID\n------------------------------------ ----------------- ---------------- --- --- --- ---------\nABCDEF+DemoSans                      TrueType          WinAnsi          yes yes yes      7  0\nDemoDisplay                          Type 1            Custom           no  no  no       9  0\nDemoMark                             Type 3            Custom           yes no  no      10  0','area'],
    ['names','Expected font names (optional; one per line, case-sensitive)','','area']],
   run({src,names}){
    const text=String(src??'').replace(/^\uFEFF/,''),lines=text.split(/\r\n?|\n/);
    if(text.length>160000||lines.length>2003)fail('Paste no more than 2,000 font rows.');
    const header=lines.shift()?.trim(),divider=lines.shift()?.trim();
    if(!/^name\s+type\s+encoding\s+emb\s+sub\s+uni\s+object\s+ID$/.test(header??'')||!/^-+(?:\s+-+){6}$/.test(divider??''))fail('Paste the standard pdffonts table including the name/type header and dashed row; do not use -subst.');
    const expected=new Set(),reported=new Set(),notEmbedded=new Set(),expectedText=String(names??'').replace(/^\uFEFF/,'');
    if(expectedText.length>32000)fail('Expected names: use at most 200 names (32,000 characters total).');
    for(const [i,raw] of expectedText.split(/\r\n?|\n/).entries()){
     const name=raw.trim();
     if(!name)continue;
     if(name.length>600||/[\u0000-\u001f\u007f]/.test(raw)||name==='[none]')fail('Expected names, line '+(i+1)+': enter one literal font name, not a tab-separated row or [none].');
     if(expected.has(name))fail('Expected names, line '+(i+1)+': repeated name.');
     if(expected.size===200)fail('Expected names: use at most 200 names.');
     expected.add(name);
    }
    const notes=[],objects=new Set(),unnamed=[];
    let count=0,embedded=0,subset=0,absent=0,noExplicitMap=0;
    for(const [i,raw] of lines.entries()){
     const line=i+3;
     if(!raw.trim())continue;
     if(/[\u0000-\u0008\u000b-\u001f\u007f]/.test(raw))fail('Line '+line+': remove terminal control characters.');
     // Read the flags and object ID from the right; long name fields move later columns.
     const m=/^(.+)\s+(yes|no)\s+(yes|no)\s+(yes|no)\s+(?:(\d{1,12})\s+(\d{1,12})|(\[none\]))$/.exec(raw.trim());
     const prefix=m?.[1].trimEnd()??'';
     const font=/^(.+?)\s+(?:CID\s+)?(?:Type\s+[013]C?|TrueType|unknown)(?:\s+\(OT\))?\s+\S+$/.exec(prefix);
     if(!m||!font||prefix.length>600)fail('Line '+line+': not a supported pdffonts row (name, type, encoding, three yes/no flags and object ID).');
     const ref=m[7]?'unavailable':String(BigInt(m[5]))+' '+String(BigInt(m[6]));
     if(!m[7]&&objects.has(ref))fail('Line '+line+': repeated font object ID; use one report for a single PDF.');
     if(!m[7])objects.add(ref);
     count++;
     if(m[4]==='no')noExplicitMap++;
     const rawName=font[1].trim(),label='Line '+line+' (object '+ref+', '+JSON.stringify(rawName)+'): ';
     if(expected.size){
      if(rawName==='[none]')unnamed.push(label+'no name to compare');
      else {
       const name=m[3]==='yes'?rawName.replace(/^[A-Z]{6}\+(?=.)/,''):rawName;
       reported.add(name);
       if(m[2]==='no')notEmbedded.add(name);
      }
     }
     if(m[2]==='no'){absent++;notes.push(label+'not reported as embedded');}
     else {embedded++;if(m[3]==='yes')subset++;}
    }
    const report=(!count?['Font rows: 0','No font objects were listed in the pasted scope. This is not evidence that rendered text, outlined text or raster artwork is correct.']:
     ['Font rows: '+count,'Reported embedded: '+embedded+' (including '+subset+' subset)','Not reported as embedded: '+absent,...notes,
      'No explicit ToUnicode map reported: '+noExplicitMap+' (separate from embedding; not a text extraction verdict)']);
    if(expected.size){
     const missing=[...expected].filter(n=>!reported.has(n)),unlisted=[...reported].filter(n=>!expected.has(n));
     const matchingNotEmbedded=[...expected].filter(n=>notEmbedded.has(n));
     const show=(label,values)=>label+': '+values.length+(values.length?' — '+values.map(n=>JSON.stringify(n)).join(', '):'');
     report.push('','Expected-name comparison (pasted scope only):',
      'Expected names present: '+(expected.size-missing.length)+' / '+expected.size,
      show('Expected names not reported',missing),show('Reported names not on the list',unlisted),
      show('Expected names with a nonembedded object',matchingNotEmbedded),'Unnamed objects: '+unnamed.length,...unnamed,
      'Name agreement does not verify the font program, glyph coverage, rendering, or PDF/X compliance.');
    }
    return report.join('\n');
   },expected:'Font rows: 3\nReported embedded: 2 (including 1 subset)\nNot reported as embedded: 1\nLine 4 (object 9 0, "DemoDisplay"): not reported as embedded\nNo explicit ToUnicode map reported: 2 (separate from embedding; not a text extraction verdict)'},
  {id:'print-spot-plate-name-readback',title:'Print spot plate name readback',zh:'印刷专色版名称回读',
   desc:'Compare approved and observed spot plate names by sheet side or packaging SKU and side. Flag missing cut, crease or white-ink names in local TSV inventories. No PDF inspection, geometry or overprint check.',
   zhDesc:'按印张面或包装 SKU 与印面核对实际与批准的专色版名称。用本地 TSV 清单检查裁切、折线或白墨版名；不读取 PDF，不检查几何或叠印。',
   evidence:['https://github.com/tracedraw/tracedraw/issues/1927','https://github.com/4003player/SpotSeparator/issues/4','https://github.com/4003player/SpotSeparator/blob/master/README.md'],
   fields:[['plan','Approved plate inventory','side\tspot\nfront\tCutContour\nfront\tOpaque White\nback\t','area'],
    ['observed','Observed plate inventory','side\tspot\nfront\tCutcontour\nfront\tOpaque White','area']],
   packagePlates,
   discardPriorOnFile:true,holdFailedFileInputs:true,preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
   validateTsvFile(key,text){plateInventory(text,key==='plan'?'Approved':'Observed');},
   isFictionalField(key,value){return [packagePlates[key],this.fields.find(([k])=>k===key)?.[2]].includes(plateSampleText(value));},
   clearExamplePeersWhen(key,value){return !this.isFictionalField(key,value);},
   isFictionalRun(values){return this.fields.every(([key])=>this.isFictionalField(key,values[key]));},
   run(input){
    const {batch,approved,checked,missingSides,findings}=plateComparison(input);
    return [batch?'Scope: each SKU and side compared independently.':null,'Approved sides: '+approved,'Approved sides with observations: '+checked,
     'Unverified approved sides: '+missingSides,'Findings: '+findings.length,...findings.map(f=>f.detail)].filter(Boolean).join('\n');
   },
   reviewCsv(input){
    return ['approved_line,observed_line,issue',...plateComparison(input).findings.map(f=>[f.approvedLine,f.observedLine,f.code].join(','))].join('\r\n')+'\r\n';
   },expected:'Approved sides: 2\nApproved sides with observations: 1\nUnverified approved sides: 1\nFindings: 3\n"front": approved plate missing: "CutContour"\n"front": unplanned observed plate: "Cutcontour"\n"back": no observations supplied for this side'},
  {id:'epub-mimetype-prefix-check',title:'EPUB mimetype first-entry check',zh:'EPUB 首条 mimetype 封装检查',
   desc:'Read the first 128 local bytes and check the stored EPUB mimetype entry. Does not expand the archive, check its central directory or replace EPUBCheck.',
   zhDesc:'本地读取开头最多 128 字节，复核 EPUB 的不压缩 mimetype 首条记录。不解包、不检查中心目录，不替代 EPUBCheck。',
   evidence:['https://www.w3.org/TR/epub-33/#sec-zip-container-mime','https://github.com/w3c/epubcheck/issues/1779'],
   fields:[['prefix','First 128 bytes or fewer as plain hex (or select the .epub file above)',
    '504b03040a0000000000000000006f61ab2c1400000014000000080000006d696d65747970656170706c69636174696f6e2f657075622b7a6970','area']],
   normalizeRawExample:(_,input)=>String(input??'').replace(/[ \t\r\n]/g,'').toLowerCase(),
   run({prefix}){
    const raw=String(prefix??'');
    if(raw.length>2048)fail('Use at most the first 128 bytes as plain hex.');
    const packed=raw.replace(/[ \t\r\n]/g,'');
    if(!/^(?:[0-9a-f]{2}){1,128}$/i.test(packed))fail('Provide 1 to 128 bytes of hex without offsets or an ASCII column.');
    const b=Uint8Array.from(packed.match(/../g),x=>parseInt(x,16)),notes=[];
    const u16=i=>b[i]+b[i+1]*256;
    const u32=i=>u16(i)+u16(i+2)*65536;
    const label='Bytes inspected: '+b.length;
    if(b.length<30)return [label,'Inconclusive: not enough bytes for a ZIP local header.'].join('\n');
    if(u32(0)!==0x04034b50)return [label,'Finding: the file does not begin with a ZIP local header.'].join('\n');
    const flags=u16(6),method=u16(8),n=u16(26),extra=u16(28);
    const isMime=n===8&&b.length>=38&&String.fromCharCode(...b.slice(30,38))==='mimetype';
    if(n===8&&b.length<38)return [label,'Inconclusive: incomplete first-entry filename.'].join('\n');
    if(!isMime)return [label,'Finding: the first local ZIP entry is not named mimetype.'].join('\n');
    if(method!==0)notes.push('Finding: the mimetype compression method is not STORED (0).');
    if(flags&(1|64|8192))notes.push('Finding: the mimetype header indicates encryption or masked values.');
    if(extra!==0)notes.push('Finding: the mimetype local header declares an extra field.');
    if(flags&8)notes.push('Inconclusive: a data descriptor is signaled; this check does not read descriptor-based sizes or CRC.');
    else if(method===0&&!(flags&(1|64|8192))){
     if(u32(18)!==20||u32(22)!==20)notes.push('Finding: stored MIME size fields must both be 20 bytes.');
     if(u32(14)!==0x2cab616f)notes.push('Finding: the local-header CRC does not match the required MIME string.');
     const start=38+extra;
     if(b.length<start+20)notes.push('Inconclusive: not enough bytes to read the complete MIME payload.');
     else if(String.fromCharCode(...b.slice(start,start+20))!=='application/epub+zip')notes.push('Finding: the MIME payload is not exactly application/epub+zip.');
    }
    return [label,'First local ZIP entry: mimetype',...(notes.length?notes:['Checked header and first-entry payload match the narrow EPUB MIME rules.']), 'Central directory and the rest of the publication were not checked.'].join('\n');
   },expected:'Bytes inspected: 58\nFirst local ZIP entry: mimetype\nChecked header and first-entry payload match the narrow EPUB MIME rules.\nCentral directory and the rest of the publication were not checked.'},
  {id:'epub-distributor-isbn-readback',title:'EPUB and distributor ISBN-13 handoff',zh:'EPUB 与分销目录 ISBN-13 对照复核',
   desc:'Compare the assigned ISBN-13 for each edition with the ebook’s ISBN metadata and the distributor record. Does not infer an ISBN from a UUID or approve an assignment.',
   zhDesc:'把每个版本已分配的 ISBN-13 与电子书元数据和分销记录对照。不从 UUID 猜 ISBN，不核准号码分配。',
   evidence:['https://github.com/thoth-pub/thoth/issues/580','https://github.com/adulau/the-art-of-pivoting/pull/16','https://ns.editeur.org/onix/en/5/15'],
   fields:[['src','TSV: edition, approved_isbn13, epub_isbn, distributor_isbn13','edition\tapproved_isbn13\tepub_isbn\tdistributor_isbn13\nProof A\t978-1-234-56789-7\turn:isbn:9781234567897\t9781234567002\nProof B\t9791234567896\t\t9791234567896','area']],
   run({src}){
    const raw=String(src??'').replace(/^\uFEFF/,''),lines=raw.split(/\r\n?|\n/);
    if(lines.at(-1)==='')lines.pop();
    if(raw.length>160000||lines.shift()!=='edition\tapproved_isbn13\tepub_isbn\tdistributor_isbn13'||lines.length>2000)fail('Use the example TSV header and up to 2,000 rows.');
    const isbn=input=>{
     const s=input.replace(/^urn:isbn:/i,'').replace(/[- ]/g,'');
     if(!/^(?:978\d|979[1-9])\d{9}$/.test(s))return null;
     const weighted=[...s].reduce((sum,c,i)=>sum+Number(c)*(i%2?3:1),0);
     return weighted%10===0?s:null;
    };
    const seen=new Set(),notes=[];
    let matched=0;
    for(const [i,row] of lines.entries()){
     if(!row)continue;
     const f=row.split('\t'),[key,plan,inner,outer]=f,n=i+2;
     if(f.length!==4||!key||seen.has(key)||f.some(c=>c!==c.trim()||c.length>160||/[\u0000-\u001f\u007f]/.test(c)))fail('Line '+n+': use four columns with a unique nonblank edition key.');
     seen.add(key);
     const expected=isbn(plan);
     if(!expected)fail('Line '+n+': the approved value must be a validly formed ISBN-13 with a matching check digit.');
     const findings=[];
     for(const [label,value] of [['EPUB',inner],['Distributor',outer]]){
      if(!value){findings.push(label+' ISBN not supplied');continue;}
      const observed=isbn(value);
      if(!observed)findings.push(label+' value is not a usable ISBN-13');
      else if(observed!==expected)findings.push(label+' ISBN differs from approved');
     }
     if(findings.length)notes.push('Line '+n+': '+findings.join('; '));else matched++;
    }
    if(!seen.size)fail('Provide at least one approved edition.');
    return ['Editions supplied: '+seen.size,'Both readbacks match approved: '+matched,'Editions to review: '+notes.length,...notes].join('\n');
   },expected:'Editions supplied: 2\nBoth readbacks match approved: 0\nEditions to review: 2\nLine 2: Distributor ISBN differs from approved\nLine 3: EPUB ISBN not supplied'}
 ];
})();
