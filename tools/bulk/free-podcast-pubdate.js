'use strict';
globalThis.KitPack=(()=>{
 const header='pubDate',sample=header+'\nSat, 07 Sep 2024 12:00:00 +0000\nSat, 07 Sep 2024 09:00:00 -0400\nFri, 06 Sep 2024 00:00 GMT\n-\n!\nSun, 07 Sep 2024 10:00 GMT\n31 Feb 2024 00:00 GMT';
 const tieSample=header+'\nSat, 07 Sep 2024 12:00 +0000\nSat, 07 Sep 2024 08:00 -0400\nSat, 07 Sep 2024 11:59 GMT';
 const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
 const weekdays='sun mon tue wed thu fri sat'.split(' ');
 const named={ut:0,gmt:0,est:-300,edt:-240,cst:-360,cdt:-300,mst:-420,mdt:-360,pst:-480,pdt:-420};
 const meanings={missing:'no pubDate',ambiguous:'multiple, empty or nested pubDate values',
  unsupported:'date syntax outside this check',invalid:'impossible calendar date, time or numeric offset',
  weekday:'weekday does not match the local date',newer:'newer than the previous comparable item'};
 function parse(s){
  const match=/^(?:(Sun|Mon|Tue|Wed|Thu|Fri|Sat),\s+)?(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})\s+(\d\d):(\d\d)(?::(\d\d))?\s+([+-]\d{4}|UT|GMT|[ECMP][SD]T)$/i.exec(s);
  if(!match)return {code:'unsupported'};
  const [,weekday,d,m,y,hh,mm,ss='00',zone]=match,month=months.indexOf(m.toLowerCase()),year=+y,day=+d;
  const offsetHour=+zone.slice(1,3),offsetMinute=+zone.slice(3),numeric=/^[+-]/.test(zone);
  if(year<1900||+hh>23||+mm>59||+ss>59||(numeric&&(offsetHour>23||offsetMinute>59)))
   return {code:'invalid'};
  const local=new Date(Date.UTC(year,month,day,+hh,+mm,+ss));
  if(local.getUTCMonth()!==month||local.getUTCDate()!==day)return {code:'invalid'};
  if(zone==='-0000')return {code:'unsupported'};
  const offset=numeric?(zone[0]==='-'?-1:1)*(offsetHour*60+offsetMinute):named[zone.toLowerCase()];
  return {utc:local.valueOf()-offset*60000,code:weekday&&weekdays[local.getUTCDay()]!==weekday.toLowerCase()?'weekday':null};
 }
 function latest(){
  let max=-Infinity,items=[];
  return {
   add(utc,item){
    if(utc>max){max=utc;items=[];}
    if(utc===max)items.push(item);
   },
   positions(){return items.join(', ');}
  };
 }
 function review(raw){
  const src=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
  const lines=src.split('\n');
  if(src.length>150000||lines.shift()!==header||!lines.length||lines.length>1500)
   throw Error('Use the sample pubDate column with 1–1,500 rows.');
  const findings=[],seconds=new Map(),groups=new Map();
  const newest=latest();
  let previous=null, comparable=0;
  for(const [index,rawValue] of lines.entries()){
   const value=rawValue.trim(),item=index+1;
   const add=(code,prior='')=>findings.push([item,code,prior]);
   if(!value||value==='-'){add('missing');continue;}
   if(value==='!'){add('ambiguous');continue;}
   const {code,utc}=parse(value);
   if(code)add(code);
   if(utc===undefined||code)continue;
   comparable++;
   newest.add(utc,item);
   if(!groups.has(utc))groups.set(utc,[]);
   groups.get(utc).push(item);
   if(previous&&utc>previous.utc){
    seconds.set(item,(utc-previous.utc)/1000);
    add('newer',previous.item);
   }
   previous={utc,item};
  }
  return {count:lines.length,newest:newest.positions(),comparable,findings,seconds,ties:[...groups.values()].filter(items=>items.length>1)};
 }
 const pairHeader='podcast-pubdate-pairs';
 const pairRows=rows=>[pairHeader,...rows.map(row=>JSON.stringify(row))].join('\n');
 const beforeSample=pairRows([
  ['demo:one','Sat, 07 Sep 2024 12:00:00 GMT'],['demo:two','Fri, 06 Sep 2024 12:00:00 GMT'],['demo:three','Thu, 05 Sep 2024 12:00:00 GMT']
 ]);
 const afterSample=pairRows([
  ['demo:two','Fri, 06 Sep 2024 10:00:00 -0400'],['demo:one','Sat, 07 Sep 2024 08:00:00 -0400'],['demo:four','Sun, 08 Sep 2024 12:00:00 GMT']
 ]);
const firstPair=['demo:episode-a','07 Sep 2024 12:00 GMT'];
const pairExamples={
 latestSwap:{
  before:pairRows([['demo:a','07 Sep 2024 12:00 GMT'],['demo:b','07 Sep 2024 11:00 GMT']]),
  after:pairRows([['demo:b','07 Sep 2024 09:00 -0400'],['demo:a','07 Sep 2024 08:00 -0400']])
 },
 duplicateGuid:{before:pairRows([firstPair,firstPair]),after:pairRows([['demo:episode-a','07 Sep 2024 12:00 GMT']])},
 distinctGuid:{before:pairRows([firstPair,['demo:episode-b','07 Sep 2024 12:00 GMT']]),after:pairRows([['demo:episode-a','07 Sep 2024 12:00 GMT']])}
};
const trialField=(key,text)=>Object.values(pairExamples).some(pair=>pair[key]===text);
 function snapshot(raw,side){
  const value=String(raw??'').replace(/^\uFEFF/,'').trimEnd();
  if(value.length>900000)throw Error(side+': use a smaller feed export.');
  const lines=value.split(/\r?\n/);
  if(lines.shift()!==pairHeader||!lines.length||lines.length>1500)throw Error(side+': open an RSS snapshot or use the example rows.');
  const indexed=new Map(),findings=[];
  for(const [i,line] of lines.entries()){
   const position=i+1;
   let row;
   try{row=JSON.parse(line);}catch{throw Error(side+' item '+position+': malformed projected row.');}
   if(!Array.isArray(row)||row.length!==2||(row[0]!==null&&typeof row[0]!=='string')||(row[1]!==null&&typeof row[1]!=='string'))
    throw Error(side+' item '+position+': expected a GUID and pubDate pair.');
   const [guid,date]=row;
   if(!guid?.trim()){findings.push({position,issue:'unusable_guid'});continue;}
   if(!indexed.has(guid))indexed.set(guid,[]);
   indexed.get(guid).push({position,date});
  }
  for(const records of indexed.values())if(records.length>1)for(const {position} of records)findings.push({position,issue:'repeated_guid'});
  return {indexed,findings,count:lines.length};
 }
 const dateRead=value=>value===null?{code:'missing'}:value==='!'?{code:'ambiguous'}:parse(value);
 const compareMessages={date_changed:'release time changed',not_in_after:'GUID not found in after snapshot',not_in_before:'GUID not found in before snapshot',
  before_unusable_guid:'before GUID missing or ambiguous',after_unusable_guid:'after GUID missing or ambiguous',
  before_repeated_guid:'before GUID repeated; not matched',after_repeated_guid:'after GUID repeated; not matched'};
 function compare(before,after){
  const previous=snapshot(before,'Before'),current=snapshot(after,'After'),findings=[];
  const oldTop=latest(),newTop=latest();
  let matched=0,unchanged=0,comparable=0;
  const add=(a,b,code,seconds='')=>findings.push([a,b,code,seconds]);
  for(const {position,issue} of previous.findings)add(position,'','before_'+issue);
  for(const {position,issue} of current.findings)add('',position,'after_'+issue);
  for(const [guid,a] of previous.indexed){
   const b=current.indexed.get(guid);
   if(a.length!==1||b?.length>1)continue;
   if(!b){add(a[0].position,'','not_in_after');continue;}
   matched++;
   const p=a[0].position,q=b[0].position,oldDate=dateRead(a[0].date),newDate=dateRead(b[0].date);
   if(oldDate.code)add(p,q,'before_date_'+oldDate.code);
   if(newDate.code)add(p,q,'after_date_'+newDate.code);
   if(oldDate.code||newDate.code)continue;
   comparable++;
   oldTop.add(oldDate.utc,p);
   newTop.add(newDate.utc,p);
   const shift=(newDate.utc-oldDate.utc)/1000;
   if(shift)add(p,q,'date_changed',shift);else unchanged++;
  }
  for(const [guid,b] of current.indexed)if(!previous.indexed.has(guid)&&b.length===1)add('',b[0].position,'not_in_before');
  return {oldTop:oldTop.positions(),newTop:newTop.positions(),matched,unchanged,findings,comparable,old:previous.count,current:current.count};
 }
 return [{
  id:'podcast-rss-pubdate-order-check',title:'Podcast RSS pubDate order check',zh:'播客 RSS 发布日期顺序检查',
  desc:'Open a saved podcast RSS feed to check dates and find episodes that break newest-first order after timezone conversion. No upload or player-order prediction.',
  zhDesc:'本地打开播客 RSS，核对发布日期及换算时区后打破“最新在前”顺序的条目。不上传、不预测播放器展示顺序。',
  evidence:['https://www.rssboard.org/rss-specification#ltpubdategtSubelementOfLtitemgt','https://github.com/AntennaPod/AntennaPod/issues/7267'],
  quickDemos:{tiedDates:{src:tieSample}},
  isFictionalRun({src}){return [sample,tieSample].includes(String(src).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim());},
  fields:[['src','One pubDate per item, in saved feed order',sample,'area']],
  normalizeExample:(_key,input)=>String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,''),
  run({src}){
   const {count,comparable,findings,seconds,ties,newest}=review(src);
   return ['RSS items: '+count+'; comparable dates: '+comparable+'; findings: '+findings.length+'.',
    ...(ties.length?['Shared publication times: '+ties.length+' UTC group(s), '+ties.reduce((n,a)=>n+a.length,0)+' items. Dates alone cannot order tied episodes. Not errors; excluded from CSV.',
     ...ties.map(items=>'Same instant: items '+items.join(', ')+'.')]:[]),
    newest?'Latest usable pubDate at item(s): '+newest+'.'+(comparable<count?' Unusable dates excluded.':''):'No usable pubDate. Cannot identify the latest episode.',
    ...findings.slice(0,100).map(([item,code,prior])=>'Item '+item+': '+meanings[code]+(prior?' ('+prior+'). UTC difference: +'+seconds.get(item)+(seconds.get(item)===1?' second':' seconds'):'')+'.'),
    ...(findings.length>100?['First 100 findings shown; download the CSV for all findings.']:[])].join('\n');
  },
  reviewCsv({src}){return ['item,finding,previous_item',...review(src).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
  expected:'RSS items: 7; comparable dates: 3; findings: 5.\nLatest usable pubDate at item(s): 2. Unusable dates excluded.\nItem 2: newer than the previous comparable item (1). UTC difference: +3600 seconds.\nItem 4: no pubDate.\nItem 5: multiple, empty or nested pubDate values.\nItem 6: weekday does not match the local date.\nItem 7: impossible calendar date, time or numeric offset.'
 },{
  id:'podcast-rss-release-date-migration-diff',title:'Compare podcast release dates before and after migration',zh:'播客迁站前后发布日期对照',
  desc:'Open two saved podcast RSS feeds and match episodes by unique GUID. Find which release dates actually moved after timezone conversion, without uploading either feed.',
  zhDesc:'本地打开迁站前后两份播客 RSS，按唯一 GUID 配对，在换算时区后定位实际被改动的发布日期；不上传文件。',
  evidence:['https://podcasters.apple.com/support/823-podcast-requirements','https://github.com/AntennaPod/AntennaPod/issues/7267'],
  fields:[['before','Before: locally projected GUID and pubDate pairs',beforeSample,'area'],['after','After: locally projected GUID and pubDate pairs',afterSample,'area']],
  normalizeExample:(_key,input)=>String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd(),
  clearExamplePeersWhen:(key,input)=>String(input).trimEnd()!==(key==='before'?beforeSample:afterSample),
  preserveEditedExamplePeers:true,
  quickDemos:pairExamples,
  isFictionalField(key,text){
   const raw=this.normalizeExample(key,text);
   return raw===(key==='before'?beforeSample:afterSample)||trialField(key,raw);
  },
  isFictionalRun({before,after}){
   return trialField('before',this.normalizeExample('before',before))||trialField('after',this.normalizeExample('after',after));
  },
  run({before,after}){
   const {oldTop,newTop,matched,unchanged,findings,comparable,old,current}=compare(before,after);
   const shown=findings.slice(0,100).map(([a,b,code,seconds])=>{
    const dateIssue=/^(before|after)_date_(\w+)$/.exec(code);
    const message=dateIssue?dateIssue[1]+' date: '+meanings[dateIssue[2]]:compareMessages[code];
    return 'Before '+(a||'—')+' / after '+(b||'—')+': '+message+(seconds!==''?' ('+(seconds>0?'+':'')+seconds+' s)':'')+'.';
   });
   return ['Unique GUID pairs: '+matched+'; unchanged dates: '+unchanged+'; findings: '+findings.length+'.',
    'Comparable date pairs: '+comparable+'; changed: '+(comparable-unchanged)+'; matched but unusable dates: '+(matched-comparable)+'.',
    'Items without a unique pair: before '+(old-matched)+' of '+old+', after '+(current-matched)+' of '+current+'.',
    ...(comparable?['Latest among comparable pairs (both lists use BEFORE item numbers): '+oldTop+' → '+newTop+'. Latest group '+(oldTop===newTop?'unchanged':'changed')+'.']:[]),
    ...(!comparable?['No release dates could be compared. Do not infer that dates stayed the same.']:[]),...shown,
    ...(findings.length>100?['First 100 findings shown; download the CSV for all findings.']:[])].join('\n');
  },
  reviewCsv({before,after}){return ['before_item,after_item,finding,shift_seconds',...compare(before,after).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
  expected:'Unique GUID pairs: 2; unchanged dates: 1; findings: 3.\nComparable date pairs: 2; changed: 1; matched but unusable dates: 0.\nItems without a unique pair: before 1 of 3, after 1 of 3.\nLatest among comparable pairs (both lists use BEFORE item numbers): 1 → 1. Latest group unchanged.\nBefore 2 / after 1: release time changed (+7200 s).\nBefore 3 / after —: GUID not found in after snapshot.\nBefore — / after 3: GUID not found in before snapshot.'
 }];
})();
