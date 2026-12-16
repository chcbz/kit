(() => {
'use strict';
const sample={
  captured:'post-1\thttps://example.com/a\npost-1\thttps://example.com/b\npost-2\thttps://example.com/b\npost-2\thttps://example.com/d',
  approved:'https://example.com/a\nhttps://example.com/b\nhttps://example.com/c\nhttps://example.com/d',
};
const note='Matches exact URL text after trimming. Only supplied rows are checked. No network requests or indexing checks.';
const maxChars=524288, ns='http://www.sitemaps.org/schemas/sitemap/0.9';
function lines(value,label){
 const text=String(value??'').replace(/^\uFEFF/,'');
 if(text.length>maxChars)throw Error(`${label}: use at most 512 Ki characters.`);
 return text.split(/\r\n|\r|\n/).map((line,i)=>[line.trim(),i+1]).filter(([line])=>line);
}
async function readSitemapBatch(files,stale=()=>false){
 if(!files.length||files.length>20||files.some(file=>!file.size)||files.reduce((n,f)=>n+f.size,0)>4194304)
  throw Error('Choose up to 20 nonempty UTF-8 child XML files totaling at most 4 MiB.');
 const rows=[];
 let chars=0,remaining=4194304;
 for(const [i,file] of files.entries()){
  const label='Child '+(i+1);
  const magic=new Uint8Array(await file.slice(0,2).arrayBuffer());
  if(stale())return '';
  let stream=file.stream();
  if(magic[0]===31&&magic[1]===139){
   if(!globalThis.DecompressionStream)throw Error('Decompress gzip locally before opening these files.');
   stream=stream.pipeThrough(new DecompressionStream('gzip'));
  }
  const reader=stream.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let xml='';
  try{
   for(;;){
    const {done,value}=await reader.read();
    if(stale())return '';
    if(done)break;
    remaining-=value.byteLength;
    if(remaining<0)throw Error();
    xml+=decoder.decode(value,{stream:true});
   }
   xml+=decoder.decode();
  }catch{
   throw Error(remaining<0?'Combined XML exceeds 4 MiB after decompression.':label+': check UTF-8 encoding and gzip integrity.');
  }finally{void reader.cancel().catch(()=>{});}
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error(`${label}: do not include a document type or custom entities.`);
  const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
  if(doc.getElementsByTagNameNS('*','parsererror').length||root.localName!=='urlset'||root.namespaceURI!==ns)throw Error(`${label}: choose a well-formed sitemap urlset, not a sitemap index.`);
  for(const entry of root.children){
   if(entry.namespaceURI!==ns)continue;
   const locs=[...entry.children].filter(node=>node.namespaceURI===ns&&node.localName==='loc');
   if(entry.localName!=='url'||locs.length!==1||locs[0].childElementCount)throw Error(`${label}: each URL must have exactly one text-only loc.`);
   const url=location(locs[0].textContent.trim(),`${label}, captured line ${rows.length+1}`);
   const row=`child-${i+1}\t${url}`;
   chars+=row.length+1;
   if(rows.length>=5000||chars>maxChars)throw Error('The extracted URLs exceed the input limit. Choose fewer child files.');
   rows.push(row);
  }
 }
 if(!rows.length)throw Error('The supplied files contain no page URLs.');
 return rows.join('\n');
}
function location(value,at){
 let u;
 try{u=new URL(value);}catch{}
 if(!u||!/^https?:\/\/[^/\\?#]+/i.test(value)||/[\s\\#\u0000-\u001f\u007f]/u.test(value)||u.username||u.password||/^https?:\/\/[^/]*@/i.test(value.split(/[?#]/,1)[0])||value.length>2048)
  throw Error(`${at}: enter an absolute HTTP(S) URL without credentials or fragment (up to 2,048 characters).`);
 return value;
}
function review({captured,approved},csv=false){
 const rows=lines(captured,'Captured locs'),expected=lines(approved,'Approved list');
 if(!rows.length||rows.length>5000||expected.length>5000)throw Error('Supply 1–5,000 captured rows and up to 5,000 approved URLs.');
 const candidates=new Map(), seen=new Map(),cross=[],within=[],outside=[],missing=[];
 for(const [value,i] of expected){
  const url=location(value,`Approved line ${i}`);
  if(candidates.has(url))throw Error(`Approved line ${i}: duplicate of approved line ${candidates.get(url)}.`);
  candidates.set(url,i);
 }
 for(const [line,i] of rows){
  const parts=line.split('\t');
  if(parts.length!==2||!/^[-A-Za-z0-9_.]{1,80}$/.test(parts[0]))throw Error(`Captured line ${i}: use a short child label, a tab, then the URL.`);
  const [child,raw]=parts,url=location(raw.trim(),`Captured line ${i}`);
  if(!seen.has(url)){
   seen.set(url,{first:i,children:new Map([[child,i]])});
   if(candidates.size&&!candidates.has(url))outside.push(csv?'not_approved,'+i+',,':`Captured line ${i}: not on the approved list (first occurrence).`);
   continue;
  }
  const {first,children}=seen.get(url);
  if(children.has(child))within.push(csv?'same_child,'+i+','+children.get(child)+',':`Captured lines ${children.get(child)} and ${i}: repeat in the same child.`);
  else{children.set(child,i);cross.push(csv?'cross_child,'+i+','+first+',':`Captured lines ${first} and ${i}: same URL in different children.`);}
 }
 for(const [url,i] of candidates)if(!seen.has(url))missing.push(csv?'missing,,,'+i:`Approved line ${i}: absent from the supplied capture.`);
 const findings=[...cross,...within,...missing,...outside];
 if(csv)return ['issue,captured_line,first_captured_line,approved_line',...findings,''].join('\r\n');
 return [`Captured rows: ${rows.length}; distinct URLs: ${seen.size}.`,
  `Additional child occurrences: ${cross.length}; repeats in the same child: ${within.length}.`,
  candidates.size?`Approved URLs absent: ${missing.length}; distinct captured URLs not approved: ${outside.length}.`:'No approved list: missing and unapproved URLs not checked.',
  ...findings.slice(0,200),...(findings.length>200?[`Showing 200 of ${findings.length} findings; download the CSV for all positions.`]:[]),note].join('\n');
}
globalThis.KitPack=[{
 id:'sitemap-child-url-coverage-review',title:'Sitemap Child URL Coverage Checker',zh:'子站点地图 URL 重复与缺失核对',
 desc:'Open saved child sitemap XML files or paste labeled URLs. Separate repeats between children from missing URLs on an optional approved list. No crawl, upload, or account.',
 zhDesc:'打开本地子站点地图 XML 或粘贴带标签的 URL，区分子文件之间重复与批准清单缺失。无需爬取、上传或登录。',
 evidence:['https://github.com/rankmath/seo-by-rank-math/issues/365','https://github.com/ArtisanPack-UI/seo/issues/116','https://www.sitemaps.org/protocol.html'],
 fields:[['captured','Captured locs: child label, tab, page URL (no header)',sample.captured,'area'],['approved','Optional: approved page URLs (one per line)',sample.approved,'area']],
 readSitemapBatch,maxInputChars:maxChars,discardPriorOnFile:true,holdFailedFileInputs:true,
 normalizeExample:(_key,val)=>String(val).trimEnd().replace(/\r\n?/g,'\n'),
 clearExamplePeersWhen(key,value){return key==='captured'&&this.normalizeExample(key,value)!==sample.captured;},
 preserveEditedExamplePeers:true,
 examplePeerNotice:'The untouched fictional approval list was cleared. Add your own list to check for missing pages.',
 quickDemos:{mixed:sample,fixed:{...sample,captured:sample.captured.replace('post-2\thttps://example.com/b','post-2\thttps://example.com/c')}},
 isFictionalRun({captured}){
  const urls=lines(captured,'Captured locs').map(([row])=>row.split('\t')[1]?.trim()).join('\n');
  const demo=sample.captured.split('\n').map(row=>row.split('\t')[1]).join('\n');
  return urls===demo||urls===sample.approved;
 },
 run:values=>review(values),reviewCsv:values=>review(values,true),
 expected:'Captured rows: 4; distinct URLs: 3.\nAdditional child occurrences: 1; repeats in the same child: 0.\nApproved URLs absent: 1; distinct captured URLs not approved: 0.\nCaptured lines 2 and 3: same URL in different children.\nApproved line 3: absent from the supplied capture.\n'+note,
}];
})();
