'use strict';
globalThis.KitPack=(()=>{
 const header='item_type\tseason\tepisode';
 const fixture='show_type\tserial\n'+header+'\nfull\t1\t1\nfull\t1\t01\nfull\t1\t\nfull\t2\t1\ntrailer\t1\t1\nfull\t\t1\nfull\t1\t!';
 const selectType=/^(full|trailer|bonus)$/;
 const positive=value=>/^\d{1,12}$/.test(value)&&Number(value)>0?String(Number(value)):null;
 function review(src){
  const value=String(src??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
  const lines=value.split('\n'),[label,mode,...extra]=lines.shift().split('\t');
  if(value.length>100000||label!=='show_type'||extra.length||!['serial','episodic','unspecified'].includes(mode)||lines.shift()!==header||!lines.length||lines.length>1500)
   throw Error('Use the sample TSV format with 1–1,500 item rows and show_type serial, episodic or unspecified.');
  const findings=[],groups=new Map();
  let fullCount=0,excluded=0;
  for(const [index,row] of lines.entries()){
   const item=index+1,cells=row.split('\t');
   if(cells.length!==3)throw Error('Item '+item+': use exactly three tab-separated cells.');
   const [type,season,episode]=cells;
   const add=issue=>findings.push({item,issue});
   if(type&&!selectType.test(type)){add('invalid_item_type');continue;}
   if(type==='bonus'||type==='trailer'){excluded++;continue;}
   fullCount++;
   const seasonKey=positive(season),episodeKey=positive(episode);
   if(season&&!seasonKey)add('invalid_season_number');
   if(!episode){if(mode==='serial')add('missing_serial_episode_number');}
   else if(!episodeKey)add('invalid_episode_number');
   if(episodeKey&&(!season||seasonKey)){
    const key=(seasonKey||'-')+':'+episodeKey,seen=groups.get(key);
    if(seen)seen.push(item);else groups.set(key,[item]);
   }
  }
  for(const [key,items] of groups)if(items.length>1)for(const item of items)
   findings.push({item,issue:key.startsWith('-')?'repeated_episode_without_season':'repeated_episode_in_season',first:items[0]});
  findings.sort((a,b)=>a.item-b.item);
  return {count:lines.length,fullCount,excluded,findings};
 }
 const message={
  invalid_item_type:'could not read one full, bonus or trailer type.',
  invalid_season_number:'season is not one positive whole number.',
  invalid_episode_number:'episode is not one positive whole number.',
  missing_serial_episode_number:'serial full item is missing its episode number.',
  repeated_episode_without_season:'repeats an episode number with no explicit season; first item ',
  repeated_episode_in_season:'repeats the same season and episode number; first item '
 };
 return [{
  id:'podcast-rss-serial-episode-number-review',title:'Podcast RSS season and episode number check',zh:'播客 RSS 季号与集号复核',
  desc:'Open a saved RSS feed to find missing or fractional serial episode numbers and repeated full episode numbers within the same season. No feed upload or player-order prediction.',
  zhDesc:'在本地打开播客 RSS，找出连载正片缺集号、集号不是整数或同季重号；不上传、不猜播放器顺序。',
  evidence:['https://podcasters.apple.com/support/825-how-to-create-an-episode','https://podcasters.apple.com/support/832-podcast-metadata','https://github.com/AntennaPod/AntennaPod/issues/7267'],
  fields:[['src','Podcast numbering rows (TSV)',fixture,'area']],
  normalizeExample:(_key,input)=>String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,''),
  run({src}){
   const {count,fullCount,excluded,findings}=review(src);
   return ['RSS items: '+count+'; full episodes: '+fullCount+'; bonus/trailer skipped: '+excluded+'; findings: '+findings.length+'.',
    ...findings.slice(0,100).map(({item,issue,first})=>'Item '+item+': '+message[issue]+(first?first+'.':'')),
    ...(findings.length>100?['First 100 findings shown; download the CSV for all findings.']:[])].join('\n');
  },
  reviewCsv({src}){return ['item,finding,first_item',...review(src).findings.map(x=>[x.item,x.issue,x.first??''].join(','))].join('\r\n')+'\r\n';},
  expected:'RSS items: 7; full episodes: 6; bonus/trailer skipped: 1; findings: 4.\nItem 1: repeats the same season and episode number; first item 1.\nItem 2: repeats the same season and episode number; first item 1.\nItem 3: serial full item is missing its episode number.\nItem 7: episode is not one positive whole number.'
 }];
})();
