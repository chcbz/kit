(() => {
'use strict';
const demo={start:'2026-12-07T04:30:00Z',end:'2026-12-07T05:00:00Z',zone:'America/New_York'};
const clean=value=>String(value??'').trim();
function instant(value,label){
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/.exec(clean(value));
 if(!m)throw Error(label+': use an ISO timestamp with seconds and Z or an explicit numeric offset.');
 const year=+m[1],month=+m[2],day=+m[3],h=+m[4],min=+m[5],sec=+m[6],ms=+(m[7]??'').padEnd(3,'0');
 const zone=m[8],oh=zone==='Z'?0:+zone.slice(1,3),om=zone==='Z'?0:+zone.slice(4);
 const utc=Date.UTC(year,month-1,day,h,min,sec,ms),d=new Date(utc);
 if(year<1900||year>2099||month!==d.getUTCMonth()+1||day!==d.getUTCDate()||
    h>23||min>59||sec>59||oh>14||om>59||(oh===14&&om!==0)||zone==='-00:00')
  throw Error(label+': invalid or unknown calendar time/offset; use a known offset and years 1900–2099.');
 return utc-(oh*60+om)*(zone[0]==='-'?-60000:60000);
}
const endTrials={
 midnight:demo,plusOne:{...demo,end:'2026-12-07T05:00:00.001Z'},
 springDay:{zone:'America/New_York',start:'2027-03-14T00:00:00-05:00',end:'2027-03-15T00:00:00-04:00'},
 repeatedHour:{zone:'America/New_York',start:'2027-11-07T01:30:00-04:00',end:'2027-11-07T01:30:00-05:00'}
};
function elapsed(ms){
 const hours=Math.floor(ms/3600000),minutes=Math.floor(ms%3600000/60000),tail=ms%60000;
 return hours+' h '+minutes+' min'+(tail?' '+(tail/1000)+' s':'');
}
function run(input){
 const start=instant(input.start,'Start'),end=instant(input.end,'Exclusive end'),zone=clean(input.zone);
 if(end<=start)throw Error('Exclusive end must be after start.');
 let fmt;
 if(!/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+\-]+)+)$/.test(zone))
  throw Error('Use UTC or a named IANA display zone, such as America/New_York.');
 try{fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,calendar:'iso8601',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});}
 catch{throw Error('Unknown display zone in this browser.');}
 const local=ms=>{
  const parts=Object.fromEntries(fmt.formatToParts(ms).map(p=>[p.type,p.value]));
  return {date:parts.year+'-'+parts.month+'-'+parts.day,
   time:parts.hour+':'+parts.minute+':'+parts.second+'.'+String(((ms%1000)+1000)%1000).padStart(3,'0')};
 };
 const begin=local(start),included=local(end-1),stop=local(end);
 const first=begin.date,last=included.date,endpoint=stop.date;
 return ['Start instant local date: '+first+'.','Last included instant local date: '+last+'.','Exclusive end instant local date: '+endpoint+'.',
  'End boundary date: '+(last===endpoint?'same at the last included instant.':'different at the last included instant; do not add a day just from the end date.'),
  'Local clocks: start '+begin.time+'; last included millisecond '+included.time+'; exclusive end '+stop.time+'.',
  'Elapsed between instants: '+elapsed(end-start)+'.',
  'One interval only, using the browser time-zone rules. Does not parse ICS, list intermediate days, or verify a calendar app.'].join('\n');
}
const demoTime=instant(demo.start,'Start'),demoEnd=instant(demo.end,'End');
function isFictionalRun(input){
 try{return instant(input.start,'Start')===demoTime||instant(input.end,'End')===demoEnd||Object.values(endTrials).some(x=>instant(input.start,'Start')===instant(x.start,'Start')&&instant(input.end,'End')===instant(x.end,'End'));}
 catch{return false;}
}
const durDemo={start:'2025-03-29T09:00:00Z',duration:'P1D',zone:'Europe/Paris'};
const durationTrials={
 parisSpring:durDemo,
 mixedSpring:{...durDemo,duration:'P1DT1H'},
 mixedFall:{...durDemo,duration:'P1DT1H',start:'2025-10-25T10:00:00+02:00'},
 parisFall:{...durDemo,start:'2025-10-25T10:00:00+02:00'},
 halfHour:{...durDemo,start:'2025-04-05T10:00:00+11:00',zone:'Australia/Lord_Howe'},
 repeat:{...durDemo,start:'2027-11-06T01:30:00-04:00',zone:'America/New_York'},
 gap:{...durDemo,start:'2027-03-13T02:30:00-05:00',zone:'America/New_York'}
};
function durationRun({start:raw,duration,zone:rawZone}){
 const start=instant(raw,'Start'),zone=clean(rawZone);
 // RFC 5545 section 3.3.6: weeks stand alone. A day may precede time units.
 const m=/^P([1-9]\d{0,2})(W|D(?:T(?=\d)(?:(\d{1,4})H)?(?:(\d{1,4})M)?(?:(\d{1,4})S)?)?)$/.exec(clean(duration));
 const days=m?Number(m[1])*(m[2]==='W'?7:1):0;
 if(days<1||days>366||(m[3]&&m[5]&&!m[4]))throw Error('Use positive days or weeks up to 366 days. Days may include time (P1DT1H, P1DT30M); use up to four digits per time unit. Include minutes between hours and seconds.');
 const tail=((Number(m[3]||0)*60+Number(m[4]||0))*60+Number(m[5]||0))*1000;
 const mixed=m[2].startsWith('DT');
 if(!/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+\-]+)+)$/.test(zone))throw Error('Use UTC or a named IANA zone, such as Europe/Paris.');
 let fmt;
 try{fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,calendar:'iso8601',numberingSystem:'latn',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});}
 catch{throw Error('Unknown IANA zone in this browser.');}
 // Represent the civil date-time as if it were UTC; the real instant is found separately.
 const wall=ms=>{
  const t=Object.fromEntries(fmt.formatToParts(ms).map(p=>[p.type,p.value]));
  return Date.UTC(+t.year,+t.month-1,+t.day,+t.hour,+t.minute,+t.second,((ms%1000)+1000)%1000);
 };
 const dayMs=86400000,minuteMs=60000,initial=wall(start),target=initial+days*dayMs;
 if(new Date(initial).getUTCFullYear()<2000||new Date(target).getUTCFullYear()>2099)
  throw Error('Use local start and end dates within 2000–2099.');
 const iso=t=>new Date(t).toISOString().replace('.000Z','Z');
 const civil=t=>iso(t).replace('T',' ').replace(/Z$/,'');
 const end=t=>civil(wall(t))+' local / '+iso(t);
 const exact=start+days*dayMs+tail;
 const finish=ms=>{
  if(new Date(wall(ms)).getUTCFullYear()>2099)throw Error('Use local start and end dates within 2000–2099.');
  return end(ms);
 };
 // Exhaustively test whole-minute offsets. This includes non-hour DST shifts.
 const candidates=[];
 for(let offset=14*60;offset>=-14*60;offset--){
  const possible=target-offset*minuteMs;
  if(wall(possible)===target)candidates.push(possible);
 }
 const out=mixed?['Start: '+end(start)+'.','Calendar step: '+civil(target)+' local, then add '+elapsed(tail)+' elapsed.',
  'Fixed '+elapsed(days*dayMs+tail)+': '+finish(exact)+'.']:
  ['Start: '+end(start)+'.','Nominal target local time: '+civil(target)+'.',
  'Fixed '+(days*24)+' elapsed hours: '+end(exact)+'.'];
 if(candidates.length===1){
  const nominal=candidates[0]+tail,delta=(exact-nominal)/minuteMs;
  out.push('Nominal '+clean(duration)+': '+finish(nominal)+'.','Elapsed to nominal end: '+elapsed(nominal-start)+'.',
    delta?'Fixed end is '+Math.abs(delta)+' minutes '+(delta>0?'later':'earlier')+' than the nominal end.':'Both end instants agree.');
 }else if(!candidates.length)out.push('No matching instant for the nominal clock time in this zone; no offset selected.');
 else{
  out.push('Ambiguous nominal clock time; no offset selected. Matching instants: '+candidates.map(iso).join(', ')+'.');
  if(mixed)out.push('After the elapsed step, in the same order: '+candidates.map(t=>finish(t+tail)).join('; ')+'.');
  out.push('Elapsed to each candidate in order: '+candidates.map(t=>elapsed(t+tail-start)).join('; ')+'.');
 }
 out.push('Uses browser time-zone rules and whole-minute offsets; does not read VTIMEZONE or expand recurrences.');
 return out.join('\n');
}
globalThis.KitPack=[{
 id:'ical-nominal-duration-dst-readback',
 title:'iCalendar day or week duration across DST',
 zh:'iCalendar 夏令时天数与小时结束时刻核对',
 desc:'Compare a calendar day or week duration (P1D, P2W) with fixed elapsed hours in an IANA zone. Separate gaps or repeated clock times from a unique end instant.',
 zhDesc:'在 IANA 时区对比日历天数／周数和固定小时的结束时刻，提示缺失或重复的本地时刻，不猜时区偏移。',
 evidence:['https://www.rfc-editor.org/rfc/rfc5545.html#section-3.3.6','https://github.com/PyCalendar/icalendar/issues/2193',
  'https://github.com/linagora/twake-calendar-side-service/issues/1702'],
 fields:[['start','Start instant (with offset)',durDemo.start,'text'],['duration','Nominal iCalendar duration',durDemo.duration,'text'],
  ['zone','IANA time zone for the calendar',durDemo.zone,'text']],
 quickDemos:durationTrials,
 isFictionalRun(input){
  try{return Object.values(durationTrials).some(x=>instant(input.start,'Start')===instant(x.start,'Start'));}
  catch{return false;}
 },
 run:durationRun,
 expected:'Start: 2025-03-29 10:00:00 local / 2025-03-29T09:00:00Z.\nNominal target local time: 2025-03-30 10:00:00.\nFixed 24 elapsed hours: 2025-03-30 11:00:00 local / 2025-03-30T09:00:00Z.\nNominal P1D: 2025-03-30 10:00:00 local / 2025-03-30T08:00:00Z.\nElapsed to nominal end: 23 h 0 min.\nFixed end is 60 minutes later than the nominal end.\nUses browser time-zone rules and whole-minute offsets; does not read VTIMEZONE or expand recurrences.',
},{
 id:'ical-timed-exclusive-end-local-day-review',
 title:'Timed calendar event: exclusive end and local day',
 zh:'日历定时事件：排他结束时刻与显示日期核对',
 desc:'Compare a timed event’s end instant with its last included local date in a named display zone. Check midnight calendar-dot cases without uploading a feed.',
 zhDesc:'在指定显示时区下，离线核对排他结束时刻与最后包含的本地日期；适合复现午夜误标，不上传日历。',
 evidence:['https://www.rfc-editor.org/rfc/rfc5545.html#section-3.6.1',
  'https://github.com/ablunier/anytype-calendar/issues/45','https://github.com/michalleptuch/calendar-flyout/issues/111'],
 fields:[['start','Start instant (with offset)',demo.start,'text'],['end','Exclusive end instant (with offset)',demo.end,'text'],
  ['zone','Calendar display time zone',demo.zone,'text']],
 quickDemos:endTrials,isFictionalRun,run,
 expected:'Start instant local date: 2026-12-06.\nLast included instant local date: 2026-12-06.\nExclusive end instant local date: 2026-12-07.\nEnd boundary date: different at the last included instant; do not add a day just from the end date.\nLocal clocks: start 23:30:00.000; last included millisecond 23:59:59.999; exclusive end 00:00:00.000.\nElapsed between instants: 0 h 30 min.\nOne interval only, using the browser time-zone rules. Does not parse ICS, list intermediate days, or verify a calendar app.',
}];
})();
