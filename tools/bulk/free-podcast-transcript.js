(() => {
'use strict';
const header='podcast-transcript-inventory';
const demo=[{language:'en-US'},[['https://example.org/ep1.vtt','text/vtt',null,'captions'],['https://example.org/ep1.txt','text/plain','es',null]],[],[['https://example.org/ep3.json',null,'en',null]]];
const input=[header,...demo.map(row=>JSON.stringify(row))].join('\n');
const migrationPractice=[header,...[{language:'en'},[['https://example.org/b.vtt',null,null,null]],[],[],[['https://example.org/e.vtt','text/vtt',null,null]]].map(row=>JSON.stringify(row))].join('\n');
const normalize=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
const formatTrial=(url,type,language='en')=>({src:[header,'{"language":"en"}',JSON.stringify([
 ['https://example.invalid/episode.vtt','text/vtt',null,'captions'],[url,type,language,'captions']
])].join('\n')});
const formats={
 sharedAddress:formatTrial('https://example.invalid/episode.vtt','application/json'),
 separateFiles:formatTrial('https://example.invalid/episode.json','application/json'),
 repeatedTag:formatTrial('https://example.invalid/episode.vtt','text/vtt',null)
};
const messages={
 repeated_declaration:'identical transcript attributes already appear in this item; check for a repeated tag',
 conflicting_media_types:'same exact URL has different MIME types in this item; check the intended representations',
 no_declaration:'no direct Podcasting 2.0 transcript declaration; confirm whether one was promised',
 url_missing:'required URL is empty or absent',
 url_invalid:'use an absolute HTTP(S) URL without credentials or whitespace for this handoff',
 type_missing:'required MIME type is empty or absent',
 type_invalid:'MIME type does not have a type/subtype token',
 language_empty:'language is explicitly empty; correct it before treating this as an inherited language',
 language_unresolved:'language omitted and no single usable RSS channel language was found'
};
function review(value){
 const raw=String(value??'').replace(/^\uFEFF/,'').trimEnd();
 if(raw.length>500000)throw Error('Use an inventory up to 500,000 characters.');
 const lines=raw.split(/\r?\n/);
 if(lines.shift()!==header||lines.length<2||lines.length>1501)throw Error('Open an RSS file or use the sample inventory for 1–1,500 items.');
 const scope=JSON.parse(lines.shift());
 if(!scope||Array.isArray(scope)||typeof scope!=='object'||!(scope.language===null||typeof scope.language==='string'))throw Error('Expected a channel language string or null.');
 const findings=[];
 let declarations=0,inherited=0;
 for(const [i,line] of lines.entries()){
  const tags=JSON.parse(line);
  if(!Array.isArray(tags)||tags.length>40)throw Error('Item '+(i+1)+': expected at most 40 transcript declarations.');
  const add=(j,code)=>findings.push([i+1,j,code]);
  if(!tags.length)add('','no_declaration');
  const seen=new Set(),byUrl=new Map();
  for(const [j,tag] of tags.entries()){
   if(!Array.isArray(tag)||tag.length!==4||tag.some(v=>v!==null&&typeof v!=='string'))throw Error('Item '+(i+1)+': expected four transcript attributes.');
   declarations++;
   const [url,type,language]=tag,at=j+1,prior=findings.length;
   if(!url?.trim())add(at,'url_missing');
   else try{
    if(!/^https?:\/\//i.test(url)||/[\s\\]/.test(url))throw Error();
    const checked=new URL(url);
    if(!checked.hostname||checked.username||checked.password)throw Error();
   }catch{add(at,'url_invalid');}
   if(!type?.trim())add(at,'type_missing');
   else if(!/^[-\w!#$&^.+]+\/[-\w!#$&^.+]+(?:[ \t]*;[^\r\n]+)?$/.test(type.trim()))add(at,'type_invalid');
   if(prior===findings.length){
    const signature=JSON.stringify(tag);
    if(seen.has(signature))add(at,'repeated_declaration');
    seen.add(signature);
    if(!byUrl.has(url))byUrl.set(url,{types:new Set(),positions:[]});
    const group=byUrl.get(url);
    group.types.add(type.split(';',1)[0].trim().toLowerCase());
    group.positions.push(at);
   }
   if(language===null){if(scope.language?.trim())inherited++;else add(at,'language_unresolved');}
   else if(!language.trim())add(at,'language_empty');
  }
  for(const group of byUrl.values())if(group.types.size>1)
   for(const pos of group.positions)add(pos,'conflicting_media_types');
 }
 return {count:lines.length,declarations,inherited,findings};
}
globalThis.KitPack=[{
 id:'podcast-rss-transcript-declaration-review',
 title:'Podcast RSS transcript declaration check',zh:'播客 RSS 转写链接声明核对',
 desc:'Open a saved podcast RSS feed locally. Find missing or incomplete Podcasting 2.0 transcript declarations before a hosting handoff. Does not fetch or validate transcript files.',
 zhDesc:'本地打开播客 RSS，核对迁站后逐集转写声明是否缺失、URL 或 MIME 类型是否不完整。不会访问链接或验证转写文件。',
 evidence:['https://github.com/Podcastindex-org/podcast-namespace/blob/main/docs/tags/transcript.md','https://github.com/kescobo/audiommunity.org/issues/1'],
 fields:[['src','Transcript attribute inventory (loaded from RSS below)',input,'area']],
 normalizeExample:(_key,raw)=>normalize(raw),
 quickDemos:formats,
 isFictionalRun({src}){const v=normalize(src);return v===migrationPractice||Object.values(formats).some(x=>x.src===v);},
 run({src}){
  const r=review(src),lines=r.findings.slice(0,80).map(([i,j,code])=>'Item '+i+(j?' / transcript '+j:'')+': '+messages[code]+'.');
  return ['Items: '+r.count+' · Transcript declarations: '+r.declarations+' · Using channel language: '+r.inherited,'Findings: '+r.findings.length,...lines,
   ...(r.findings.length>80?['First 80 findings shown; download all positions and codes.']:[])].join('\n');
 },
 reviewCsv({src}){return ['item_position,transcript_position,issue',...review(src).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
 expected:'Items: 3 · Transcript declarations: 3 · Using channel language: 1\nFindings: 2\nItem 2: no direct Podcasting 2.0 transcript declaration; confirm whether one was promised.\nItem 3 / transcript 1: required MIME type is empty or absent.'
}];
const pairHeader='podcast-transcript-coverage-pairs';
const pairRows=rows=>[pairHeader,...rows.map(x=>JSON.stringify(x))].join('\n');
const before=pairRows([['demo:A',1],['demo:B',2],['demo:C',1],['demo:D',0]]);
const after=pairRows([['demo:B',1],['demo:A',0],['demo:D',0],['demo:E',1]]);
const firstPair=['demo:episode-a',1];
const pairExamples={
 duplicateGuid:{before:pairRows([firstPair,firstPair]),after:pairRows([['demo:episode-a',0]])},
 distinctGuid:{before:pairRows([firstPair,['demo:episode-b',1]]),after:pairRows([['demo:episode-a',0]])}
};
const trialField=(key,text)=>Object.values(pairExamples).some(pair=>pair[key]===text);
const pairMessages={
 before_unusable_guid:'old item GUID missing or ambiguous',
 after_unusable_guid:'new item GUID missing or ambiguous',
 before_duplicate_guid:'old GUID repeated; not matched',
 after_duplicate_guid:'new GUID repeated; not matched',
 not_in_after:'old GUID not present in supplied new snapshot; not a confirmed transcript loss',
 not_in_before:'new GUID not present in supplied old snapshot',
 declarations_missing:'all transcript declarations removed',
 declarations_reduced:'fewer transcript declarations; check whether a format was intentionally removed',
 declarations_added:'more transcript declarations'
};
function indexed(value,side){
 const raw=String(value??'').replace(/^\uFEFF/,'').trimEnd();
 if(raw.length>900000)throw Error(side+': use a smaller saved snapshot.');
 const lines=raw.split(/\r?\n/);
 if(lines.shift()!==pairHeader||!lines.length||lines.length>1500)throw Error(side+': open a saved RSS feed with 1–1,500 items.');
 const index=new Map(),missing=[];
 for(const [i,line] of lines.entries()){
  const row=JSON.parse(line);
  if(!Array.isArray(row)||row.length!==2||!(row[0]===null||typeof row[0]==='string')||!Number.isSafeInteger(row[1])||row[1]<0||row[1]>200)
   throw Error(side+' item '+(i+1)+': expected a GUID and a declaration count from 0 to 200.');
  const [guid,count]=row;
  if(!guid?.trim()){missing.push(i+1);continue;}
  if(!index.has(guid))index.set(guid,[]);
  index.get(guid).push({position:i+1,count});
 }
 return {index,missing,count:lines.length};
}
function compare(oldValue,newValue){
 const old=indexed(oldValue,'Before'),current=indexed(newValue,'After'),rows=[];
 let matches=0,losses=0;
 const add=(a,b,code,n='',m='')=>rows.push([a,b,code,n,m]);
 for(const a of old.missing)add(a,'','before_unusable_guid');
 for(const b of current.missing)add('',b,'after_unusable_guid');
 for(const entries of old.index.values())if(entries.length>1)for(const a of entries)add(a.position,'','before_duplicate_guid');
 for(const entries of current.index.values())if(entries.length>1)for(const b of entries)add('',b.position,'after_duplicate_guid');
 for(const [guid,entries] of old.index){
  const next=current.index.get(guid);
  if(entries.length!==1||next?.length>1)continue;
  const [a]=entries,b=next?.[0];
  if(!b){add(a.position,'','not_in_after',a.count);continue;}
  matches++;
  if(a.count===b.count)continue;
  if(a.count>0&&b.count===0){losses++;add(a.position,b.position,'declarations_missing',a.count,b.count);}
  else add(a.position,b.position,a.count>b.count?'declarations_reduced':'declarations_added',a.count,b.count);
 }
 for(const [guid,entries] of current.index)if(entries.length===1&&!old.index.has(guid))add('',entries[0].position,'not_in_before','',entries[0].count);
 return {matches,losses,rows,old:old.count,current:current.count};
}
globalThis.KitPack.push({
 id:'podcast-rss-transcript-migration-diff',
 title:'Podcast transcript coverage before and after a host move',zh:'播客迁站前后转写覆盖对照',
 desc:'Open old and new podcast RSS feeds locally and compare transcript declaration counts by exact episode GUID. Separate lost tags from episodes absent in the supplied export.',
 zhDesc:'在本地打开迁站前后 RSS，按完全相同且唯一的节目 GUID 对照转写声明数量，区分转写标签丢失和导出中缺节目。',
 evidence:['https://github.com/Podcastindex-org/podcast-namespace/blob/main/docs/tags/transcript.md','https://podcasters.apple.com/support/837-change-the-rss-feed-url','https://github.com/kescobo/audiommunity.org/issues/1'],
 fields:[['before','Old feed: GUID and transcript declaration counts',before,'area'],['after','New feed: GUID and transcript declaration counts',after,'area']],
 normalizeExample:(_key,raw)=>String(raw).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd(),
 clearExamplePeersWhen(key,raw){return this.normalizeExample(key,raw)!==(key==='before'?before:after);},
 examplePeerNotice:'The other fictional snapshot was cleared. Open the corresponding feed export before running the comparison.',
 quickDemos:pairExamples,
 isFictionalField(key,text){
  const raw=this.normalizeExample(key,text);
  return raw===(key==='before'?before:after)||trialField(key,raw);
 },
 isFictionalRun(input){
  return this.isFictionalField('before',input.before)||this.isFictionalField('after',input.after);
 },
 run({before,after}){
  const r=compare(before,after);
  return ['Unique GUID pairs: '+r.matches+' · Lost all declarations: '+r.losses+' · Findings: '+r.rows.length,
   'Items without a unique pair: before '+(r.old-r.matches)+' of '+r.old+', after '+(r.current-r.matches)+' of '+r.current+'.',
   ...(!r.matches?['No episodes could be compared. Zero confirmed losses does not mean transcripts survived.']:[]),
   ...r.rows.slice(0,80).map(([a,b,code,n,m])=>'Before '+(a||'—')+' / after '+(b||'—')+': '+pairMessages[code]+(n!==''&&m!==''?' ('+n+' → '+m+')':'')+'.'),
   ...(r.rows.length>80?['First 80 findings shown; download all positions, counts and codes.']:[])].join('\n');
 },
 reviewCsv({before,after}){return ['before_item,after_item,issue,before_count,after_count',...compare(before,after).rows.map(row=>row.join(','))].join('\r\n')+'\r\n';},
 expected:'Unique GUID pairs: 3 · Lost all declarations: 1 · Findings: 4\nItems without a unique pair: before 1 of 4, after 1 of 4.\nBefore 1 / after 2: all transcript declarations removed (1 → 0).\nBefore 2 / after 1: fewer transcript declarations; check whether a format was intentionally removed (2 → 1).\nBefore 3 / after —: old GUID not present in supplied new snapshot; not a confirmed transcript loss.\nBefore — / after 4: new GUID not present in supplied old snapshot.'
});
})();
