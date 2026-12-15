(() => {
'use strict';
const norm='https://www.unicode.org/reports/tr15/', grapheme='https://www.unicode.org/reports/tr29/', bidi='https://www.unicode.org/reports/tr9/';
const utf8='https://www.rfc-editor.org/rfc/rfc3629.html', enc='https://encoding.spec.whatwg.org/', unicode='https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/';
const ucd='https://www.unicode.org/Public/17.0.0/ucd/PropList.txt';
const f=(key,label,value,type='text')=>[key,label,value,type];
const forms=['NFC','NFD','NFKC','NFKD'];
const isolated=/[\uD800-\uDFFF]/u;
const utf8Width=p=>p<=0x7F?1:p<=0x7FF?2:p<=0xFFFF?3:4;
const cp=s=>'U+'+s.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');
const hx=(v,k=2)=>v.toString(16).toUpperCase().padStart(k,'0');
function plain(raw,label,allowEmpty=false){
 const s=String(raw??'');if((!allowEmpty&&!s.length)||s.length>20000||isolated.test(s))throw Error('Use '+(allowEmpty?'at most':'1 to')+' 20,000 UTF-16 units of complete Unicode '+label+'.');return s;
}
function mode(x){
 if(!forms.includes(x))throw Error('Choose NFC, NFD, NFKC or NFKD.');return x;
}
function whole(x,label){
 const s=String(x??'').trim(),n=Number(s);
 if(!/^\d+$/.test(s)||!Number.isSafeInteger(n))throw Error(label+' must be a nonnegative safe integer.');return n;
}
function hex(raw,width){
 const s=String(raw??'').trim();if(!s.length||s.length>60000)throw Error('Supply nonempty hex bytes or units, at most 60,000 characters.');
 const parts=s.split(/[\t\n\r ]+/),rx=new RegExp('^[a-f0-9]{'+width+'}$','i');
 if(!parts.every(x=>rx.test(x)))throw Error('Use whitespace-separated hex '+(width===2?'bytes of two':'units of four')+' digits each.');
 return parts.map(x=>parseInt(x,16));
}
const segments=s=>new Intl.Segmenter('und',{granularity:'grapheme'}).segment(s);
const jsonString=x=>JSON.stringify(x);
const preview=s=>jsonString(s.length>1000?s.slice(0,999).replace(/[\uD800-\uDBFF]$/,'')+'…':s);
function utf8issue(a){
 for(let i=0;i<a.length;){
  const b=a[i];if(b<=0x7F){i++;continue;}
  let length=0,lo=0x80,hi=0xBF;
  if(b>=0xC2&&b<=0xDF)length=2;
  else if(b>=0xE0&&b<=0xEF){length=3;if(b===0xE0)lo=0xA0;if(b===0xED)hi=0x9F;}
  else if(b>=0xF0&&b<=0xF4){length=4;if(b===0xF0)lo=0x90;if(b===0xF4)hi=0x8F;}
  if(!length)return [i,'invalid leading byte'];
  for(let j=1;j<length;j++){
   if(i+j===a.length)return [a.length,'truncated sequence starting at byte '+i];
   const c=a[i+j];
   if(c<(j===1?lo:0x80)||c>(j===1?hi:0xBF))return [i+j,'byte '+hx(c)+' not permitted after lead '+hx(b)+' at byte '+i];
  }
  i+=length;
 }
 return null;
}
const points=s=>[...s].map(cp).join(' ')||'(empty)';
const txtBase='The team reached an agreement after the call.\nSet the unit to the low-power mode.\nRecord the approved setting.';
const txtDemo=txtBase.replace('approved','approv\u200Bed');
const txtSamples=new Set([txtBase,txtDemo,txtBase.replace('low-power','lowpower')]);
// Pinned public pypdf 6.12.2 controls, for analytics exclusion only.
// Do not bundle the extracted source text or transmit fingerprints.
const txtPublicSampleHashes=new Map([[5,0x394570ee],[1660,0x55abceca],[984,0xf6dedd5a],[2652,0xd13abfb2],[2192,0xe4d2f2bf]]);
function isTxtSample(input){
 if(input==='\uFEFFA'||input==='A\uFEFF')return true;
 const text=String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
 if(txtSamples.has(text))return true;
 const target=txtPublicSampleHashes.get(text.length);
 if(target===undefined)return false;
 let hash=0x811c9dc5;
 for(const ch of text)hash=Math.imul(hash^ch.codePointAt(0),0x01000193);
 return (hash>>>0)===target;
}
const txtControls=new Map([[0x00AD,'soft_hyphen'],[0x200B,'zero_width_space'],[0x200C,'joiner_review'],[0x200D,'joiner_review'],[0x2060,'word_joiner'],[0x061C,'bidi_review'],[0x200E,'bidi_review'],[0x200F,'bidi_review']]);
function scanTxt(text,report){
 if(typeof text!=='string'||!text.length||text.length>160000||isolated.test(text))throw Error('Use 1 to 160,000 UTF-16 units of complete Unicode text.');
 let line=1,col=1,cr=false,total=0,offset=0;
 for(const ch of text){
  if(ch==='\r'||ch==='\n'){
   if(ch==='\r'||!cr)line++;
   col=1;cr=ch==='\r';offset+=ch.length;continue;
  }
  cr=false;
  const p=ch.codePointAt(0);
  const kind=p===0xFEFF?(line===1&&col===1?'leading_bom_review':'embedded_feff')
   :p===0x0C?'form_feed'
   :p<0x20&&p!==9||p>=0x7F&&p<=0x9F?'control_code'
   :p>=0x202A&&p<=0x202E||p>=0x2066&&p<=0x2069?'bidi_review':txtControls.get(p);
  if(kind){total++;report(line,col,cp(ch),kind,offset,offset+ch.length);}
  col++;offset+=ch.length;
 }
 return total;
}
const txtPosition=(line,col,code,kind,from,to)=>({field:'text',from,to,line,label:'Line '+line+', column '+col+': '+code+' ('+kind+').'});
const spaces=new Map([[0x09,'TAB'],[0x0A,'LF'],[0x0B,'VERTICAL TAB'],[0x0C,'FORM FEED'],[0x0D,'CR'],[0x20,'SPACE'],[0x85,'NEXT LINE'],[0xA0,'NO-BREAK SPACE'],[0x1680,'OGHAM SPACE MARK'],[0x2000,'EN QUAD'],[0x2001,'EM QUAD'],[0x2002,'EN SPACE'],[0x2003,'EM SPACE'],[0x2004,'THREE-PER-EM SPACE'],[0x2005,'FOUR-PER-EM SPACE'],[0x2006,'SIX-PER-EM SPACE'],[0x2007,'FIGURE SPACE'],[0x2008,'PUNCTUATION SPACE'],[0x2009,'THIN SPACE'],[0x200A,'HAIR SPACE'],[0x2028,'LINE SEPARATOR'],[0x2029,'PARAGRAPH SEPARATOR'],[0x202F,'NARROW NO-BREAK SPACE'],[0x205F,'MEDIUM MATHEMATICAL SPACE'],[0x3000,'IDEOGRAPHIC SPACE']]);
const mediaPathExample={rows:'["Demo/Cafe\\u0301.strm","Demo/Caf\\u00e9.strm","Demo/Caf\\u00e9.strm"]',form:'NFC'};
const pathSample='Media/'+'界'.repeat(83)+'.strm\nMedia/'+'界'.repeat(86)+'/clip.strm\nMedia/Café.strm';
const pathControl='Media/'+'界'.repeat(81)+'.strm\nMedia/'+'界'.repeat(85)+'/clip.strm\nMedia/Café.strm';
const pathDefaults={paths:pathSample,limit:'255',suffix:'.part',normalize:'none'};
const pathBudgetControl={...pathDefaults,paths:pathControl};
const epubTitle='界'.repeat(84);
const epubPreview={paths:'界'.repeat(83)+'.epub\n'+epubTitle+'.epub',limit:'255',suffix:'',normalize:'none'};
const pathInput=s=>String(s??'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
function pathBudget({paths,limit,suffix,normalize}){
 const text=pathInput(paths),lines=text.split('\n'),cap=whole(limit,'Component limit');
 const tail=String(suffix??''),form=String(normalize??'').trim();
 if(!text||text.length>50000||lines.length>1000)throw Error('Use 1 to 1,000 lines and no more than 50,000 characters.');
 if(cap<1||cap>65535)throw Error('Use a component limit from 1 to 65,535 bytes.');
 if(!['none','NFC','NFD'].includes(form))throw Error('Choose none, NFC or NFD for a documented destination transformation.');
 const badChar=/[\\:\x00-\x1f\x7f-\x9f\u2028\u2029]/;
 if(tail.length>128||badChar.test(tail)||tail.includes('/')||isolated.test(tail))throw Error('Use a suffix of at most 128 units without separators or controls.');
 const encode=new TextEncoder(),bytes=name=>encode.encode(form==='none'?name:name.normalize(form)).length;
 const findings=[];
 let count=0,checked=0;
 for(const [i,path] of lines.entries()){
  if(!path)continue;
  count++;
  const parts=path.split('/');
  if(parts.length>100||parts.some(s=>!s||s==='.'||s==='..'||badChar.test(s)||isolated.test(s))){
   findings.push([i+1,0,0,'unsupported_relative_path']);continue;
  }
  checked+=parts.length;
  for(const [j,part] of parts.entries()){
   const n=bytes(part);
   if(n>cap)findings.push([i+1,j+1,n,'name_over_byte_limit']);
  }
  if(tail){
   const name=parts.at(-1),n=bytes(name+tail);
   if(n>cap)findings.push([i+1,parts.length,n,'temporary_name_over_byte_limit']);
  }
 }
 if(!count)throw Error('Supply at least one relative file path.');
 return {count,checked,findings,cap};
}
globalThis.KitPack=[
 {id:'utf8-txt-hidden-character-locator',title:'UTF-8 TXT hidden character locator',zh:'UTF-8 TXT 隐藏字符定位',
  desc:'Find selected hidden characters left in a final UTF-8 TXT after PDF extraction. Get exact line and Unicode code-point column, and export positions without sharing the text. No conversion or cleanup.',
  zhDesc:'定位 PDF 提取后最终 UTF-8 TXT 中指定的隐藏字符，报告行号和 Unicode 码位列号；可导出不含原文的位置表。不转换或清洗原文。',
  evidence:[utf8+'#section-6',bidi+'#Explicit_Directional_Isolates'],
  fields:[f('text','Final TXT or pasted text',txtDemo,'area')],preserveUtf8Bom:true,acceptPlainTextControls:true,discardPriorOnFile:true,holdFailedFileInputs:true,
  isFictionalRun({text}){return isTxtSample(text);},
  run(inputs){return this.runWithLocalPositions(inputs).text;},
  runWithLocalPositions({text}){
   const positions=[];
   // Match textarea offsets, which use UTF-16 and normalize line breaks to LF.
   const n=scanTxt(typeof text==='string'&&text.length<=160000?text.replace(/\r\n?/g,'\n'):text,(line,col,code,kind,from,to)=>{
    if(positions.length<40)positions.push(txtPosition(line,col,code,kind,from,to));
   });
   return {text:['Selected characters found: '+n+'.',...positions.map(p=>p.label),
    ...(n>positions.length?['Showing the first 40. Download the CSV for every position.']:[])].join('\n'),positions,summary:'',countOnly:false};
  },
  locateTextPosition({text},line,column){
   let found;
   scanTxt(text.replace(/\r\n?/g,'\n'),(l,c,code,kind,from,to)=>{
    if(l===line&&c===column)found=txtPosition(l,c,code,kind,from,to);
   });
   return found;
  },
  reviewCsv({text}){
   const rows=['line,code_point_column,code_point,category'];
   scanTxt(text,(line,col,code,kind)=>rows.push([line,col,code,kind].join(',')));
   return rows.join('\r\n')+'\r\n';
  },
  expected:'Selected characters found: 1.\nLine 3, column 18: U+200B (zero_width_space).'},
 {id:'unicode-normalized-key-collision-review',title:'Unicode normalized key collision review',zh:'Unicode 规范化键名冲突核对',
  desc:'Find distinct text keys that become identical under a chosen Unicode normalization form. Exact duplicate rows alone are not normalization collisions; comparison is case-sensitive.',zhDesc:'按所选 Unicode 规范化形式查找原文不同但规范化后相同的键名；仅有原样重复不算，区分大小写。',evidence:[norm],
  mediaPathExample,
  fields:[f('rows','Keys as a JSON string array','["Cafe\\u0301","Caf\\u00e9","Other"]','area'),f('form','Normalization form','NFC')],
  run({rows,form}){let a;try{a=JSON.parse(plain(rows,'key list'));}catch(_){throw Error('Use a JSON array of nonempty text keys.');}
   if(!Array.isArray(a)||!a.length||a.length>1000||!a.every(s=>typeof s==='string'&&s.length>0&&!isolated.test(s)))throw Error('Use a JSON array of 1 to 1,000 nonempty complete Unicode keys.');
   const n=mode(form),g=new Map();a.forEach((s,i)=>{const k=s.normalize(n);if(!g.has(k))g.set(k,{raw:new Set(),rows:[]});g.get(k).raw.add(s);g.get(k).rows.push(i+1);});
   const d=[...g].filter(([,v])=>v.raw.size>1);return n+' collision groups: '+d.length+'.'+d.map(([k,v])=>'\n'+preview(k)+' ('+v.raw.size+' distinct keys): rows '+v.rows.join(', ')+'.').join('');},
  expected:'NFC collision groups: 1.\n"Café" (2 distinct keys): rows 1, 2.'},
 {id:'utf8-filename-component-budget-review',title:'UTF-8 filename component and temporary suffix budget',zh:'UTF-8 文件名分段与临时后缀限额核对',
  desc:'Screen relative file paths against a supplied per-component UTF-8 byte limit. Count directories and final filenames separately, then check an optional suffix appended to each filename. No filesystem access or renaming.',
  zhDesc:'按指定的 UTF-8 单段字节上限核对相对文件路径，分别检查目录、文件名和附加临时后缀的文件名；不访问文件系统、不重命名。',
  evidence:[utf8+'#section-3','https://github.com/yt-dlp/yt-dlp/issues/12386','https://github.com/pkolaczk/fclones/issues/353'],
  fields:[f('paths','Relative file paths, one per line',pathDefaults.paths,'area'),f('limit','Destination maximum UTF-8 bytes per component',pathDefaults.limit),
    f('suffix','Literal suffix appended after the filename (optional)',pathDefaults.suffix),f('normalize','Destination normalization',pathDefaults.normalize)],
  pathBudgetControl,epubPreview,
  holdFailedFileInputs:true,discardPriorOnFile:true,failedFileLabels:{paths:'path list'},
  isFictionalRun({paths,limit,suffix,normalize}){
   return String(limit).trim()==='255'&&normalize==='none'&&
    ([pathSample,pathControl].includes(pathInput(paths))&&suffix==='.part'||pathInput(paths)===epubPreview.paths&&suffix==='');
  },
  run(input){
   const {count,checked,cap,findings}=pathBudget(input);
   return ['File paths: '+count+'; path components checked: '+checked+'; limit: '+cap+' bytes.',
    'Findings: '+findings.length+'.',
    ...findings.slice(0,80).map(([l,p,n,k])=>'Line '+l+(p?', component '+p+': '+n+' bytes '+(k==='temporary_name_over_byte_limit'?'with the appended suffix':'as supplied for the destination')+' exceeds limit.':': unsupported relative path; skipped.')),
    ...(findings.length>80?['First 80 shown. Download the CSV for all positions.']:[]),
    'Component sizes only; total path length, reserved names, collisions and storage behavior are not verified.'].join('\n');
  },
  reviewCsv(input){return ['line,component,utf8_bytes,issue_code',...pathBudget(input).findings.map(([l,p,n,k])=>[l,p||'',n||'',k].join(','))].join('\r\n')+'\r\n';},
  expected:'File paths: 3; path components checked: 7; limit: 255 bytes.\nFindings: 2.\nLine 1, component 2: 259 bytes with the appended suffix exceeds limit.\nLine 2, component 2: 258 bytes as supplied for the destination exceeds limit.\nComponent sizes only; total path length, reserved names, collisions and storage behavior are not verified.'},
 {id:'filename-title-fit-preserve-extension',title:'Fit a Unicode filename title without losing the extension',zh:'缩短 Unicode 文件名标题并保留扩展名',
  desc:'For a filename that exceeds a known UTF-8 byte cap, suggest the longest complete title prefix while keeping its extension and reserving room for a temporary suffix. No files are renamed.',
  zhDesc:'文件名超过已知 UTF-8 字节上限时，建议保留最长完整字素的标题前缀，保留扩展名，并可为临时后缀预留空间。不重命名文件。',
  evidence:[grapheme+'#Grapheme_Cluster_Boundaries',utf8+'#section-3','https://github.com/morfredus/ant-renamer-qt/discussions/64#discussioncomment-20170471'],
  fields:[f('title','Title stem only (without extension)',epubTitle),f('extension','Extension to keep (for example .epub or .tar.gz)','.epub'),
   f('temporary','Temporary suffix to reserve (optional, for example .part)',''),f('limit','Known UTF-8 limit for one filename','255'),
   f('counter','Duplicate suffix before the extension (optional, e.g. -1)','','text'),
   f('existing','Other names in the same folder (optional, one per line)','','area')],
  quickDemos:{
   transfer:{title:'A界B',extension:'.txt',temporary:'.part',limit:'12',existing:'',counter:''},
   direct:{title:'A界B',extension:'.txt',temporary:'',limit:'12',existing:'',counter:''},
   occupied:{title:epubTitle,extension:'.epub',temporary:'',limit:'255',existing:'界'.repeat(83)+'.epub',counter:''},
   ninth:{title:'abcdefghijk_'+'界'.repeat(80),extension:'.jpg',temporary:'',limit:'255',existing:'',counter:'-9'},
   tenth:{title:'abcdefghijk_'+'界'.repeat(80),extension:'.jpg',temporary:'',limit:'255',existing:'',counter:'-10'}
  },
  isFictionalRun({title,extension,temporary,limit,existing}){
   return title===epubTitle||title==='abcdefghijk_'+'界'.repeat(80)||title==='A界B'&&extension==='.txt'&&String(limit)==='12'&&(!temporary||temporary==='.part')&&!existing;
  },
  run({title,extension,temporary,limit,existing='',counter=''}){
   const stem=plain(title,'title'),cap=whole(limit,'Filename byte limit');
   if(!stem.trim()||/[\/\\:\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(stem))throw Error('Use a title stem without paths or control characters.');
   if(!/^(?:\.[A-Za-z0-9]+)+$/.test(extension)||extension.length>48)throw Error('Use a dot-led ASCII extension, such as .epub or .tar.gz (up to 48 characters).');
   if(temporary&&(!/^(?:\.[A-Za-z0-9_-]+)+$/.test(temporary)||temporary.length>48))throw Error('Leave the temporary suffix empty or supply a dot-led ASCII suffix of up to 48 characters.');
   if(cap<1||cap>65535)throw Error('Use a filename limit from 1 to 65,535 bytes.');
   if(counter&&!/^-[0-9]{1,12}$/.test(counter))throw Error('Use a hyphen and 1 to 12 digits for the duplicate suffix, or leave it empty.');
   const ending=counter+extension;
   const encoder=new TextEncoder(),reserve=ending.length+(temporary||'').length;
   const parts=segments(stem);let n=0,end=0,next=0;
   for(const {segment,index} of parts){
    const size=encoder.encode(segment).length;
    if(n+size+reserve>cap){next=size;break;}
    n+=size;end=index+segment.length;
   }
   const prefix=stem.slice(0,end);
   if(!prefix.trim())throw Error('No usable title prefix fits alongside the extension and reserved suffix.');
   const rows=plain(existing,'other names',true).split(/\r\n?|\n/);
   if(rows.length>1001||rows.length===1001&&rows[1000])throw Error('Use at most 1,000 lines of other filenames.');
   const names=rows.map((name,i)=>({name,line:i+1})).filter(r=>r.name!=='');
   if(names.some(({name})=>!name.trim()||/[\/\\\x00-\x1f\x7f-\x9f\u2028\u2029]/.test(name)))throw Error('Supply plain filenames only, without folders, blank spaces alone or control characters.');
   const original=encoder.encode(stem).length+reserve;
   const notes=[];
   if(counter||temporary)notes.push('Original with reserve: '+original+' bytes. Over limit by: '+Math.max(0,original-cap)+' bytes.');
   if(next)notes.push('Spare bytes: '+(cap-n-reserve)+'. Next complete grapheme needs '+next+' bytes. Minimum limit to include it: '+(n+reserve+next)+' bytes.');
   if(names.length){
    for(const [label,candidate] of [['Final',prefix+ending],...(temporary?[['Temporary',prefix+ending+temporary]]:[])]){
     const normalized=candidate.normalize('NFC'),exact=[],equivalent=[];
     for(const {name,line} of names){
      if(name===candidate)exact.push(line);
      else if(name.normalize('NFC')===normalized)equivalent.push(line);
     }
     for(const [kind,lines] of [['exact',exact],['NFC-only',equivalent]])if(lines.length)
      notes.push(label+' '+kind+' match on line(s): '+lines.slice(0,50).join(', ')+(lines.length>50?' (first 50 of '+lines.length+')':'')+'. Review before transfer.');
     if(!exact.length&&!equivalent.length)notes.push(label+': no exact or NFC match in the supplied list.');
    }
   }
   return ['Suggested filename (JSON string): '+jsonString(prefix+ending),
    'Original filename: '+(encoder.encode(stem).length+extension.length)+' bytes.',
    'Suggested filename: '+(n+ending.length)+' bytes. With reserve: '+(n+reserve)+' of '+cap+' bytes.',
    'Title shortened: '+(end===stem.length?'no':'yes')+'.',
    ...notes,
    names.length?'Case-sensitive comparisons only. No reserved-name or filesystem checks.':'No collision, reserved-name or filesystem checks.'].join('\n');
  },
  expected:'Suggested filename (JSON string): '+jsonString('界'.repeat(83)+'.epub')+'\nOriginal filename: 257 bytes.\nSuggested filename: 254 bytes. With reserve: 254 of 255 bytes.\nTitle shortened: yes.\nSpare bytes: 1. Next complete grapheme needs 3 bytes. Minimum limit to include it: 257 bytes.\nNo collision, reserved-name or filesystem checks.'},
 {id:'unicode-normalized-concatenation-seam',title:'Unicode normalization concatenation seam check',zh:'Unicode 规范化拼接接缝核对',
  desc:'Compare normalizing each fragment before joining with normalizing the complete joined text. Shows where normalization crosses the join boundary, without rewriting a file.',zhDesc:'比较逐段规范化后拼接与拼接后统一规范化，揭示跨边界合成或重新排序；不改写文件。',evidence:[norm+'#Concatenation'],
  fields:[f('left','Left text fragment','Cafe'),f('right','Right text fragment','\u0301 noir'),f('form','Normalization form','NFC')],
  quickDemos:{"reorder": {"left": "a\u0315", "right": "\u0300", "form": "NFD"}, "stable": {"left": "Caf\u00e9", "right": " noir", "form": "NFC"}},
  isFictionalRun(input){return Object.values(this.quickDemos).some(d=>Object.entries(d).every(([k,v])=>input[k]===v));},
  run({left,right,form}){const n=mode(form),a=plain(left,'left fragment'),b=plain(right,'right fragment',true),split=a.normalize(n)+b.normalize(n),joined=(a+b).normalize(n);
   let difference='';
   if(split!==joined){
    const x=Array.from(split),y=Array.from(joined);
    let i=0;while(x[i]===y[i])i++;
    const show=v=>v===undefined?'end':'U+'+v.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');
    difference='\nFirst difference at code point '+(i+1)+' (1-based): '+show(x[i])+' vs '+show(y[i])+'.';
   }
   return 'Separate-then-join equals join-then-normalize: '+(split===joined?'yes':'no')+'.\nSeparate: '+preview(split)+'\nTogether: '+preview(joined)+difference;},
  expected:'Separate-then-join equals join-then-normalize: no.\nSeparate: "Café noir"\nTogether: "Café noir"\nFirst difference at code point 4 (1-based): U+0065 vs U+00E9.'},
 {id:'unicode-grapheme-selection-boundary-review',title:'Grapheme-safe selection boundary review',zh:'字素簇选区端点核对',
  desc:'Check whether two browser UTF-16 selection offsets split grapheme clusters. Expand outward to full clusters and preview the resulting selection. Uses the browser’s Unicode segmentation.',zhDesc:'核对两个浏览器 UTF-16 选区端点是否拆开字素簇，向外对齐后展示选区。分段采用当前浏览器的 Unicode 版本。',evidence:[grapheme+'#Grapheme_Cluster_Boundaries'],
  fields:[f('data','Text to select within','A👍🏽B'),f('start','Start UTF-16 offset','2'),f('end','End UTF-16 offset','4')],
  run({data,start,end}){const s=plain(data,'text'),a=whole(start,'Start'),b=whole(end,'End');
   if(a>b||b>s.length)throw Error('Offsets must be ordered and within the supplied text.');
   const d=[...[...segments(s)].map(x=>x.index),s.length],lo=d.findLast(x=>x<=a),hi=d.find(x=>x>=b);
   return 'Requested: ['+a+', '+b+').\nBoth ends on a cluster boundary: '+(lo===a&&hi===b?'yes':'no')+'.\nOutward-aligned: ['+lo+', '+hi+').\nSelection: '+preview(s.slice(lo,hi));},
  expected:'Requested: [2, 4).\nBoth ends on a cluster boundary: no.\nOutward-aligned: [1, 5).\nSelection: "👍🏽"'},
 {id:'unicode-utf8-byte-budget-grapheme-prefix',title:'UTF-8 byte-budget grapheme-safe prefix',zh:'UTF-8 字节限额的完整字素截断',
  desc:'Fit the longest text prefix into a UTF-8 byte budget without cutting a grapheme cluster. Counts payload bytes without a BOM or ellipsis; does not skip over a cluster.',zhDesc:'以 UTF-8 字节限额保留最长完整字素前缀，不加 BOM 和省略号、不跳过超限字素。',evidence:[grapheme+'#Grapheme_Cluster_Boundaries',utf8+'#section-3'],
  fields:[f('data','Text to fit','Café 👍🏽!'),f('limit','UTF-8 byte limit','10')],
  run({data,limit}){const s=plain(data,'text'),cap=whole(limit,'Byte limit');let end=0,n=0;
   const encoder=new TextEncoder();for(const {segment,index} of segments(s)){const next=encoder.encode(segment).length;if(n+next>cap)break;n+=next;end=index+segment.length;}
   return 'Used bytes: '+n+' of '+cap+'. Original: '+encoder.encode(s).length+' bytes.\nTruncated: '+(end===s.length?'no':'yes')+'.\nPrefix (JSON string): '+jsonString(s.slice(0,end));},
  expected:'Used bytes: 6 of 10. Original: 15 bytes.\nTruncated: yes.\nPrefix (JSON string): "Café "'},
 {id:'unicode-utf16-utf8-offset-translate',title:'UTF-16 / UTF-8 offset translation',zh:'UTF-16 与 UTF-8 偏移互译',
  desc:'Translate a zero-based UTF-16 index or UTF-8 byte offset to the other unit at Unicode scalar boundaries. Reports neighboring boundaries for offsets inside a character. No byte-order mark is counted.',zhDesc:'在 Unicode 标量边界换算从零开始的 UTF-16 下标或 UTF-8 字节偏移；若落在字符内部，报告两侧边界。无 BOM。',evidence:[unicode,utf8+'#section-3'],
  fields:[f('data','Text used by both systems','aé😀z'),f('unit','Source offset unit: utf16 or utf8','utf8'),f('offset','Zero-based offset','4')],
  run({data,unit,offset}){const s=plain(data,'text'),n=whole(offset,'Offset');if(!['utf16','utf8'].includes(unit))throw Error('Select utf16 or utf8.');
   const k=unit==='utf16'?0:1;let a=[0,0],prev=a;
   for(const c of s){if(a[k]>=n)break;prev=a;const p=c.codePointAt(0);a=[a[0]+c.length,a[1]+utf8Width(p)];}
   const fmt=([x,y])=>'UTF-16 '+x+' ↔ UTF-8 '+y;
   if(a[k]<n)throw Error('Offset exceeds the text length in the source unit.');
   return a[k]===n?'Scalar boundary: '+fmt(a)+'.':'Offset splits a scalar.\nBefore: '+fmt(prev)+'.\nAfter: '+fmt(a)+'.';},
  expected:'Offset splits a scalar.\nBefore: UTF-16 2 ↔ UTF-8 3.\nAfter: UTF-16 4 ↔ UTF-8 7.'},
 {id:'unicode-utf8-invalid-byte-locator',title:'UTF-8 invalid byte locator',zh:'UTF-8 首个非法字节定位',
  desc:'Locate the first impossible byte (zero-based) or the end of a truncated RFC 3629 UTF-8 sequence. Detects overlong, surrogate and out-of-range sequences; works from pasted hex.',zhDesc:'按 RFC 3629 从粘贴的十六进制字节中定位首个非法字节（从零开始）或截断结尾，识别过长编码、代理码位和超范围序列。',evidence:[utf8+'#section-4'],
  fields:[f('data','Hex bytes separated by spaces','41 ED A0 80 42','area')],
  run({data}){const a=hex(data,2),bad=utf8issue(a);return bad?'First UTF-8 issue at byte '+bad[0]+': '+bad[1]+'.':'Valid UTF-8. Bytes checked: '+a.length+'.';},
  expected:'First UTF-8 issue at byte 2: byte A0 not permitted after lead ED at byte 1.'},
 {id:'unicode-utf16-unpaired-surrogate-review',title:'UTF-16 unpaired surrogate unit review',zh:'UTF-16 未配对代理单元核对',
  desc:'Inspect copied UTF-16 hexadecimal code units for unpaired high or low surrogates. Input is already in code-unit order, not raw bytes with an endianness.',zhDesc:'检查按顺序抄出的 UTF-16 十六进制单元，定位未配对的高低代理单元；不能直接输入带字节序的原始字节。',evidence:[unicode],
  fields:[f('units','Four-digit UTF-16 code units separated by spaces','0041 D83D DE00 D800 0062 DC00','area')],
  run({units}){const a=hex(units,4),bad=[];let pairs=0;
   for(let i=0;i<a.length;i++){const n=a[i],m=a[i+1];if(n>=0xD800&&n<=0xDBFF){if(m>=0xDC00&&m<=0xDFFF){pairs++;i++;}else bad.push('Unpaired high surrogate at '+i+': '+hx(n,4)+'.');}else if(n>=0xDC00&&n<=0xDFFF)bad.push('Unpaired low surrogate at '+i+': '+hx(n,4)+'.');}
   return 'Code units: '+a.length+'; pairs: '+pairs+'; unpaired: '+bad.length+'.'+(bad.length?'\n'+bad.join('\n'):'');},
  expected:'Code units: 6; pairs: 1; unpaired: 2.\nUnpaired high surrogate at 3: D800.\nUnpaired low surrogate at 5: DC00.'},
 {id:'unicode-utf8-signature-decoder-readback',title:'UTF-8 signature decoder readback',zh:'UTF-8 签名保留与剥离核对',
  desc:'Read valid UTF-8 hex with two WHATWG decoder BOM policies side by side. Only the first UTF-8 signature may disappear; later U+FEFF scalars are retained. Output is a code-point preview.',zhDesc:'将有效 UTF-8 十六进制样件按 WHATWG 两种 BOM 策略对照读取。只可能剥离开头签名，后续 U+FEFF 保留。输出码位预览。',evidence:[enc+'#interface-textdecoder',utf8+'#section-6'],
  fields:[f('data','UTF-8 hex bytes separated by spaces','EF BB BF 41 EF BB BF 42','area')],
  run({data}){const a=hex(data,2),bad=utf8issue(a);if(bad)throw Error('Invalid UTF-8 at byte '+bad[0]+'.');
   const u=Uint8Array.from(a),keep=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(u),strip=new TextDecoder('utf-8',{fatal:true}).decode(u);
   const clip=s=>{const p=[...s];return points(p.slice(0,1000).join(''))+(p.length>1000?' …':'');};
   return 'Leading signature: '+(keep.startsWith('\uFEFF')?'yes':'no')+'.\nDefault decoder: '+clip(strip)+'.\nPreserve-signature decoder: '+clip(keep)+'.';},
  expected:'Leading signature: yes.\nDefault decoder: U+0041 U+FEFF U+0042.\nPreserve-signature decoder: U+FEFF U+0041 U+FEFF U+0042.'},
 {id:'unicode-bidi-isolate-balance-review',title:'Bidi paragraph isolate balance review',zh:'双向文本段落隔离符配对核对',
  desc:'Audit one copied single-line paragraph for unmatched LRI, RLI, FSI and PDI controls. Reports escaped positions, does not render the controls or implement the full bidi algorithm.',zhDesc:'对复制的单行段落查找未配对的 LRI、RLI、FSI、PDI。以转义位置报告，不渲染控制符或执行完整双向算法。',evidence:[bidi+'#Explicit_Directional_Isolates',bidi+'#Terminating_Explicit_Directional_Isolates'],
  fields:[f('data','One paragraph encoded as a JSON string','"Order \\u2067ABC\\u2069 / \\u2069 item \\u2068end"','area')],
  run({data}){let s;try{s=JSON.parse(plain(data,'JSON text'));}catch(_){throw Error('Use a JSON string for one paragraph.');}
   if(typeof s!=='string'||/[\n\r\v\f\u001C-\u001E\u0085\u2028\u2029]/.test(s))throw Error('Use a JSON string for a single-line paragraph.');
   const a=plain(s,'paragraph'),stack=[],bad=[],names=['LRI','RLI','FSI','PDI'];
   let i=0,bytes=0,pairs=0;
   for(const c of a){
    const p=c.codePointAt(0);
    if(p>=0x2066&&p<=0x2068)stack.push([i,c,bytes]);
    else if(p===0x2069){
     if(stack.length){stack.pop();pairs++;}else bad.push([i,c,bytes]);
    }
    i+=c.length;bytes+=utf8Width(p);
   }
   bad.push(...stack);
   return 'Matched isolate pairs: '+pairs+'. Unmatched controls: '+bad.length+'.'+bad.map(([pos,c,offset])=>
    '\nUTF-16 offset '+pos+': '+cp(c)+'. '+names[c.codePointAt(0)-0x2066]+'; UTF-8 byte offset '+offset+'.').join('');},
  expected:'Matched isolate pairs: 1. Unmatched controls: 2.\nUTF-16 offset 14: U+2069. PDI; UTF-8 byte offset 18.\nUTF-16 offset 21: U+2068. FSI; UTF-8 byte offset 27.'},
 {id:'unicode-whitespace-inventory-review',title:'Unicode whitespace inventory review',zh:'Unicode 空白字符种类清点',
  desc:'Count Unicode White_Space characters by code point in a JSON string. Distinguishes spaces, no-break variants and line separators. Does not remove characters or count zero-width format controls as whitespace.',zhDesc:'按码位清点 JSON 字符串中的 Unicode White_Space，区分普通空格、禁止换行的空格和段落行隔符。不会删除字符，也不把零宽格式符当作空白。',evidence:[ucd],
  fields:[f('data','Input as a JSON string','"price 10\\u00a0USD\\trows\\nnext\\u202fitem"','area')],
  run({data}){let s;try{s=JSON.parse(plain(data,'JSON text'));}catch(_){throw Error('Use one JSON string.');}
   if(typeof s!=='string')throw Error('Use one JSON string.');const m=new Map();let n=0;
   for(const c of plain(s,'text',true)){const p=c.codePointAt(0);if(spaces.has(p)){m.set(p,(m.get(p)||0)+1);n++;}}
   return 'Whitespace scalars: '+n+'; distinct kinds: '+m.size+'.'+[...m].sort((a,b)=>a[0]-b[0]).map(([p,x])=>'\nU+'+hx(p,4)+' '+spaces.get(p)+': '+x+'.').join('');},
  expected:'Whitespace scalars: 5; distinct kinds: 5.\nU+0009 TAB: 1.\nU+000A LF: 1.\nU+0020 SPACE: 1.\nU+00A0 NO-BREAK SPACE: 1.\nU+202F NARROW NO-BREAK SPACE: 1.'}
];
})();
