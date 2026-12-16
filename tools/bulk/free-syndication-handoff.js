(() => {
'use strict';
const atom='https://www.rfc-editor.org/rfc/rfc4287.html',archive='https://www.rfc-editor.org/rfc/rfc5005.html',rss='https://www.rssboard.org/rss-specification',jf='https://www.jsonfeed.org/version/1.1/';
const pack=[];globalThis.KitPack=pack;
function add(id,title,zh,desc,zhDesc,source,label,example,check,expected){
 pack.push({id,title,zh,desc,zhDesc,evidence:[source],fields:[['data',label,JSON.stringify(example,null,2),'area']],run({data}){if(!String(data).trim()||data.length>48000)throw Error('Paste JSON within 48,000 characters.');return check(JSON.parse(data));},expected});
}
function obj(x){if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Provide a JSON object.');return x;}
function arr(x){if(!Array.isArray(x)||x.length>500)throw Error('Provide a JSON array of at most 500 entries.');return x;}
function uint(x,max=500){if(!Number.isSafeInteger(x)||x<0||x>max)throw Error('Provide an integer from 0 through '+max+'.');return x;}
function str(x){if(typeof x!=='string')throw Error('Expected a JSON string.');return x;}
function url(x,base){const u=new URL(str(x),base);if(!/^https?:$/.test(u.protocol)||u.username||u.password)throw Error('Use HTTP(S) URLs without credentials.');u.hash='';return u.href;}
const findings=a=>a.length?'Findings: '+a.length+'.\n'+a.slice(0,60).join('\n')+(a.length>60?'\nOnly the first 60 findings are shown.':''):'No findings for this check.';
add('atom-entry-required-element-counts','Atom entry required element counts','Atom 条目必填元素计数','Review extracted direct-child counts for exactly one id, title and updated. Does not inspect element values or parse XML.','核对已提取的直接子元素 id、title、updated 是否各出现一次，不解析 XML 或校验值。',atom+'#section-4.1.2','Extracted id, title and updated element counts',{id:1,title:2,updated:0},x=>{obj(x);return findings(['id','title','updated'].flatMap(k=>uint(x[k])===1?[]:[k+': expected 1, found '+x[k]+'.']));},'Findings: 2.\ntitle: expected 1, found 2.\nupdated: expected 1, found 0.');
add('atom-entry-author-fallback','Atom entry author fallback review','Atom 条目作者回退核对','Locate the first available author scope: the entry, its source, or the containing feed. Uses counts, not XML.','根据计数查找条目、自带 source 或所在 feed 中最先可用的作者来源。',atom+'#section-4.1.2','Author element counts at entry, source and feed levels',{entry:0,source:1,feed:2},x=>{obj(x);const list=['entry','source','feed'].map(k=>[k,uint(x[k])]);const a=list.find(y=>y[1]);return a?'Effective author scope: '+a[0]+' ('+a[1]+').':'No author elements in entry, source or feed.';},'Effective author scope: source (1).');
add('atom-entry-alternate-link-fallback','Atom entry alternate link fallback','Atom 条目备用链接核对','Check whether an entry without content has an alternate link. Supply null for an omitted rel, which defaults to alternate.','条目无 content 时核对是否存在 alternate 链接；缺失的 rel 用 null 表示。',atom+'#section-4.1.2','Object with content element count and list of rel values (null when omitted)',{content:0,rels:['self',null]},x=>{obj(x);const c=uint(x.content),rels=arr(x.rels).map(r=>r===null?'alternate':str(r));return c>1?'More than one content element.':c===1?'Content is present; no alternate link required by this check.':rels.some(rel=>rel==='alternate'||rel==='http://www.iana.org/assignments/relation/alternate')?'Content omitted; alternate link found.':'Content omitted; at least one alternate link is required.';},'Content omitted; alternate link found.');
add('atom-entry-summary-trigger','Atom content summary requirement','Atom 内容摘要要求核对','Check whether a summary is required given a copied src flag and the selected inline representation. Does not infer media type or decode content.','根据 src 标记和已确认的内联表示方式检查是否需要摘要，不推断媒体类型或解码。',atom+'#section-4.1.2','Object with hasSrc, inlineBase64 booleans and summary element count',{hasSrc:true,inlineBase64:false,summary:0},x=>{obj(x);if(typeof x.hasSrc!=='boolean'||typeof x.inlineBase64!=='boolean')throw Error('Use Boolean flags.');const n=uint(x.summary);return n>1?'More than one summary element.':x.hasSrc||x.inlineBase64?(n?'Required summary is present.':'Summary required but absent.'):'No summary required by these content conditions.';},'Summary required but absent.');
add('atom-archive-previous-chain-review','Atom archive previous-link chain review','Atom 归档向前追溯链检查','Follow prev-archive links over a pasted inventory of exported pages; report loops and targets outside the inventory without fetching feeds.','仅在粘贴的页面清单中追踪 prev-archive，报告循环和清单外目标，不访问 Feed。',archive+'#section-4','Object with start URL and pages [{url,previous,base?}]. Use null at the end; base is the effective absolute XML link base, if different.',{start:'https://news.example/latest',pages:[{url:'https://news.example/latest',previous:'/old'},{url:'https://news.example/old',previous:null}]},x=>{obj(x);const map=new Map();for(const p of arr(x.pages)){obj(p);const u=url(p.url);if(map.has(u))throw Error('Duplicate page URL.');map.set(u,p.previous===null?null:url(p.previous,Object.hasOwn(p,'base')?url(p.base):u));}
 let at=url(x.start);const visited=new Set();while(at!==null){if(visited.has(at))return 'Archive loop after '+visited.size+' supplied page(s): '+at;if(!map.has(at))return 'URL not in inventory after '+visited.size+' supplied page(s): '+at;visited.add(at);at=map.get(at);}return 'Archive chain has '+visited.size+' supplied page(s) and stops at an omitted prev-archive link.';},'Archive chain has 2 supplied page(s) and stops at an omitted prev-archive link.');
add('rss-item-title-description-coverage','RSS item title and description coverage','RSS 条目标题或描述覆盖检查','Open RSS 2.0 XML locally to find items missing both title and description, or with only blank text. JSON presence flags also work.','找出同时缺少 title 和 description 元素的 RSS 条目；不要求同时具备，也不评价正文。',rss+'#hrelementsOfLtitemgt','Array of {title,description} element-present flags',[{title:true,description:false},{title:false,description:false}],x=>findings(arr(x).flatMap((v,i)=>{obj(v);if(typeof v.title!=='boolean'||typeof v.description!=='boolean')throw Error('Provide two Boolean flags per item.');return v.title||v.description?[]:['Item '+(i+1)+' has neither title nor description.'];})),'Findings: 1.\nItem 2 has neither title nor description.');
const presence=pack.at(-1),checkFlags=presence.run;
const presenceExample=`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Fictional weekly</title>
    <link>https://example.org/</link>
    <description>Four item checks</description>
    <item><title>Title alone</title></item>
    <item><description>Description alone</description></item>
    <item><guid isPermaLink="false">three</guid></item>
    <item><title/></item>
  </channel>
</rss>`;
function rssPresence(text){
 if(text.length>1000000)throw Error('Use at most 1,000,000 characters.');
 if(/<!DOCTYPE|<!ENTITY|\u0000/i.test(text))throw Error('Use RSS XML without DTDs or entity declarations.');
 const doc=new DOMParser().parseFromString(text,'application/xml'),root=doc.documentElement;
 const single=root.localName==='item'&&!root.namespaceURI;
 if(doc.querySelector('parsererror')||(!single&&(root.localName!=='rss'||root.namespaceURI||root.getAttribute('version')!=='2.0')))
  throw Error('Use well-formed RSS 2.0 XML or one unnamespaced item. Include xmlns declarations for any prefixes.');
 const children=(node,name)=>Array.from(node.children).filter(el=>!el.namespaceURI&&el.localName===name);
 let items=[root];
 if(!single){
  const channels=children(root,'channel');
  if(channels.length!==1)throw Error('Expected one direct RSS channel.');
  items=children(channels[0],'item');
 }
 if(!items.length||items.length>1000)throw Error('Use a feed with 1 to 1,000 direct channel items.');
 const missing=[],blank=[],extensions=[],summaryOnly=[];
 items.forEach((item,i)=>{
  const descriptions=children(item,'description'),fields=[...children(item,'title'),...descriptions];
  const direct=Array.from(item.children);
  const body=direct.filter(el=>el.namespaceURI==='http://purl.org/rss/1.0/modules/content/'&&el.localName==='encoded');
  const hasText=el=>el.textContent.trim().length>0;
  if(!descriptions.some(hasText)&&!body.some(hasText)&&direct.some(el=>
    el.namespaceURI==='http://www.itunes.com/dtds/podcast-1.0.dtd'&&el.localName==='summary'&&hasText(el)))
   summaryOnly.push(i+1);
  if(!fields.length){
   missing.push(i+1);
   if(body.length)
    extensions.push(i+1);
  }
  else if(fields.every(el=>!el.textContent.trim()))blank.push(i+1);
 });
 const list=a=>a.slice(0,60).join(', ')+(a.length>60?' (first 60 shown)':'');
 return ['RSS items checked: '+items.length+'.',
  'Missing both title and description: '+missing.length+'.'+(missing.length?' Item numbers: '+list(missing)+'.':''),
  'Present but only empty or whitespace text: '+blank.length+'.'+(blank.length?' Item numbers: '+list(blank)+'.':''),
  ...(extensions.length?['Items with content:encoded but no RSS title or description: '+list(extensions)+'. Add a title or description directly under each item.']:[]),
  ...(summaryOnly.length?['Compatibility note: itunes:summary has text but description and content:encoded have none. Item numbers: '+list(summaryOnly)+'. Readers that ignore the summary may show no episode notes.']:[]),
  'Item numbers start at 1. Text presence only; markup and feed validity are not checked.'].join('\n');
}
Object.assign(presence,{
 maxInputChars:1000000,discardPriorOnFile:true,
 quickDemos:{rssPresence:{data:presenceExample}},
 isFictionalRun:({data})=>String(data).trim().replace(/\r\n?/g,'\n')===presenceExample,
 validateTextFile:rssPresence,
 run({data}){
  const text=String(data??'');
  if(/^\s*</.test(text))return rssPresence(text);
  if(!/^\s*\[/.test(text))throw Error('Paste RSS 2.0 XML or an array of Boolean flags, not a URL.');
  return checkFlags({data:text});
 }
});
add('rss-skip-window-utc-readback','RSS skipDays and skipHours UTC readback','RSS 跳过日期与小时的 UTC 核对','Check RSS skipDays and skipHours together and find the first UTC time outside both hints. No feed fetch or promise of a poll.','核对 RSS 跳过日与小时，并计算首个不在两种跳过提示内的 UTC 时刻。不抓取订阅源，不预测实际轮询。',rss+'#optionalChannelElements','Object with ISO UTC instant, English days array and hours array',{instant:'2026-01-05T09:31:00Z',days:['Sunday'],hours:[9,10]},x=>{obj(x);
 const names=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],iso=str(x.instant);
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(iso))throw Error('Use YYYY-MM-DDThh:mm:ssZ.');
 const d=new Date(iso);
 if(!Number.isFinite(+d)||d.toISOString().replace('.000','')!==iso)throw Error('Invalid UTC instant.');
 const days=arr(x.days),hours=arr(x.hours).map(h=>uint(h,23));
 if(days.some(w=>!names.includes(w)))throw Error('Use full English day names.');
 const day=names[d.getUTCDay()],hour=d.getUTCHours();
 const summary=day+' '+String(hour).padStart(2,'0')+':00 UTC. Day hint: '+(days.includes(day)?'yes':'no')+'. Hour hint: '+(hours.includes(hour)?'yes':'no')+'.';
 const blocked=t=>days.includes(names[t.getUTCDay()])||hours.includes(t.getUTCHours());
 if(!blocked(d))return summary+'\nOutside both skip hints at the supplied instant.';
 // Both hints repeat on a seven-day UTC grid. Never add an hour to :31.
 const next=new Date(d);
 next.setUTCMinutes(0,0,0);
 for(let step=1;step<=168;step++){
  next.setUTCHours(next.getUTCHours()+1);
  if(!blocked(next))return summary+'\nFirst time outside both hints: '+next.toISOString().replace('.000Z','Z')+'.';
 }
 return summary+'\nAll 168 UTC hours in the repeating week are covered by skip hints.';
},'Monday 09:00 UTC. Day hint: no. Hour hint: yes.\nFirst time outside both hints: 2026-01-05T11:00:00Z.');
add('json-feed-item-body-coverage','JSON Feed item body coverage','JSON Feed 条目正文字段覆盖','Identify items with neither a string content_text nor a string content_html. Strings are not rendered.','找出没有字符串类型 content_text 或 content_html 的条目，不渲染内容。',jf,'JSON Feed document or excerpt with items array',{items:[{id:'a',content_text:'Hello'},{id:'b',summary:'Only a summary'}]},x=>findings(arr(obj(x).items).flatMap((v,i)=>{obj(v);const out=[];if(typeof v.content_html!=='string'&&typeof v.content_text!=='string')out.push('Item '+(i+1)+' needs content_html or content_text.');for(const k of ['content_html','content_text'])if(Object.hasOwn(v,k)&&typeof v[k]!=='string')out.push('Item '+(i+1)+' '+k+' must be a string.');return out;})),'Findings: 1.\nItem 2 needs content_html or content_text.');
function attachmentReview(x){
 const out=[];
 let count=0,empty=0;
 function inspect(list,item){
  if(!Array.isArray(list)){out.push(item+'attachments must be an array.');return;}
  if(!list.length)empty++;
  count+=list.length;
  if(count>500)throw Error('Provide at most 500 attachment entries in total.');
  list.forEach((v,i)=>{
   const prefix=item+'Attachment '+(i+1);
   if(!v||typeof v!=='object'||Array.isArray(v)){out.push(prefix+' must be an object.');return;}
   try{
    if(!/^https?:\/\/[^/\\?#]/i.test(str(v.url))||/[\s\\\u0000-\u001f\u007f]/.test(v.url))throw Error();
    url(v.url);
   }catch{out.push(prefix+' needs an absolute HTTP(S) URL without credentials, raw spaces or backslashes.');}
   if(typeof v.mime_type!=='string'||!/^[-\w!#$&^.+]+\/[-\w!#$&^.+]+(?:\s*;.*)?$/.test(v.mime_type))out.push(prefix+' needs a MIME type.');
   if(Object.hasOwn(v,'size_in_bytes')&&(!Number.isSafeInteger(v.size_in_bytes)||v.size_in_bytes<0))out.push(prefix+' byte size must be a nonnegative safe integer.');
   if(Object.hasOwn(v,'duration_in_seconds')&&(!Number.isFinite(v.duration_in_seconds)||v.duration_in_seconds<0))out.push(prefix+' duration must be a nonnegative number.');
  });
 }
 if(Array.isArray(x)){
  inspect(x,'');
  return count?findings(out):'Empty array: no attachments to check.';
 }
 obj(x);
 if(Object.hasOwn(x,'items')&&Object.hasOwn(x,'attachments'))throw Error('Paste the feed or a single item, not both items and attachments at the top level.');
 if(!Object.hasOwn(x,'items')&&!Object.hasOwn(x,'attachments'))throw Error('Paste a feed with items, a single item with attachments, or an attachment array.');
 const items=Object.hasOwn(x,'items')?arr(x.items):[x];
 items.forEach((item,i)=>{
  const label='Item '+(i+1)+': ';
  if(!item||typeof item!=='object'||Array.isArray(item)){out.push(label+'expected an item object.');return;}
  if(Object.hasOwn(item,'attachments'))inspect(item.attachments,label);
  else empty++;
 });
 return 'Items: '+items.length+'. Attachment entries: '+count+'. Items with no attachments (absent or empty): '+empty+'.\n'+
  (!count&&!out.length?'No attachments to check.':findings(out));
}
add('json-feed-attachment-metadata-review','JSON Feed attachment metadata review','JSON Feed 附件元数据核对','Check attachment URL, MIME type shape, and optional byte size and duration. Does not download attachments.','核对附件 URL、MIME 形式、可选的大小和时长，不下载文件。',jf,'Feed, item with attachments, or attachment array (48,000 characters max)',{"items":[{"id":"1","content_text":"News"},{"id":"2","summary":"Interview","attachments":[{"url":"https://a.example/2.mp3","mime_type":"audio/mpeg","duration_in_seconds":-1}]}]},attachmentReview,'Items: 2. Attachment entries: 1. Items with no attachments (absent or empty): 1.\nFindings: 1.\nItem 2: Attachment 1 duration must be a nonnegative number.');
add('json-feed-pagination-next-url-loop','JSON Feed next_url pagination loop','JSON Feed 分页 next_url 循环检查','Walk a copied inventory or paste a feed document next to each retrieval URL. Detect loops and distinguish an omitted next_url from an unavailable page.','可粘贴分页地址清单，或在每个请求地址旁直接粘贴 Feed 文档；检查循环并区分正常结束和目标未提供。',jf,'Object with start and pages: each entry is {url,next_url} or {url,feed:{…}}',{start:'https://news.example/feed',pages:[{url:'https://news.example/feed',feed:{next_url:'https://news.example/page2',items:[]}},{url:'https://news.example/page2',next_url:'https://news.example/feed'}]},x=>{obj(x);const map=new Map();for(const p of arr(x.pages)){obj(p);const u=url(p.url);if(map.has(u))throw Error('Duplicate page URL.');const inline=Object.hasOwn(p,'feed');if(inline&&Object.hasOwn(p,'next_url'))throw Error('Use either next_url or feed per page, not both.');const source=inline?obj(p.feed):p;map.set(u,Object.hasOwn(source,'next_url')?url(source.next_url):null);}
 let u=url(x.start);const seen=new Set();while(u!==null){if(seen.has(u))return 'Loop after '+seen.size+' supplied page(s): '+u;if(!map.has(u))return 'Missing supplied page: '+u;seen.add(u);u=map.get(u);}return 'Pagination stops after '+seen.size+' supplied page(s).';},'Loop after 2 supplied page(s): https://news.example/feed');
add('json-feed-author-migration-field-review','JSON Feed author field migration review','JSON Feed 作者字段迁移核对','Find scopes still using the deprecated author and cases where both forms disagree. The 1.1 array takes precedence at the same scope; this is a migration report, not a feed rewrite.','找出仍用旧 author 的层级及新旧同时存在但不一致的情况；同一层级优先 1.1 数组，只报告、不改写。',jf,'Feed JSON, or an excerpt with feed and item author fields',{author:{name:'Old Desk'},authors:[{name:'News Desk'}],items:[{id:'one',author:{name:'Sam'}},{id:'two'}]},x=>{
 const keys=['name','url','avatar'],tuple=y=>{obj(y);const vals=keys.map(k=>Object.hasOwn(y,k)?str(y[k]):null);if(vals.every(v=>!v?.trim()))throw Error('Each author needs a nonempty name, url or avatar.');return JSON.stringify(vals);};
 const out=[], scopes=[['Feed',x],...(Object.hasOwn(x,'items')?arr(x.items).map((v,i)=>['Item '+(i+1),obj(v)]):[])];
 for(const [label,v] of scopes){
  const legacy=Object.hasOwn(v,'author'),modern=Object.hasOwn(v,'authors');
  if(!legacy&&!modern)continue;
  const old=legacy?tuple(v.author):null,a=modern?arr(v.authors).map(tuple):[];
  if(!modern)out.push(label+': legacy author only; copy it into a one-element authors array.');
  else if(!a.length)out.push(label+': authors is present but empty; review before release.');
  else if(legacy&&!a.includes(old))out.push(label+': legacy author does not match any authors record.');
 }
 return findings(out);},'Findings: 2.\nFeed: legacy author does not match any authors record.\nItem 1: legacy author only; copy it into a one-element authors array.');
})();
