'use strict';
globalThis.KitPack=(()=>{
 const fixture='channel_block\tno\nitem_block\nyes\nabsent\ninvalid\nno';
 const states=['yes','no','absent','invalid'];
 function read(src){
  const s=String(src??'').trim();
  // 5,000 seven-letter states plus two header lines and line endings.
  if(s.length>45100)throw Error('Use up to 5,000 items.');
  const rows=s.split(/\r?\n/),header=rows.shift().split('\t');
  if(header.length!==2||header[0]!=='channel_block'||!states.includes(header[1])||
     rows.shift()!=='item_block'||rows.length<1||rows.length>5000||rows.some(x=>!states.includes(x)))
   throw Error('Use the sample format or choose a saved RSS 2.0 feed.');
  const channel=header[1],totals={signaled:0,review:0,no_yes_seen:0};
  const items=rows.map((state,i)=>{
   // A confirmed positive declaration remains visible even if the other scope is malformed.
   const signal=channel==='yes'||state==='yes'?'signaled':channel==='invalid'||state==='invalid'?'review':'no_yes_seen';
   totals[signal]++;
   return {position:i+1,state,signal};
  });
  return {channel,totals,items};
 }
 return [{
  id:'podcast-rss-itunes-block-readback',title:'Podcast RSS iTunes block tag readback',zh:'播客 RSS iTunes block 声明核对',
  desc:'Read a saved RSS feed locally. Separate show-level and episode-level block declarations and locate explicit Yes, No, missing and malformed values. Does not test visibility, access, or sharing behavior.',
  zhDesc:'本地读取已保存的 RSS，区分节目和单集的 block 声明，定位 Yes、No、缺失及不明确的标记。不验证目录可见性、访问或分享行为。',
  evidence:['https://github.com/Spoken-Margins/spoken-margins-native/issues/5340','https://github.com/PRX/publish.prx.org/issues/511'],
  fields:[['src','Extracted block declarations (no titles or URLs)',fixture,'area']],
  normalizeExample:(_key,v)=>String(v).trim().replace(/\r\n/g,'\n'),
  run({src}){
   const {channel,totals,items}=read(src);
   const invalid=items.filter(x=>x.state==='invalid');
   const selected=items.filter(x=>x.state!=='absent');
   return ['Channel block: '+channel+'.',
    'Items: '+items.length+'; a Yes in scope: '+totals.signaled+'; review before interpreting: '+totals.review+'; no Yes seen: '+totals.no_yes_seen+'.',
    'Invalid declarations (counted separately): channel '+(channel==='invalid'?'1':'0')+'; items '+invalid.length+'.'+
     (invalid.length?' First invalid item: '+invalid[0].position+'.':''),
    ...selected.slice(0,100).map(x=>'Item '+x.position+': '+x.state+'.'),
    ...(selected.length>100?['First 100 non-absent item tags shown. Download the CSV for all positions.']:[]),
    'No Yes seen is not evidence that a feed or episode is public.'].join('\n');
  },
  reviewCsv({src}){
   const {channel,items}=read(src);
   return ['item,channel_tag,item_tag,observed_signal',...items.map(x=>[x.position,channel,x.state,x.signal].join(','))].join('\r\n')+'\r\n';
  },
  expected:'Channel block: no.\nItems: 4; a Yes in scope: 1; review before interpreting: 1; no Yes seen: 2.\nInvalid declarations (counted separately): channel 0; items 1. First invalid item: 3.\nItem 1: yes.\nItem 3: invalid.\nItem 4: no.\nNo Yes seen is not evidence that a feed or episode is public.'
 }];
})();
