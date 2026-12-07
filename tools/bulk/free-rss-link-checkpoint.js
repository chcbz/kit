(() => {
'use strict';
const demo={
 checkpoint:'https://old.example/posts/release',
 previous:'https://old.example/posts/release\ttag:example,2026:release-42',
 next:'https://new.example/posts/release\ttag:example,2026:release-42',
};
const normalize=value=>String(value??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
function link(raw,label){
 if(raw.length>3000||!/^(https?):\/\/[^\s\\]+$/.test(raw)||/[\x00-\x1f\x7f]/.test(raw))
  throw Error(label+': use the exact saved HTTP(S) link, without surrounding whitespace.');
 let url;
 try{url=new URL(raw);}catch{throw Error(label+': invalid HTTP(S) link.');}
 if(!url.hostname||url.username||url.password)throw Error(label+': use a link without embedded credentials.');
 return raw;
}
function item(input,label){
 const cols=normalize(input).split('\t');
 if(cols.length!==2||!cols[1]||cols[1].length>3000||cols[1].trim()!==cols[1]||/[\x00-\x1f\x7f]/.test(cols[1]))
  throw Error(label+': use one line with an exact link, a tab, and a GUID (or explicit none).');
 return {url:link(cols[0],label),guid:cols[1]==='none'?null:cols[1]};
}
function run(input){
 const checkpoint=normalize(input.checkpoint);
 const after=item(input.next,'Selected item');
 const note='Exact strings only. Verify which item the job selects. No feed fetch, state change, or send.';
 if(checkpoint==='none'){
  if(normalize(input.previous)!=='none')throw Error('For a missing checkpoint, enter none in both the checkpoint and previous item fields.');
  return 'No checkpoint: a Paperboy-style first run seeds the selected link without sending.\n'+note;
 }
 const saved=link(checkpoint,'Saved checkpoint');
 const prev=item(input.previous,'Previously sent item');
 const exact=saved===after.url;
 const decision=exact?'Link equals checkpoint: a link-only job would skip.':'Link differs from checkpoint: a link-only job may queue another send.';
 let evidence;
 if(saved!==prev.url)evidence='The previous item link does not match the saved checkpoint. GUID evidence was not compared.';
 else if(!prev.guid||!after.guid)evidence='GUID unavailable on at least one side. Review the article identity independently.';
 else if(prev.guid===after.guid)evidence=exact?'The declared GUID is also unchanged.':'Same declared GUID despite the link change. Check for a duplicate notification before restarting.';
 else evidence=exact?'Declared GUID changed under the same link. Check for a missed notification.':'Both link and declared GUID changed. This does not distinguish a new article from a migrated one.';
 return [decision,evidence,note].join('\n');
}
const isFictionalField=(key,value)=>normalize(value)===demo[key];
const fictionalLinks=new Set([demo.checkpoint,demo.next.split('\t')[0]]);
globalThis.KitPack=[{
 id:'rss-link-checkpoint-migration-review',
 title:'RSS newsletter link checkpoint after a domain move',
 zh:'RSS 邮件订阅迁域后已发链接检查',
 desc:'Compare a saved last-sent link with the item your RSS newsletter job would select. Review changed links and GUIDs without touching feed state or sending mail.',
 zhDesc:'核对邮件订阅任务的已发链接和当前选中条目；分清链接和 GUID 是否变化，不改状态、不发邮件。',
 evidence:['https://github.com/ayonkhan/paperboy/blob/5eb39b9340d487d297b7070a0f51fd4cdc7fa8c3/src/index.js#L18-L29',
  'https://github.com/DanielBlei/rabbithole/pull/94','https://github.com/imMamdouhaboammar/Arabic-CMS/issues/76'],
 fields:[['checkpoint','Saved last-sent link, or none',demo.checkpoint,'text'],
  ['previous','Previously sent item: link, tab, GUID (or none if no checkpoint)',demo.previous,'area'],
  ['next','Selected item after the move: link, tab, GUID',demo.next,'area']],
 isFictionalField,
 isFictionalRun:input=>Object.keys(demo).some(key=>fictionalLinks.has(normalize(input[key]).split('\t')[0])),
 run,
 expected:'Link differs from checkpoint: a link-only job may queue another send.\nSame declared GUID despite the link change. Check for a duplicate notification before restarting.\nExact strings only. Verify which item the job selects. No feed fetch, state change, or send.',
}];
})();
