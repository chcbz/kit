(() => {
'use strict';
const ann='https://www.w3.org/TR/annotation-model/', mf='https://www.w3.org/TR/media-frags/', rfc='https://www.rfc-editor.org/rfc/rfc5147.html';
const f=(key,label,value,type='text')=>[key,label,value,type];
const q=JSON.stringify, obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function s(raw,label,cap=40000,empty=false){
 const x=String(raw??'');if((!empty&&!x.length)||x.length>cap||/[\uD800-\uDFFF]/u.test(x))throw Error('Enter '+label+' as complete Unicode text, up to '+cap+' UTF-16 units.');return x;
}
function js(raw,label,cap){try{return JSON.parse(s(raw,label,cap));}catch(_){throw Error('Use valid JSON for '+label+'.');}}
function literal(raw,label,cap){const x=js(raw,label,cap);if(typeof x!=='string')throw Error('Use a JSON string for '+label+'.');return s(x,label,cap,true);}
function nat(raw,label,max=Number.MAX_SAFE_INTEGER){
 const x=String(raw??'').trim(),n=Number(x);if(!/^\d+$/.test(x)||!Number.isSafeInteger(n)||n>max)throw Error(label+' must be a nonnegative integer up to '+max+'.');return n;
}
function interval(a,b,n){
 const x=nat(a,'Start'),y=nat(b,'End');if(x>y||y>n)throw Error('Use ordered offsets inside the supplied source.');return [x,y];
}
const readback=x=>q(x.length>1500?x.slice(0,1499).replace(/[\uD800-\uDBFF]$/,'')+'…':x);
const main=x=>x.startsWith('#')?x.slice(1):x;
const noBom=x=>x.replace(/^\uFEFF/,'');
function lengthCheck(marker,text){
 const m=/^length=(\d+)(?:,UTF-8)?$/i.exec(marker);
 if(!m)throw Error('Use one length=number with optional ,UTF-8.');
 const expected=nat(m[1],'Declared length'),n=[...text.replace(/\r\n/g,'\n')].length;
 return {matches:n===expected,report:'Declared length: '+expected+'. Calculated length: '+n+'.\nLength matches: '+(n===expected?'yes':'no')+'.'};
}
const scale=1000000000n;
function time(s){
 const m=/^(?:(\d{1,12}):)?([0-5]\d):([0-5]\d)(?:\.(\d{0,9}))?$/.exec(s);
 const bare=/^(\d{1,12})(?:\.(\d{0,9}))?$/.exec(s);
 if(!m&&!bare)throw Error('Use NPT seconds, mm:ss, or hh:mm:ss with up to 9 fractional digits.');
 const [whole,frac]=m?[BigInt(m[1]??'0')*3600n+BigInt(m[2])*60n+BigInt(m[3]),m[4]]:[BigInt(bare[1]),bare[2]];
 return whole*scale+BigInt((frac??'').padEnd(9,'0'));
}
function seconds(t){const f=(t%scale).toString().padStart(9,'0').replace(/0+$/,'');return (t/scale).toString()+(f?'.'+f:'');}
function utc(x){
 if(typeof x!=='string')throw Error('Use UTC timestamp strings.');
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/.exec(x);
 if(!m||m[1]==='0000'||+m[4]>23||+m[5]>59||+m[6]>59)throw Error('Use UTC timestamps YYYY-MM-DDTHH:mm:ss[.fraction]Z within years 0001–9999.');
 const base=x.slice(0,19),epoch=Date.parse(base+'Z');if(!Number.isFinite(epoch)||new Date(epoch).toISOString().slice(0,19)!==base)throw Error('Invalid UTC calendar date.');
 return BigInt(epoch)*1000000n+BigInt((m[7]??'').padEnd(9,'0'));
}
const citationDraft="{\"pandoc-api-version\":[1,23,1,2],\"meta\":{},\"blocks\":[{\"t\":\"Para\",\"c\":[{\"t\":\"Str\",\"c\":\"Check\"},{\"t\":\"Space\"},{\"t\":\"Cite\",\"c\":[[{\"citationId\":\"river2020\",\"citationPrefix\":[],\"citationSuffix\":[],\"citationMode\":{\"t\":\"NormalCitation\"},\"citationNoteNum\":1,\"citationHash\":0},{\"citationId\":\"Harbor2021\",\"citationPrefix\":[],\"citationSuffix\":[],\"citationMode\":{\"t\":\"NormalCitation\"},\"citationNoteNum\":1,\"citationHash\":0}],[{\"t\":\"Str\",\"c\":\"[@river2020;\"},{\"t\":\"Space\"},{\"t\":\"Str\",\"c\":\"@Harbor2021]\"}]]},{\"t\":\"Str\",\"c\":\".\"}]}]}";
const citationFixed="{\"pandoc-api-version\":[1,23,1,2],\"meta\":{},\"blocks\":[{\"t\":\"Para\",\"c\":[{\"t\":\"Str\",\"c\":\"Check\"},{\"t\":\"Space\"},{\"t\":\"Cite\",\"c\":[[{\"citationId\":\"river2020\",\"citationPrefix\":[],\"citationSuffix\":[],\"citationMode\":{\"t\":\"NormalCitation\"},\"citationNoteNum\":1,\"citationHash\":0},{\"citationId\":\"harbor2021\",\"citationPrefix\":[],\"citationSuffix\":[],\"citationMode\":{\"t\":\"NormalCitation\"},\"citationNoteNum\":1,\"citationHash\":0}],[{\"t\":\"Str\",\"c\":\"[@river2020;\"},{\"t\":\"Space\"},{\"t\":\"Str\",\"c\":\"@harbor2021]\"}]]},{\"t\":\"Str\",\"c\":\".\"}]}]}";
const citationLibrary="[{\"author\":[{\"family\":\"River\",\"given\":\"Ada\"}],\"id\":\"river2020\",\"issued\":{\"date-parts\":[[2020]]},\"title\":\"Fictional river notes\",\"type\":\"book\"},{\"author\":[{\"family\":\"Harbor\",\"given\":\"Ren\"}],\"id\":\"harbor2021\",\"issued\":{\"date-parts\":[[2021]]},\"title\":\"Fictional harbor notes\",\"type\":\"book\"}]";
const citationDuplicate=JSON.stringify([...JSON.parse(citationLibrary),
 {id:'river2020',type:'book',title:'Fictional river field guide'}]);
function citationJson(raw,label){
 const text=String(raw??'').replace(/^\uFEFF/,'');
 if(!text.length||text.length>140000)throw Error('Use nonempty '+label+' JSON (up to 140,000 characters).');
 try{return JSON.parse(text);}catch(_){throw Error('Use valid '+label+' JSON.');}
}
const isCitationKey=id=>typeof id==='string'&&id.length>0&&id.length<=512&&id.trim()===id&&!/[\x00-\x1f\x7f]/.test(id);
function citationAst(raw,paths){
 const doc=citationJson(raw,'Pandoc AST');
 if(!obj(doc)||!Array.isArray(doc['pandoc-api-version'])||!doc['pandoc-api-version'].length||
   !doc['pandoc-api-version'].every(n=>Number.isSafeInteger(n)&&n>=0)||!obj(doc.meta)||!Array.isArray(doc.blocks))
   throw Error('Use the original Pandoc JSON object with a version, meta and blocks.');
 if(Object.hasOwn(doc.meta,'references'))throw Error('Inline references in metadata are not supported; compare a separate bibliography only.');
 const ids=[], stack=[[doc.blocks,paths?['blocks',null]:null]];
 while(stack.length){
   const [n,path]=stack.pop();
   if(obj(n)&&n.t==='Cite'){
     if(!Array.isArray(n.c)||n.c.length!==2||!Array.isArray(n.c[0])||!n.c[0].length||!Array.isArray(n.c[1]))
       throw Error('Use original Pandoc Cite nodes with a citation list and fallback inlines.');
     for(const [i,c] of n.c[0].entries()){
       if(!obj(c)||!isCitationKey(c.citationId))throw Error('Each Pandoc citation needs a nonempty string citationId.');
       ids.push(c.citationId);
       if(paths)paths.push(['citationId',[i,[0,['c',path]]]]);
     }
   }else if(n&&typeof n==='object'){
     const keys=Object.keys(n);
     for(let i=keys.length-1;i>=0;i--)stack.push([n[keys[i]],paths?[keys[i],path]:null]);
   }
 }
 return ids;
}
function citationEntries(raw){
 const list=citationJson(raw,'CSL');
 if(!Array.isArray(list)||!list.every(row=>obj(row)&&isCitationKey(row.id)))throw Error('Use a CSL JSON array whose entries each have a nonempty string id.');
 return list.map(row=>row.id);
}
function citationReview({draft,library},paths){
 const ids=citationAst(draft,paths), refs=citationEntries(library), known=new Map(), hits=[];
 for(const [i,id] of refs.entries()){
   if(known.has(id))hits.push(['library',i+1,known.get(id),'duplicate_id']);
   else known.set(id,i+1);
 }
 const usage=new Map();
 for(const [i,id] of ids.entries()){
   if(!known.has(id)){hits.push(['citation',i+1,'','missing_id']);continue;}
   const first=known.get(id);
   if(!usage.has(first))usage.set(first,{position:i+1,count:0});
   usage.get(first).count++;
 }
 return {citations:ids.length,entries:refs.length,hits,usage};
}
// JSON has already been validated. Index tokens on demand, using textarea
// UTF-16 offsets and the same last-property-wins semantics as JSON.parse.
function citationToken(raw,path){
 const tokens=/"(?:[^"\\]|\\.)*"(\s*:)?|[{}\[\]]|true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
 let root;
 const stack=[];
 for(const match of raw.matchAll(tokens)){
   const top=stack.at(-1), c=match[0][0];
   if(match[1]){top.key=JSON.parse(match[0].slice(0,match[0].lastIndexOf(':')));continue;}
   if(c==='}'||c===']'){stack.pop();continue;}
   const node={from:match.index,to:match.index+match[0].length};
   if(!top)root=node;
   else top.children.set(String(top.array?top.index++:top.key),node);
   if(c==='{'||c==='['){
     node.children=new Map();node.array=c==='[';node.index=0;stack.push(node);
   }
 }
 for(let i=path.length-1;i>=0;i--)root=root?.children?.get(String(path[i]));
 return root&&{from:root.from,to:root.to};
}
const citationBoundary='Body Cite nodes and this separate library only. Metadata, nocite, formatting, rendering and filters are not checked.';
function sameCitationJson(x,y){try{return JSON.stringify(JSON.parse(String(x??'').replace(/^\uFEFF/,'')))===y;}catch(_){return false;}}
globalThis.KitPack=[
 {id:'pandoc-citation-id-library-review',title:'Pandoc citation keys vs CSL bibliography',zh:'Pandoc 引文键与 CSL 参考书目核对',
  desc:'Check body citation IDs from a Pandoc JSON AST against a separate CSL JSON bibliography. Report missing keys and repeated library IDs without copying either into the report.',
  zhDesc:'用 Pandoc JSON AST 的正文引文键核对一份独立 CSL JSON 书目，按位置报告缺失与重复，不在报告中复制键名。',
  evidence:['https://pandoc.org/MANUAL.html#citation-syntax','https://pandoc.org/MANUAL.html#creating-a-bibliography','https://github.com/quarto-dev/quarto-cli/issues/11931'],
  fields:[f('draft','Pandoc JSON AST before citeproc',citationDraft,'area'),f('library','Separate bibliography in CSL JSON',citationLibrary,'area')],
  holdFailedFileInputs:true,failedFileLabels:{draft:'Pandoc AST',library:'CSL bibliography'},
  validateTextFileForField(data,key){if(key==='draft')citationAst(data);else citationEntries(data);},
  citationFixtures:[citationDraft,citationFixed,citationLibrary,citationDuplicate],
  quickDemos:{citationDuplicate:{draft:citationFixed,library:citationDuplicate},citationDraft:{draft:citationDraft,library:citationLibrary},citationFixed:{draft:citationFixed,library:citationLibrary}},
  isFictionalRun({draft,library}){return [citationDraft,citationFixed].some(x=>sameCitationJson(draft,x))&&[citationLibrary,citationDuplicate].some(x=>sameCitationJson(library,x));},
  run(args){const {citations,entries,hits,usage}=citationReview(args);return [
    'Body citation occurrences: '+citations+'. Bibliography entries: '+entries+'. Findings: '+hits.length+'.',
    ...hits.slice(0,100).map(([side,pos,first])=>side==='citation'?'Citation '+pos+': missing exact ID in this library.':'Library entry '+pos+': duplicate ID (first at entry '+first+'). '+
      (usage.has(first)?'Body occurrences: '+usage.get(first).count+'; first at citation '+usage.get(first).position+'.':'No exact match in body citations.')),
    ...(hits.length>100?['First 100 findings displayed; the CSV includes all findings.']:[]),citationBoundary].join('\n');},
  reviewCsv(args){return 'side,position,first_library_position,issue\r\n'+citationReview(args).hits.map(r=>r.join(',')+'\r\n').join('');},
  citationLocations(args){
   const paths=[], {hits,usage}=citationReview(args,paths), locations=[], located=new Set();
   function selectCitation(pos,label){
     const path=[];for(let node=paths[pos-1];node;node=node[1])path.push(node[0]);
     locations.push({key:'draft',path,label:'Citation '+pos+' — '+label});
   }
   for(const [side,pos,first] of hits.slice(0,100)){
     if(side==='citation'){
       selectCitation(pos,'missing key');
     }else{
       locations.push({key:'library',path:['id',pos-1],label:'Library entry '+pos+' — repeated ID'});
       locations.push({key:'library',path:['id',first-1],label:'Library entry '+first+' — first ID for entry '+pos});
       if(usage.has(first)&&!located.has(first)){
         selectCitation(usage.get(first).position,'first body use of repeated ID at entry '+first);
         located.add(first);
       }
     }
   }
   return locations;
  },
  citationToken,
  expected:'Body citation occurrences: 2. Bibliography entries: 2. Findings: 1.\nCitation 2: missing exact ID in this library.\n'+citationBoundary},
 {id:'annotation-text-quote-context-locator',title:'Annotation text quote context locator',zh:'注释引文前后文定位',
  desc:'Find exact quote matches in prepared source text and filter them by optional immediate prefix and suffix. Reports code-point intervals and ambiguity; does not extract HTML or alter the text.',zhDesc:'在已处理的源文本中找完全相同的引文，按可选紧邻前缀和后缀筛选，报告码位区间及歧义。不提取 HTML 或改写原文。',evidence:[ann+'#text-quote-selector'],
  fields:[f('source','Prepared plain source text','A: start Café end. B: start Café done.','area'),f('exact','Exact quoted text','Café'),f('prefix','Immediate prefix (optional)','start '),f('suffix','Immediate suffix (optional)',' done')],
  run({source,exact,prefix,suffix}){
   const src=s(source,'source'),a=s(exact,'exact text',2000),pre=s(prefix,'prefix',2000,true),post=s(suffix,'suffix',2000,true);
   let count=0,n=0,shown=[],from=0,utf16=0,point=0;
   for(let i=src.indexOf(a,from);i!==-1;i=src.indexOf(a,from)){
    count++;from=i+1;
    if(src.endsWith(pre,i)&&src.startsWith(post,i+a.length)){
     n++;if(shown.length<25){point+=[...src.slice(utf16,i)].length;utf16=i;shown.push('['+point+', '+(point+[...a].length)+')');}
    }
   }
   return 'Exact occurrences: '+count+'. Context matches: '+n+'.\nResult: '+(n===0?'not found':n===1?'unique':'ambiguous')+'.'+(n?'\nCode-point ranges: '+shown.join(', ')+(n>shown.length?', …':'')+'.':'');
  },
  expected:'Exact occurrences: 2. Context matches: 1.\nResult: unique.\nCode-point ranges: [28, 32).'},
 {id:'annotation-text-position-selection-readback',title:'Annotation text position selection readback',zh:'文本注释码位区间回读',
  desc:'Read a TextPositionSelector’s inclusive start and exclusive end from already normalized text. Counts Unicode code points, not JavaScript code units, and flags endpoints inside grapheme clusters.',zhDesc:'从已规范化文本按 Unicode 码位读回 TextPositionSelector 的左闭右开区间，提示端点是否切进字素簇。',evidence:[ann+'#text-position-selector',ann+'#text-quote-selector'],
  fields:[f('source','Prepared plain source text','a😀éz','area'),f('start','Start code-point position','1'),f('end','Exclusive end code-point position','3'),f('quote','Expected quotation (optional)','','area')],
  quickDemos:{
   quillRange:{source:'A😀\nB👋🏽z\n',start:'1',end:'6',quote:'😀\nB👋🏽'},
   beforeEdit:{source:'ab cat',start:'3',end:'6',quote:'cat'},
   afterEdit:{source:'Xab cat',start:'3',end:'6',quote:'cat'},
   checkedEdit:{source:'Xab cat',start:'4',end:'7',quote:'cat'}
  },
  isFictionalRun(values){return Object.values(this.quickDemos).some(d=>Object.keys(d).every(k=>d[k]===values[k]));},
  compareQuote(source,from,to,quote){
   const exact=s(quote,'expected quotation',40000,true);
   if(!exact)return '';
   if(source.slice(from,to)===exact)return 'Expected quotation: exact match at the entered range.';
   const first=source.indexOf(exact);
   const status='Expected quotation: mismatch. ';
   if(first<0)return status+'No exact occurrence in the prepared source.';
   if(source.indexOf(exact,first+1)>=0)return status+'Multiple occurrences. Compare the surrounding text before changing the range.';
   const {start,end}=this.offsets(source,first,first+exact.length);
   return status+'One occurrence at code points ['+start+', '+end+'). Verify context before changing the range.';
  },
  offsets(source,from,to){
   const x=s(source,'source');
   if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>=to||to>x.length)throw Error('Select some source text first.');
   const prefix=s(x.slice(0,from),'prefix',40000,true),part=s(x.slice(from,to),'selection');
   const start=[...prefix].length;
   return {start,end:start+[...part].length};
  },
  selection({source,start,end}){
   const x=s(source,'source'),a=[...x],[i,j]=interval(start,end,a.length);
   const from=a.slice(0,i).join('').length,to=from+a.slice(i,j).join('').length;
   return {i,j,from,to};
  },
  run(input){
   const {i,j,from:pre,to:tail}=this.selection(input),x=String(input.source);
   const b=new Set([0,x.length]);for(const seg of new Intl.Segmenter('und',{granularity:'grapheme'}).segment(x))b.add(seg.index);
   const match=this.compareQuote(x,pre,tail,input.quote);
   return (match?match+'\n':'')+'Selected code points: '+(j-i)+'. UTF-16 range: ['+pre+', '+tail+').\nBoth endpoints on grapheme boundaries: '+(b.has(pre)&&b.has(tail)?'yes':'no')+'.\nText: '+readback(x.slice(pre,tail));},
  expected:'Selected code points: 2. UTF-16 range: [1, 4).\nBoth endpoints on grapheme boundaries: no.\nText: "😀e"'},
 {id:'annotation-data-position-byte-readback',title:'Annotation data position byte readback',zh:'二进制注释字节区间回读',
  desc:'Read a DataPositionSelector against copied hexadecimal bytes. Slices the byte stream without text decoding; limits the displayed preview to 256 bytes.',zhDesc:'用粘贴的十六进制字节核对 DataPositionSelector，截取字节而不解码文本，预览最多 256 字节。',evidence:[ann+'#data-position-selector'],
  fields:[f('bytes','Space-separated hex bytes','00 2F E9 41 FF','area'),f('start','Start byte offset','1'),f('end','Exclusive end byte offset','4')],
  run({bytes,start,end}){const a=s(bytes,'byte list').trim().split(/\s+/);
   if(!a.every(x=>/^[A-Fa-f0-9]{2}$/.test(x)))throw Error('Use two hex digits per byte.');
   const [i,j]=interval(start,end,a.length),out=a.slice(i,Math.min(i+256,j)).join(' ').toUpperCase();
   return 'Source bytes: '+a.length+'. Selection: ['+i+', '+j+'), '+(j-i)+' bytes.\nHex: '+(out||'(empty)')+(j-i>256?' …':'');},
  expected:'Source bytes: 5. Selection: [1, 4), 3 bytes.\nHex: 2F E9 41'},
 {id:'annotation-time-state-window-review',title:'Annotation TimeState date window review',zh:'注释 TimeState 来源版本日期核对',
  desc:'Review whether a TimeState uses UTC date alternatives or a complete UTC start/end pair, without mixing them. Checks ordinary four-digit Gregorian dates; never fetches historical snapshots.',zhDesc:'检查 TimeState 是使用一组 UTC 备选时间，还是成对 UTC 起止，不允许混用。处理常见四位年份日期，不抓取历史快照。',evidence:[ann+'#time-state'],
  fields:[f('state','TimeState fields as a JSON object','{"sourceDateStart":"2026-01-01T00:00:00Z","sourceDateEnd":"2026-02-01T00:00:00Z"}','area')],
  run({state}){const v=js(state,'TimeState',12000);if(!obj(v)||Object.keys(v).some(k=>!['type','sourceDate','sourceDateStart','sourceDateEnd'].includes(k))||Object.hasOwn(v,'type')&&v.type!=='TimeState')throw Error('Supply just TimeState date fields and optionally type TimeState.');
   const any=Object.hasOwn(v,'sourceDate'),st=Object.hasOwn(v,'sourceDateStart'),en=Object.hasOwn(v,'sourceDateEnd');
   if(any&&(st||en))return 'Finding: alternatives must not be mixed with start or end.';
   if(st!==en)return 'Finding: sourceDateStart and sourceDateEnd must be supplied together.';
   if(any){const a=Array.isArray(v.sourceDate)?v.sourceDate:[v.sourceDate];if(!a.length||a.length>200)throw Error('Supply 1 to 200 UTC alternative timestamps.');a.forEach(utc);return 'UTC alternative timestamps: '+a.length+'. No date interval.';}
   if(st){const a=utc(v.sourceDateStart),b=utc(v.sourceDateEnd);return a>b?'Finding: the UTC start comes after the end.':'UTC interval: '+v.sourceDateStart+' → '+v.sourceDateEnd+'.';}
   return 'No date constraint supplied; cache relationships are outside this check.';},
  expected:'UTC interval: 2026-01-01T00:00:00Z → 2026-02-01T00:00:00Z.'},
 {id:'text-plain-line-fragment-readback',title:'Plain-text line fragment readback',zh:'纯文本行片段选择回读',
  desc:'Preview an RFC 5147 line position or line range against a JSON string. Supports CRLF, LF and CR; keeps selected line endings and clips out-of-file positions. Optionally check one UTF-8 length marker locally.',zhDesc:'用 JSON 字符串回读 RFC 5147 行位置或行区间，支持 CRLF/LF/CR，保留所选行尾、把越界位置截至末尾。可选核对一个 UTF-8 长度标记，不发请求。',evidence:[rfc+'#section-2.2.4',rfc+'#section-4.2'],
  fields:[f('fragment','Line fragment, optionally with ;length= (e.g. #line=1,2)','#line=1,2'),f('source','Decoded text as a JSON string','"Intro\\r\\nQuoted line\\r\\nAfter"','area')],
  run({fragment,source}){const parts=main(s(fragment,'fragment',160).trim()).split(';');
   if(parts.length>2)throw Error('Only one optional length marker is supported.');
   const m=/^line=(\d*)(?:,(\d*))?$/.exec(parts[0]);
   if(!m||!m[1]&&!m[2])throw Error('Use line=number or line=start,end, with at least one bound.');
   const lo=m[1]?nat(m[1],'Start'):0,hi=m[2]?nat(m[2],'End'):null;
   if(hi!==null&&hi<lo)throw Error('Range end must not precede start.');
   const text=noBom(literal(source,'decoded source'));
   const check=parts.length===2?lengthCheck(parts[1],text):null;
   if(check&&!check.matches)return check.report+'\nSelection withheld. Check the source revision and decoding.';
   const a=text.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g)||[''],n=a.length,i=Math.min(n,lo);
   const header=(check?check.report+'\n':'')+'Source lines: '+n+'. ';
   if(m[2]===undefined)return header+'Cursor position: '+i+'. No text selected.';
   const j=Math.min(n,hi??n);
   return header+'Effective line range: ['+i+', '+j+').\nText with line endings: '+readback(a.slice(i,j).join(''));},
  expected:'Source lines: 3. Effective line range: [1, 2).\nText with line endings: "Quoted line\\r\\n"'},
 {id:'text-plain-fragment-length-integrity-review',title:'Plain-text fragment length integrity review',zh:'纯文本片段字符长度校验',
  desc:'Check one RFC 5147 length= marker against decoded UTF-8 text. Counts code points after ignoring one initial BOM and treating CRLF as one ending. A length match is not proof of identical content.',zhDesc:'用已解码 UTF-8 文本核对 RFC 5147 length=，忽略开头 BOM、按一码位计 CRLF。长度吻合不代表内容相同。',evidence:[rfc+'#section-3.1',rfc+'#section-4.1'],
  fields:[f('length','length= fragment attribute','length=5,UTF-8'),f('source','Decoded UTF-8 text as a JSON string','"A😀\\r\\nBC"','area')],
  run({length,source}){
   const decoded=literal(source,'decoded source'),text=noBom(decoded);
   return lengthCheck(s(length,'length field',100).trim(),text).report+
    '\nBefore line folding, excluding one initial BOM: '+new TextEncoder().encode(text).length+' UTF-8 bytes; '+text.length+' UTF-16 units.'+
    '\nCRLF pairs: '+(text.match(/\r\n/g)||[]).length+'. Initial BOM removed: '+(text===decoded?'no':'yes')+'.';},
  expected:'Declared length: 5. Calculated length: 5.\nLength matches: yes.\nBefore line folding, excluding one initial BOM: 9 UTF-8 bytes; 7 UTF-16 units.\nCRLF pairs: 1. Initial BOM removed: no.'},
 {id:'media-fragment-npt-window-readback',title:'Media fragment NPT time window readback',zh:'媒体片段 NPT 时间区间核对',
  desc:'Read one NPT t= selector against a known media duration. Supports seconds and clock notation, an omitted start or end, and a clipped last boundary. Does not request the media or claim frame precision.',zhDesc:'按已知时长核对单个 NPT t= 选择器，支持秒数和时分秒、缺省边界和末尾截短。不加载媒体、不宣称帧精度。',evidence:[mf+'#naming-time',mf+'#valid-uri-temporal'],
  fields:[f('fragment','One NPT t= selector','t=npt:0:02:00,121.5'),f('duration','Media duration (NPT)','121')],
  run({fragment,duration}){const u=main(s(fragment,'fragment',100).trim()),m=/^t=(?:npt:)?([^,]*)(?:,([^,]+))?$/.exec(u);
   if(!m||!m[1]&&!m[2])throw Error('Use one t= NPT selector, not a URL.');
   const d=time(s(duration,'duration',40).trim()),a=m[1]?time(m[1]):0n,b=m[2]?time(m[2]):null;
   if(d<=0n)throw Error('Duration must be positive.');
   if(b!==null&&b<=a)throw Error('An explicit end must follow the start.');
   if(a>=d)return 'Start '+seconds(a)+' s is not before media duration '+seconds(d)+' s; no playable interval.';
   const e=b!==null&&b<d?b:d;
   return 'Playable NPT: ['+seconds(a)+', '+seconds(e)+') seconds.\nDuration selected: '+seconds(e-a)+' s.'+(b!==null&&b>d?'\nEnd clipped to media duration.':'');},
  expected:'Playable NPT: [120, 121) seconds.\nDuration selected: 1 s.\nEnd clipped to media duration.'},
 {id:'media-fragment-pixel-spatial-bounds-review',title:'Media fragment pixel crop bounds review',zh:'媒体片段像素裁切边界核对',
  desc:'Review a pixel xywh selector against an already oriented, single-resolution display grid. Clips right and bottom overflow when the origin is inside. Does not process percent selectors or resize images.',zhDesc:'按已定方向的单分辨率显示网格核对像素 xywh，起点在图内时截去右侧、下侧越界。不处理百分比或更改图片。',evidence:[mf+'#naming-space',mf+'#valid-uri-spatial'],
  fields:[f('fragment','One pixel xywh selector','xywh=pixel:1800,1000,200,200'),f('width','Display width in pixels','1920'),f('height','Display height in pixels','1080')],
  run({fragment,width,height}){const m=/^xywh=(?:pixel:)?(\d+),(\d+),(\d+),(\d+)$/.exec(main(s(fragment,'fragment',100).trim()));
   if(!m)throw Error('Use pixel xywh=x,y,w,h; percentage and compound selectors are not supported here.');
   const [x,y,w,h]=m.slice(1).map(z=>nat(z,'Pixel value',1000000000)),W=nat(width,'Display width',1000000000),H=nat(height,'Display height',1000000000);
   if(!w||!h||!W||!H)throw Error('Both requested and source dimensions must be positive.');
   if(x>=W||y>=H)return 'Origin ('+x+', '+y+') is outside the '+W+' × '+H+' grid; no displayed crop.';
   const rw=Math.min(w,W-x),rh=Math.min(h,H-y);
   return 'Effective xywh: '+[x,y,rw,rh].join(',')+'.\nClipped from right: '+(w-rw)+' px; from bottom: '+(h-rh)+' px.';},
  expected:'Effective xywh: 1800,1000,120,80.\nClipped from right: 80 px; from bottom: 120 px.'},
 {id:'media-fragment-escaped-pair-readback',title:'Media fragment escaped parameter readback',zh:'媒体片段参数转义解析核对',
  desc:'Split fragment parameters on literal ampersands and first equals, then UTF-8 percent-decode each side. Reports rejected pairs and repeated names without evaluating dimension-specific syntax or fetching media.',zhDesc:'先按字面的 & 和首个等号拆分媒体片段参数，再进行 UTF-8 百分号解码。报告不可解码项和重名，不验证各维度参数或加载资源。',evidence:[mf+'#processing-name-value-components'],
  fields:[f('fragment','Fragment parameters only','#%74=10%2C20&x=one%26two%3Dthree&t=30')],
  run({fragment}){const raw=main(s(fragment,'fragment',10000).trim());
   if(!raw||raw.includes('#')||/^\w+:\/\//.test(raw))throw Error('Paste a nonempty fragment, not an entire URL.');
   const a=raw.split('&'),used=new Set(),out=[];if(a.length>500)throw Error('Use at most 500 pairs.');
   a.forEach((p,i)=>{const at=p.indexOf('='),lead='Pair '+(i+1)+': ';
    if(!p||at===0){out.push(lead+'empty parameter name.');return;}
    try{const k=decodeURIComponent(at<0?p:p.slice(0,at)),v=at<0?'':decodeURIComponent(p.slice(at+1));
     out.push(lead+q(k)+' = '+q(v)+(used.has(k)?' (repeated name)':'')+'.');used.add(k);
    }catch(_){out.push(lead+'invalid UTF-8 percent encoding.');}
   });return out.join('\n');},
  expected:'Pair 1: "t" = "10,20".\nPair 2: "x" = "one&two=three".\nPair 3: "t" = "30" (repeated name).'},
];
})();
