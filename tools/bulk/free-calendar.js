(() => {
'use strict';
const ical='https://www.rfc-editor.org/rfc/rfc5545.html';
const field=(key,label,value,type='text')=>[key,label,value,type];
function date(raw,label){
  const s=String(raw??'').trim(),m=/^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if(!m||m[1]==='0000')throw Error(label+' needs a calendar date in YYYYMMDD form.');
  const d=new Date(Date.UTC(2000,0,1)); d.setUTCFullYear(+m[1],m[2]-1,+m[3]);
  if(d.getUTCMonth()!==m[2]-1||d.getUTCDate()!==+m[3])throw Error(label+' is not a valid calendar date.');
  return d;
}
function stamp(raw,label,utc){
  const s=String(raw??'').trim(),m=(utc?/^(\d{8})T(\d{2})(\d{2})(\d{2})Z$/:/^(\d{8})T(\d{2})(\d{2})(\d{2})$/).exec(s);
  if(!m||m[2]>23||m[3]>59||m[4]>60)throw Error(label+' needs YYYYMMDDTHHMMSS'+(utc?'Z (UTC).':' without a zone.'));
  date(m[1],label);return s;
}
function startKind(line){
  if(line.length>1000||/[\r\n]/.test(line))throw Error('Paste one unfolded DTSTART line, at most 1,000 characters.');
  const m=/^DTSTART((?:;(?:VALUE|TZID)=(?:"[^"]+"|[^:;"]+))*):(.*)$/i.exec(line);
  if(!m)throw Error('Use one DTSTART line with optional VALUE and TZID parameters.');
  const params=new Map();
  for(const [,key,value] of m[1].matchAll(/;(VALUE|TZID)=("[^"]+"|[^:;"]+)/gi)){
    const name=key.toUpperCase();
    if(params.has(name))throw Error('Do not repeat a DTSTART parameter.');
    params.set(name,value.replace(/^"|"$/g,''));
  }
  const syntax=(params.get('VALUE')||'DATE-TIME').toUpperCase(),time=m[2].toUpperCase(),tz=params.get('TZID');
  if(params.has('TZID')&&!tz?.trim())throw Error('TZID must not be empty.');
  if(syntax==='DATE'){
    if(tz)throw Error('DATE-valued DTSTART must not have TZID.');
    date(time,'DTSTART');return 'DATE';
  }
  if(syntax!=='DATE-TIME')throw Error('DTSTART VALUE must be DATE or DATE-TIME.');
  if(time.endsWith('Z')){
    if(tz)throw Error('UTC DTSTART must not also have TZID.');
    stamp(time,'DTSTART',true);return 'UTC';
  }
  stamp(time,'DTSTART',false);return tz?'TZID':'FLOATING';
}
const exdateFixture=fixed=>[
  'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kit//Fictional EXDATE check//EN','BEGIN:VEVENT',
  'UID:kit-fictional-exdate@example.test','DTSTAMP:20261101T000000Z','SUMMARY:Fictional delivery review',
  'DTSTART;TZID=Europe/Vienna:20261108T100000','RRULE:FREQ=WEEKLY;COUNT=5',
  fixed?'EXDATE;TZID=Europe/Vienna:20261115T100000,20261122T100000':
    'EXDATE;VALUE=DATE:20261115,20261122',
  fixed?'EXDATE;TZID=Europe/Vienna:20261129T100000':'EXDATE:20261129',
  'EXDATE;TZID=Europe/Vienna:20261206T100000','END:VEVENT','END:VCALENDAR',
].join('\n');
const icsText=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
const untilForm=(kind,startLine,end)=>({kind,startLine,rule:'RRULE:FREQ=DAILY;UNTIL='+end});
const untilForms={
 allDay:untilForm('DATE','DTSTART;VALUE=DATE:20280601','20280603'),
 floating:untilForm('FLOATING','DTSTART:20280601T090000','20280603T090000'),
 utc:untilForm('UTC','DTSTART:20280601T090000Z','20280603T090000Z'),
 zoned:untilForm('TZID','DTSTART;TZID=Europe/Berlin:20280601T090000','20280603T070000Z')
};
const taskUntilDemo={startLine:'DTSTART:20261207T090000Z',kind:'UTC',rule:'FREQ=DAILY;UNTIL=20261209'};
const taskUntilIcs=good=>[
 'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kit//Fictional task recurrence//EN','BEGIN:VTODO',
 'UID:fixture-no-due@example.test','DTSTAMP:20261206T000000Z',taskUntilDemo.startLine,
 'RRULE:FREQ=DAILY;UNTIL='+ (good?'20261209T235959Z':'20261209'),'END:VTODO','BEGIN:VTODO',
 'UID:fixture-with-due@example.test','DTSTAMP:20261206T000000Z',taskUntilDemo.startLine,
 'DUE:20261207T170000Z','RRULE:FREQ=DAILY;UNTIL=20261209T235959Z','END:VTODO','END:VCALENDAR',
].join('\n');
function unfoldCalendar(source){
  const text=icsText(source);
  if(!text.trim()||text.length>100000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text))
    throw Error('Use nonempty iCalendar text up to 100,000 characters without control characters.');
  const physical=text.split('\n');
  if(physical.length>4000)throw Error('Use at most 4,000 physical lines.');
  const lines=[];
  for(const [i,row] of physical.entries()){
    if(!row)continue;
    if(/^[ \t]/.test(row)){
      if(!i||!physical[i-1]||!lines.length)throw Error('Unexpected folded continuation at line '+(i+1)+'.');
      lines.at(-1).value+=row.slice(1);
    }else lines.push({line:i+1,value:row});
  }
  return lines;
}
const allDayFileLimit=100000;
const allDayFixture=(days,start='20270110',end=days?'2027011'+days:'',key=days??'no-end')=>[
  'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kit//Fictional all-day readback//EN','BEGIN:VEVENT',
  'UID:fictional-'+key+'@kit.example.test','DTSTAMP:20261206T000000Z','SUMMARY:Fictional delivery window',
  'DTSTART;VALUE=DATE:'+start,...(end?['DTEND;VALUE=DATE:'+end]:[]),'END:VEVENT','END:VCALENDAR','',
].join('\r\n');
// UTC is a date arithmetic carrier here, not the VEVENT time zone.
function exclusiveEnd(start,value){
  const text=String(value??'').trim();
  if(text&&!/^[+-]?P/i.test(text))return date(text,'DTEND');
  const match=/^\+?P(\d+)(D|W)$/i.exec(text);
  if(text&&(!match||!Number(match[1])))throw Error('Use a positive whole-day or whole-week DURATION such as P2D or P1W, not hours.');
  const days=match?Number(match[1])*(match[2].toUpperCase()==='W'?7:1):1;
  const end=new Date(start.getTime()+days*86400000);
  if(text&&!(end.getUTCFullYear()<=9999))throw Error('DURATION would put the exclusive end outside the four-digit year range.');
  return end;
}
function allDayInputs(source){
  const scope='Choose one VCALENDAR with exactly one direct VEVENT.';
  const stack=[],dates=new Map();let roots=0,events=0;
  for(const {value} of unfoldCalendar(source)){
    const edge=/^(BEGIN|END):([A-Z0-9-]+)$/i.exec(value);
    if(edge){
      const kind=edge[2].toUpperCase();
      if(edge[1].toUpperCase()==='END'){
        if(stack.pop()!==kind)throw Error(scope);
      }else{
        if(!stack.length){
          if(kind!=='VCALENDAR'||++roots!==1)throw Error(scope);
        }else{
          if(kind==='VCALENDAR')throw Error(scope);
          if(kind==='VEVENT'&&(stack.length!==1||++events!==1))throw Error(scope);
        }
        stack.push(kind);
      }
      continue;
    }
    const name=/^([A-Z0-9-]+)[:;]/i.exec(value)?.[1].toUpperCase();
    if(!stack.length||!name||name==='BEGIN'||name==='END')throw Error(scope);
    if(stack.length!==2||stack[1]!=='VEVENT')continue;
    if(name==='DURATION'){
      const duration=/^DURATION:(\+?P\d+[DW])$/i.exec(value)?.[1];
      if(!duration||dates.has(name))throw Error('Use one DURATION in whole days or weeks, for example P2D or P1W.');
      dates.set(name,duration);continue;
    }
    if(['RRULE','RDATE','EXDATE','EXRULE','RECURRENCE-ID'].includes(name))
      throw Error('The event has a recurrence or override. This import does not expand it.');
    if(name!=='DTSTART'&&name!=='DTEND')continue;
    const input=/^[A-Z]+;VALUE=(?:DATE|"DATE"):(\d{8})$/i.exec(value)?.[1];
    if(!input||dates.has(name))throw Error('Use one '+name+' with explicit VALUE=DATE, without TZID or other parameters.');
    date(input,name);dates.set(name,input);
  }
  if(stack.length||roots!==1||events!==1)throw Error(scope);
  if(!dates.has('DTSTART'))throw Error('The event has no direct DATE-valued DTSTART.');
  if(dates.has('DURATION')&&dates.has('DTEND'))throw Error('Use DTEND or DURATION, not both.');
  const start=dates.get('DTSTART'),end=dates.get('DTEND')??dates.get('DURATION')??'';
  const first=date(start,'DTSTART');
  if(exclusiveEnd(first,end)<=first)throw Error('Explicit DTEND must be after DTSTART.');
  return {start,end};
}
const taskUntilLabels={
  repeated_rule:'more than one direct RRULE; no bound selected',
  unreadable_rule:'RRULE syntax or duplicate part prevents a reliable check',
  count_until_conflict:'COUNT and UNTIL are both present',
  missing_start:'one direct DTSTART is required to compare the UNTIL form',
  invalid_start:'DTSTART syntax or parameters could not be read',
  until_not_date:'DATE DTSTART requires a calendar date for UNTIL',
  until_not_floating:'floating DTSTART requires a date-time without a zone for UNTIL',
  until_not_utc:'UTC or TZID DTSTART requires a UTC date-time for UNTIL',
};
function taskUntilReview(source){
 const stack=[],tasks=[],findings=[];let roots=0,current=null;
 for(const {line,value} of unfoldCalendar(source)){
  const edge=/^(BEGIN|END):([A-Z0-9-]+)$/i.exec(value);
  if(edge){
   const kind=edge[2].toUpperCase();
   if(edge[1].toUpperCase()==='BEGIN'){
    if(!stack.length&&(++roots!==1||!['VCALENDAR','VTODO'].includes(kind)))throw Error('Open one VCALENDAR or standalone VTODO.');
    if(stack.length>=12)throw Error('Unsupported component nesting at line '+line+'.');
    if(kind==='VCALENDAR'&&stack.length)throw Error('Nested calendars are not supported.');
    if(kind==='VTODO'){
     if(stack.length&&!(stack.length===1&&stack[0]==='VCALENDAR'))throw Error('VTODO must be a direct calendar component.');
     current={line,starts:[],rules:[],override:false};tasks.push(current);
    }
    stack.push(kind);
   }else{
    if(stack.pop()!==kind)throw Error('Unpaired component at line '+line+'.');
    if(kind==='VTODO')current=null;
   }
   continue;
  }
  if(!stack.length)throw Error('Content outside the calendar at line '+line+'.');
  if(stack.at(-1)!=='VTODO')continue;
  if(/^DTSTART[;:]/i.test(value))current.starts.push({line,value});
  if(/^RRULE[;:]/i.test(value))current.rules.push({line,value});
  if(/^RECURRENCE-ID[;:]/i.test(value))current.override=true;
 }
 if(stack.length||!tasks.length)throw Error('Use a closed calendar with at least one direct VTODO, or one standalone VTODO.');
 let compared=0,skipped=0,noBound=0;
 for(const task of tasks){
  if(task.override){skipped++;continue;}
  if(!task.rules.length){noBound++;continue;}
  const rule=task.rules[0],flag=code=>findings.push([task.line,task.starts[0]?.line??'',rule.line,code]);
  if(task.rules.length!==1){flag('repeated_rule');continue;}
  if(!/^RRULE:/i.test(rule.value)||rule.value.length>3006){flag('unreadable_rule');continue;}
  const parts=new Map();let valid=true;
  for(const piece of rule.value.slice(6).split(';')){
   const pair=/^([A-Z]+)=([^=;]+)$/i.exec(piece);const key=pair?.[1].toUpperCase();
   if(!key||parts.has(key)){valid=false;break;}
   parts.set(key,pair[2].toUpperCase());
  }
  if(!valid){flag('unreadable_rule');continue;}
  if(!parts.has('UNTIL')){noBound++;continue;}
  if(parts.has('COUNT')){flag('count_until_conflict');continue;}
  if(task.starts.length!==1){flag('missing_start');continue;}
  let kind;
  try{kind=startKind(task.starts[0].value);}catch{flag('invalid_start');continue;}
  compared++;
  const until=parts.get('UNTIL'),type=kind==='TZID'?'UTC':kind;
  try{
   if(until!==until.trim())throw Error('Padded UNTIL');
   if(type==='DATE')date(until,'UNTIL');else stamp(until,'UNTIL',type==='UTC');
  }catch{flag('until_not_'+type.toLowerCase());}
 }
 return {total:tasks.length,compared,skipped,noBound,findings};
}
function readEvent(source){
  const lines=unfoldCalendar(source),stack=[],start=[],excludes=[];
  let events=0,roots=0,detached=false;
  for(const {line,value} of lines){
    const boundary=/^(BEGIN|END):([A-Z0-9-]+)$/i.exec(value);
    if(boundary){
      const [,action,name]=boundary.map(s=>s.toUpperCase());
      if(action==='BEGIN'){
        if(!stack.length&&(++roots!==1||!['VCALENDAR','VEVENT'].includes(name)))
          throw Error('Open one VCALENDAR with one VEVENT, or one extracted VEVENT.');
        if(name==='VEVENT'){
          if(stack.length>1||stack.length===1&&stack[0]!=='VCALENDAR'||++events!==1)
            throw Error('Use exactly one VEVENT; extract the intended master event from a multi-event calendar.');
        }
        if(stack.length>=12)throw Error('Unsupported component nesting.');
        stack.push(name);
      }else if(stack.pop()!==name)throw Error('Unpaired iCalendar component at line '+line+'.');
      continue;
    }
    if(!stack.length)throw Error('Content outside the calendar event at line '+line+'.');
    if(stack.at(-1)!=='VEVENT')continue;
    if(/^DTSTART[;:]/i.test(value))start.push({line,value});
    if(/^RECURRENCE-ID[;:]/i.test(value))detached=true;
    if(/^EXDATE[;:]/i.test(value))excludes.push({line,value});
  }
  if(stack.length||events!==1||start.length!==1||detached)
    throw Error('Use one closed master VEVENT with one DTSTART and no RECURRENCE-ID.');
  return {start:start[0],excludes};
}
function timeProperty(value,property){
  if(value.length>12000)throw Error('The unfolded date property is too long.');
  // Quoted parameter values can contain colons and semicolons.
  const m=/^([A-Z-]+)((?:;[A-Z0-9-]+=(?:"[^"]*"|[^:;"]+))*):(.*)$/i.exec(value);
  if(!m||m[1].toUpperCase()!==property)throw Error('Unsupported date property parameters.');
  const params=new Map();
  for(const [,name,param] of m[2].matchAll(/;([A-Z0-9-]+)=("[^"]*"|[^:;"]+)/gi)){
    const key=name.toUpperCase();
    if(!['VALUE','TZID'].includes(key))continue;
    if(params.has(key))throw Error('Duplicate date property parameter.');
    params.set(key,param.replace(/^"|"$/g,''));
  }
  const type=(params.get('VALUE')??'DATE-TIME').toUpperCase(),tz=params.get('TZID');
  if(!['DATE','DATE-TIME'].includes(type)||tz!==undefined&&(!tz.trim()||/[,^]/.test(tz))||type==='DATE'&&tz!==undefined)
    throw Error('Unsupported date type or TZID parameter.');
  return {type,tz,values:m[3].toUpperCase().split(',')};
}
function dateForm({type,tz},value){
  if(!value||value!==value.trim())throw Error('Empty or padded date value.');
  if(type==='DATE'){date(value,'Date');return 'DATE';}
  const utc=value.endsWith('Z');
  if(utc&&tz!==undefined)throw Error('UTC date-time cannot have TZID.');
  stamp(value,'Date-time',utc);
  return utc?'UTC':tz!==undefined?'TZID':'FLOATING';
}
const exdateIssues={
  invalid_parameters:'unsupported or invalid EXDATE parameters',
  invalid_value:'value does not match its declared DATE or DATE-TIME syntax',
  date_kind_mismatch:'DATE versus DATE-TIME differs from DTSTART',
  time_basis_review:'time form or TZID differs from DTSTART; verify the instant separately',
};
function exdateReview(source){
  const event=readEvent(source),findings=[];
  let baseline,form;
  try{
    baseline=timeProperty(event.start.value,'DTSTART');
    if(baseline.values.length!==1)throw Error('Expected one start value.');
    form=dateForm(baseline,baseline.values[0]);
  }catch{throw Error('Cannot read one valid DTSTART at line '+event.start.line+'.');}
  let values=0;
  for(const {line,value} of event.excludes){
    let prop;
    try{prop=timeProperty(value,'EXDATE');}
    catch{findings.push([line,null,'invalid_parameters']);continue;}
    values+=prop.values.length;
    if(values>1000)throw Error('Use at most 1,000 EXDATE values.');
    for(const [i,item] of prop.values.entries()){
      let kind;
      try{kind=dateForm(prop,item);}catch{findings.push([line,i+1,'invalid_value']);continue;}
      if((form==='DATE')!==(kind==='DATE'))findings.push([line,i+1,'date_kind_mismatch']);
      else if(form!==kind||form==='TZID'&&prop.tz!==baseline.tz)findings.push([line,i+1,'time_basis_review']);
    }
  }
  return {form,properties:event.excludes.length,values,findings};
}
const zoneDateProperties=new Set(['DTSTART','DTEND','DUE','EXDATE','RDATE','RECURRENCE-ID']);
const zoneComponents=new Set(['VEVENT','VTODO','VJOURNAL']);
const zoneFixture=fixed=>[
 'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kit//Timezone coverage sample//EN',
 'BEGIN:VTIMEZONE','TZID:Fictional/Desk','BEGIN:STANDARD','DTSTART:19700101T000000','TZOFFSETFROM:+0100','TZOFFSETTO:+0100','END:STANDARD','END:VTIMEZONE',
 'BEGIN:VEVENT','UID:kit-fictional-zone@example.test','DTSTAMP:20261201T000000Z','DTSTART;TZID=Fictional/Desk:20261208T090000',
 'DTEND;TZID=Fictional/Desk:20261208T100000',fixed?'EXDATE;TZID=Fictional/Desk:20261215T090000':'EXDATE;TZID=Fictional/Missing:20261215T090000','END:VEVENT','END:VCALENDAR'
].join('\n');
const zoneCodes={missing_local_definition:'no exact embedded VTIMEZONE definition',global_id_not_embedded:'global-form TZID is not embedded; external registry or client lookup not checked',
 ambiguous_local_definition:'multiple VTIMEZONE components declare this exact TZID',missing_observance:'matching VTIMEZONE has no direct STANDARD or DAYLIGHT component',
 unreadable_tzid_parameter:'TZID parameter is repeated or unsupported',unreadable_zone_id:'VTIMEZONE needs exactly one readable direct TZID'};
function zoneProperty(raw){
 const heads=[];let quote=false,last=0;
 for(let i=0;i<raw.length;i++){
  const c=raw[i];
  if(c==='"'){quote=!quote;continue;}
  if(quote)continue;
  if(c===';'||c===':'){
   heads.push(raw.slice(last,i));last=i+1;
   if(c===':')return {name:heads.shift().toUpperCase(),params:heads,value:raw.slice(last)};
  }
 }
 return null;
}
const usableZone=s=>s&&s.length<=255&&s===s.trim()&&!/[\u0000-\u001f\u007f]/.test(s);
function zoneParameter(value){
 const quoted=value[0]==='"';
 if(quoted&&!/^"[^"]*"$/.test(value)||!quoted&&/[";,]/.test(value))return null;
 const decoded=(quoted?value.slice(1,-1):value).replace(/\^(\^|'|n)/g,(_m,c)=>c==='n'?'\n':c==="'"?'"':'^');
 return usableZone(decoded)?decoded:null;
}
function zoneId(raw){
 let id='';
 for(let i=0;i<raw.length;i++){
  const c=raw[i];
  if(c===';'||c===',')return null;
  if(c!=='\\'){id+=c;continue;}
  const next=raw[++i];
  if(!['\\',',',';'].includes(next))return null;
  id+=next;
 }
 return usableZone(id)?id:null;
}
function zoneReview(text){
 const lines=unfoldCalendar(text),zones=[],refs=[],findings=[],stack=[];let root=false;
 for(const {line,value} of lines){
  const boundary=/^(BEGIN|END):([A-Z0-9-]+)$/i.exec(value);
  if(boundary){
   const action=boundary[1].toUpperCase(),kind=boundary[2].toUpperCase();
   if(action==='END'){
    if(stack.pop()?.kind!==kind)throw Error('Unpaired iCalendar component at line '+line+'.');
   }else{
    if(!stack.length&&(root||kind!=='VCALENDAR')||stack.length&&kind==='VCALENDAR'||stack.length>=12)
     throw Error('Use one complete VCALENDAR with supported component nesting.');
    root=true;
    if(kind==='VTIMEZONE'&&stack.length!==1)throw Error('VTIMEZONE must be directly inside VCALENDAR.');
    const node={kind,line,ids:[],observance:false};
    if(kind==='VTIMEZONE')zones.push(node);
    if(stack.at(-1)?.kind==='VTIMEZONE'&&['STANDARD','DAYLIGHT'].includes(kind))stack.at(-1).observance=true;
    stack.push(node);
   }
   continue;
  }
  if(!stack.length)throw Error('Content outside VCALENDAR at line '+line+'.');
  const where=stack.at(-1);
  if(where.kind==='VTIMEZONE'&&/^TZID[;:]/i.test(value)){
   const p=zoneProperty(value);where.ids.push(p?zoneId(p.value):null);continue;
  }
  if(stack.length!==2||!zoneComponents.has(where.kind))continue;
  const property=/^([A-Z-]+)[;:]/i.exec(value)?.[1].toUpperCase();
  if(!zoneDateProperties.has(property))continue;
  const p=zoneProperty(value);
  if(!p){if(/;TZID(?:=|;|:|$)/i.test(value))findings.push([line,'unreadable_tzid_parameter']);continue;}
  const args=p.params.filter(s=>/^TZID(?:=|$)/i.test(s));
  if(!args.length)continue;
  const id=args.length===1&&args[0][4]==='='?zoneParameter(args[0].slice(5)):null;
  if(id===null)findings.push([line,'unreadable_tzid_parameter']);
  else refs.push({line,id});
 }
 if(!root||stack.length)throw Error('Use one complete, closed VCALENDAR.');
 const defs=new Map();
 for(const zone of zones){
  const id=zone.ids.length===1?zone.ids[0]:null;
  if(!id){findings.push([zone.line,'unreadable_zone_id']);continue;}
  if(!defs.has(id))defs.set(id,[]);
  defs.get(id).push(zone);
 }
 let matched=0;
 for(const group of defs.values())if(group.length>1)for(const zone of group)findings.push([zone.line,'ambiguous_local_definition']);
 for(const {line,id} of refs){
  const group=defs.get(id);
  if(!group)findings.push([line,id.startsWith('/')?'global_id_not_embedded':'missing_local_definition']);
  else if(group.length>1)findings.push([line,'ambiguous_local_definition']);
  else if(!group[0].observance)findings.push([line,'missing_observance']);else matched++;
 }
 return {zones:zones.length,refs:refs.length,matched,findings:findings.sort((a,b)=>a[0]-b[0])};
}
const occurrenceFixture=(distinct,onlyFirst=false)=>[
 'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kit//Fictional recurrence keys//EN',
 'BEGIN:VEVENT','UID:fictional-series@example.test','DTSTAMP:20261207T000000Z',
 'DTSTART:20261210T090000Z','RRULE:FREQ=WEEKLY;COUNT=4','END:VEVENT',
 'BEGIN:VEVENT','UID:fictional-series@example.test','DTSTAMP:20261207T000000Z',
 'RECURRENCE-ID:20261217T090000Z','DTSTART:20261217T110000Z','END:VEVENT',
 ...(onlyFirst?[]:['BEGIN:VEVENT','UID:fictional-series@example.test','DTSTAMP:20261207T000000Z',
 'RECURRENCE-ID:'+(distinct?'20261224':'20261217')+'T090000Z','DTSTART:20261224T110000Z',
 'END:VEVENT']),'END:VCALENDAR',
].join('\n');
function occurrenceIdentity(raw){
 const match=/^RECURRENCE-ID((?:;(?:VALUE|TZID|RANGE)=(?:"[^"]+"|[^:;"]+))*):(.*)$/i.exec(raw);
 if(!match||raw.length>1000)throw Error('Unsupported identifier.');
 const attrs=new Map();
 for(const [,name,value] of match[1].matchAll(/;(VALUE|TZID|RANGE)=("[^"]+"|[^:;"]+)/gi)){
  const key=name.toUpperCase();
  if(attrs.has(key))throw Error('Repeat parameter.');
  attrs.set(key,value.replace(/^"|"$/g,''));
 }
 if(attrs.has('RANGE')&&!/^THISANDFUTURE$/i.test(attrs.get('RANGE')))throw Error('Unsupported range.');
 // Reconstruct from parsed parameters so a quoted TZID can contain punctuation.
 const line='DTSTART'+['VALUE','TZID'].filter(k=>attrs.has(k)).map(k=>';'+k+'="'+attrs.get(k)+'"').join('')+':'+match[2];
 return {identity:[startKind(line),attrs.get('TZID')??'',match[2].toUpperCase()],
  scope:attrs.has('RANGE')?'this_and_future':'single'};
}
function occurrenceReview(source){
 const stack=[],groups=new Map(),issues=[];let seen=false,active=null,events=0,overrides=0,read=0;
 for(const {line,value} of unfoldCalendar(source)){
  const edge=/^(BEGIN|END):([A-Z0-9-]+)$/i.exec(value);
  if(edge){
   const kind=edge[2].toUpperCase();
   if(edge[1].toUpperCase()==='BEGIN'){
    if(!stack.length){
     if(seen||kind!=='VCALENDAR')throw Error('Use one complete VCALENDAR.');
     seen=true;
    }else if(kind==='VCALENDAR'||stack.length>=12)throw Error('Unsupported nesting at line '+line+'.');
    if(kind==='VEVENT'){
     if(stack.length!==1)throw Error('VEVENT must be directly inside VCALENDAR.');
     active={line,ids:[],repeat:[]};events++;
    }
    stack.push(kind);
   }else{
    if(stack.pop()!==kind)throw Error('Unpaired component at line '+line+'.');
    if(kind!=='VEVENT')continue;
    const {line:start,ids,repeat}=active;active=null;
    if(!repeat.length)continue;
    overrides++;
    const at=repeat[0].line, flag=code=>issues.push([start,at,'',code]);
    if(repeat.length!==1){flag('multiple_recurrence_ids');continue;}
    if(ids.length!==1||!/^UID:[^\t]+$/i.test(ids[0])||!ids[0].slice(4).trim()){flag('unreadable_uid');continue;}
    let key,scope;
    try{
     const parsed=occurrenceIdentity(repeat[0].value);
     key=JSON.stringify([ids[0].slice(4),...parsed.identity]);scope=parsed.scope;
    }
    catch{flag('unreadable_recurrence_id');continue;}
    read++;
    if(groups.has(key)){
     const prior=groups.get(key);
     issues.push([start,at,prior.line,'repeated_original_slot']);
     prior.ambiguous=true;
    }else groups.set(key,{line:at,scope,ambiguous:false});
   }
   continue;
  }
  const name=/^([A-Z0-9-]+)[:;]/i.exec(value)?.[1].toUpperCase();
  if(!stack.length||!name||name==='BEGIN'||name==='END')throw Error('Unexpected content at line '+line+'.');
  if(stack.at(-1)!=='VEVENT')continue;
  if(name==='UID')active.ids.push(value);
  if(name==='RECURRENCE-ID')active.repeat.push({line,value});
 }
 if(!seen||stack.length||!events)throw Error('Use one closed VCALENDAR with at least one direct VEVENT.');
 return {events,overrides,read,issues,groups};
}
const rangeFixture=scope=>occurrenceFixture(true,true)
 .replace('RECURRENCE-ID:','RECURRENCE-ID'+(scope?';RANGE='+scope:'')+':');
const rangeBefore=rangeFixture('THISANDFUTURE'),rangeAfter=rangeFixture(''),rangeControl=rangeFixture('thisandfuture');
function scopeReadback({before,after}){
 const read=(label,input)=>{
  try{return occurrenceReview(input);}
  catch(error){throw Error(label+': '+error.message);}
 };
 const a=read('Before',before),b=read('After',after),changes=[];
 let matched=0,ambiguous=0,onlyBefore=0,onlyAfter=0;
 for(const [key,x] of a.groups){
  const y=b.groups.get(key);
  if(x.ambiguous||y?.ambiguous){ambiguous++;continue;}
  if(!y){onlyBefore++;continue;}
  matched++;
  if(x.scope!==y.scope)changes.push([x.line,y.line,x.scope,y.scope,x.scope==='single'?'range_added':'range_removed']);
 }
 for(const [key,y] of b.groups)if(!a.groups.has(key)){
  if(y.ambiguous)ambiguous++;else onlyAfter++;
 }
 return {changes,matched,ambiguous,onlyBefore,onlyAfter,unreadBefore:a.overrides-a.read,unreadAfter:b.overrides-b.read};
}
const occurrenceLabels={
 repeated_original_slot:'same series and original occurrence declaration as line',
 multiple_recurrence_ids:'more than one RECURRENCE-ID; not compared',
 unreadable_uid:'one nonempty plain UID is required; not compared',
 unreadable_recurrence_id:'unsupported or invalid RECURRENCE-ID; not compared',
};
globalThis.KitPack=[
  {id:'ical-recurrence-range-roundtrip-check',title:'iCalendar this-and-future range round-trip check',zh:'iCalendar 此日及以后改期范围核对',
   desc:'Compare two .ics exports to see whether RANGE=THISANDFUTURE was lost or added on the same original VEVENT occurrence. No schedule expansion or upload.',
   zhDesc:'对比两份 .ics，查找同一原始日历实例是否丢失或新增“此日及以后”改期范围。不展开日程、不上传。',
   evidence:[ical+'#section-3.2.13',ical+'#section-3.8.4.4','https://github.com/niccokunzmann/python-recurring-ical-events/issues/310',
    'https://github.com/langmail/caldav-mcp/issues/230','https://github.com/ical-org/ical.net/issues/455'],
   fields:[field('before','Before export',rangeBefore,'area'),field('after','After re-export',rangeAfter,'area')],
   cleanFixture:rangeControl,
   holdFailedFileInputs:true,
   validateTextFile(text){if(icsText(text).length>100000)throw Error('Use at most 100,000 editor characters.');},
   isFictionalRun({before,after}){return [before,after].every(raw=>[rangeBefore,rangeAfter,rangeControl].includes(icsText(raw).trim()));},
   run(input){
    const r=scopeReadback(input);
    return ['Unique original keys compared: '+r.matched+'. Scope changes: '+r.changes.length+'.',
     ...r.changes.slice(0,80).map(([from,to,a,b])=>'Before line '+from+' → After line '+to+': '+a.replaceAll('_',' ')+' → '+b.replaceAll('_',' ')+'.'),
     ...(r.changes.length>80?['First 80 changes shown; download the CSV for all positions.']:[]),
     'Unpaired readable keys (before / after): '+r.onlyBefore+' / '+r.onlyAfter+'; ambiguous keys skipped: '+r.ambiguous+'.',
     'Unreadable overrides (before / after): '+r.unreadBefore+' / '+r.unreadAfter+'.',
     'Does not expand recurrences or verify what an importer displays.'].join('\n');
   },
   reviewCsv(input){return ['before_recurrence_id_line,after_recurrence_id_line,before_scope,after_scope,change_code',
     ...scopeReadback(input).changes.map(r=>r.join(','))].join('\r\n')+'\r\n';},
   expected:'Unique original keys compared: 1. Scope changes: 1.\nBefore line 13 → After line 13: this and future → single.\nUnpaired readable keys (before / after): 0 / 0; ambiguous keys skipped: 0.\nUnreadable overrides (before / after): 0 / 0.\nDoes not expand recurrences or verify what an importer displays.'},
  {id:'ical-recurrence-override-key-review',title:'iCalendar repeated override key check',zh:'iCalendar 重复改期实例键核对',
   desc:'Find VEVENT overrides in one .ics export that repeat the same series UID and original RECURRENCE-ID, even when their moved DTSTART values differ.',
   zhDesc:'本地检查一份 .ics：找出同一 UID、同一原始 RECURRENCE-ID 的多条改期记录，即使改后的 DTSTART 不同。',
   evidence:[ical+'#section-3.8.4.4','https://github.com/ulsklyc/yuvomi/issues/2034','https://github.com/gnacho/davcloud/issues/59'],
   fields:[field('calendar','Calendar export',occurrenceFixture(false),'area')],
   cleanFixture:occurrenceFixture(true),
   isFictionalRun({calendar}){return [occurrenceFixture(false),occurrenceFixture(true)].includes(icsText(calendar).trim());},
   validateTextFile(text){if(icsText(text).length>100000)throw Error('Use at most 100,000 editor characters. The existing input was kept.');},
   run({calendar}){
    const r=occurrenceReview(calendar);
    return ['VEVENTs: '+r.events+'; with RECURRENCE-ID: '+r.overrides+'; compared: '+r.read+'.','Findings: '+r.issues.length+'.',
      ...r.issues.slice(0,80).map(([,line,prior,code])=>'Line '+line+': '+occurrenceLabels[code]+(prior?' '+prior:'')+'.'),
      ...(r.issues.length>80?['First 80 findings shown; download the CSV for all positions.']:[]),
      'No recurrence expansion, time-zone equivalence or revision selection.'].join('\n');
   },
   reviewCsv({calendar}){return ['event_start_line,recurrence_id_line,first_matching_id_line,issue_code',...occurrenceReview(calendar).issues.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'VEVENTs: 3; with RECURRENCE-ID: 2; compared: 2.\nFindings: 1.\nLine 19: same series and original occurrence declaration as line 13.\nNo recurrence expansion, time-zone equivalence or revision selection.'},
  {id:'ical-tzid-vtimezone-coverage-review',title:'iCalendar TZID and VTIMEZONE coverage check',zh:'iCalendar 时区引用与定义覆盖核对',
   desc:'Check whether TZID parameters in one exported calendar match a unique embedded VTIMEZONE. Identify missing or duplicate definitions and references to definitions without observances. No event data is uploaded or converted.',
   zhDesc:'核对日历导出件中的 TZID 是否有唯一内嵌 VTIMEZONE，标记缺失、重复及没有标准时或夏令时子块的定义。不上传事件或换算时刻。',
   evidence:[ical+'#section-3.2.19',ical+'#section-3.6.5','https://github.com/nextcloud/spreed/issues/18039','https://github.com/markuspoerschke/iCal/issues/612','https://github.com/py-vobject/vobject/issues/28'],
   fields:[field('calendar','One complete UTF-8 VCALENDAR',zoneFixture(false),'area')],cleanFixture:zoneFixture(true),
   validateTextFile(text){zoneReview(text);},holdFailedFileInputs:true,
   isFictionalRun({calendar}){return [zoneFixture(false),zoneFixture(true)].some(s=>icsText(calendar).trim()===s);},
   run({calendar}){
    const a=zoneReview(calendar);
    return ['Embedded VTIMEZONE components: '+a.zones+'.','Readable event/task/journal TZID references: '+a.refs+'; unique local definitions with an observance: '+a.matched+'.',
     'Findings: '+a.findings.length+'.',...a.findings.slice(0,70).map(([line,code])=>'Line '+line+': '+zoneCodes[code]+'.'),
     ...(a.findings.length>70?['First 70 findings shown. Download the CSV for all positions.']:[]),
     'This check does not look up client timezones, verify observance rules or convert local dates.'].join('\n');
   },
   reviewCsv({calendar}){return ['physical_start_line,issue_code',...zoneReview(calendar).findings.map(r=>r.join(','))].join('\r\n')+'\r\n';},
   expected:'Embedded VTIMEZONE components: 1.\nReadable event/task/journal TZID references: 3; unique local definitions with an observance: 2.\nFindings: 1.\nLine 17: no exact embedded VTIMEZONE definition.\nThis check does not look up client timezones, verify observance rules or convert local dates.'},
  {id:'ical-all-day-dtend-readback',title:'iCalendar all-day end date readback',zh:'iCalendar 全天事件结束日核对',
   desc:'Open a local .ics file or enter DATE-valued DTSTART and DTEND for one all-day event. Read the last included day and day count without uploading the file.',
   zhDesc:'在本机打开 .ics，或手工输入一个全天事件的 DATE 型起止日，查看最后包含日期和天数，不上传文件。',
   evidence:[ical+'#section-3.6.1'],
   fields:[field('start','DTSTART date (YYYYMMDD)','20261101'),field('end','DTEND date or DURATION (optional: YYYYMMDD, P2D or P1W)','20261104'),field('week','First visible date of a 7-day view (optional: YYYYMMDD)','')],
   allDayFixtures:[allDayFixture(1),allDayFixture(2),allDayFixture(),allDayFixture(1,'20261025','20261026','fallback'),
     allDayFixture(2,'20240228','20240301','leap').replace('DTEND;VALUE=DATE:20240301','DURATION:P2D'),
     allDayFixture(3,'20261213','20261216','week')],
   quickDemos:{priorWeek:{start:'20261213',end:'20261216',week:'20261214'},priorWeekDuration:{start:'20261213',end:'P3D',week:'20261214'},fallback:{start:'20261025',end:'20261026'},leapDays:{start:'20240228',end:'P2D'},leapDate:{start:'20240228',end:'20240301'}},
   isFictionalRun({start,end,week=''}){return Object.values(this.quickDemos).some(pair=>
     start===pair.start&&end===pair.end&&week===(pair.week||''));},
   async readAllDayFile(file){
     if(!file.size||file.size>allDayFileLimit)throw Error('Choose a nonempty UTF-8 .ics file of at most 100,000 bytes.');
     let text;
     try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
     catch{throw Error('Could not read a UTF-8 .ics file.');}
     const dates=allDayInputs(text),normalized=icsText(text).trimEnd();
     return {dates:{...dates,week:''},fictional:this.allDayFixtures.some(sample=>icsText(sample).trimEnd()===normalized)};
   },
   run({start,end,week}){
     const explicit=String(end??'').trim()!=='';
     const a=date(start,'DTSTART'),b=exclusiveEnd(a,end);
     const days=(b-a)/86400000;
     if(days<=0)throw Error('Explicit DTEND must be after DTSTART.');
     let visible='';
     if(String(week??'').trim()){
       const first=date(week,'First visible date').getTime();
       const day=86400000;
       if(new Date(first+6*day).getUTCFullYear()>9999)throw Error('Seven-day view exceeds the four-digit year range.');
       const hits=[];
       for(let i=0;i<7;i++){
         const t=first+i*day;
         if(t>=a.getTime()&&t<b.getTime())hits.push(new Date(t).toISOString().slice(0,10));
       }
       visible='\nDays in this view: '+hits.length+' of 7.'+(hits.length?'\n'+hits.join('\n'):'');
     }
     return 'Last included day: '+new Date(b.getTime()-86400000).toISOString().slice(0,10)+'.\nCalendar days: '+days+'.'+
       (/^[+]?P/i.test(String(end).trim())?'\nEquivalent exclusive DTEND;VALUE=DATE:'+b.toISOString().slice(0,10).replace(/-/g,'')+'.':'')+
       (explicit?'':'\nNo DTEND supplied: one calendar day, assuming there is no DURATION.')+visible;
   },
   expected:'Last included day: 2026-11-03.\nCalendar days: 3.'},
  {id:'ical-physical-line-octet-review',title:'iCalendar folded line byte review',zh:'iCalendar 折行字节数复核',
   desc:'Open or paste exported UTF-8 iCalendar text and identify physical lines over the recommended 75 octets. Excludes line endings, includes continuation whitespace, and never unfolds or validates events.',
   zhDesc:'本地打开或粘贴 UTF-8 iCalendar 导出文本，找超过建议 75 字节的物理行；不计换行符，计续行前缀，不展开折行或校验事件。',
   evidence:[ical+'#section-3.1'],
   maxInputChars:200000,holdFailedFileInputs:true,
   fields:[field('lines','iCalendar export or excerpt','DESCRIPTION:'+'あ'.repeat(22)+'\n more text','area')],
   run({lines}){
     const raw=String(lines??'');
     if(!raw.trim()||raw.length>200000)throw Error('Paste up to 200,000 characters of calendar text.');
     const found=[];
     raw.split(/\r\n?|\n/).forEach((line,i)=>{
       let n=0;
       for(const c of line){const cp=c.codePointAt(0);n+=cp<=127?1:cp<=2047?2:cp<=65535?3:4;}
       if(n>75)found.push('Line '+(i+1)+': '+n+' UTF-8 octets ('+(n-75)+' over recommendation).');
     });
     return found.join('\n')||'No physical line exceeds 75 UTF-8 octets.';
   },
   expected:'Line 1: 78 UTF-8 octets (3 over recommendation).'},
  {id:'ical-rrule-until-kind-review',title:'iCalendar recurrence end type review',zh:'iCalendar 重复规则结束类型复核',
   desc:'Check a single VEVENT or VTODO RRULE end value against one pasted DTSTART line or a manually selected start form. No recurrence expansion, timezone conversion or server test.',
   zhDesc:'可直接粘贴一行 DTSTART，或手动指定类型，复核 RRULE 结束值。不展开重复规则、不转换时区、不测试服务器。',
   evidence:[ical+'#section-3.3.10'],
   startLineCase:{startLine:'DTSTART;TZID=Europe/Berlin:20271027T090000',kind:'TZID',rule:'FREQ=WEEKLY;UNTIL=20271103'},taskUntilDemo,
   fields:[field('startLine','One unfolded DTSTART line (optional)',''),field('kind','Manual DTSTART form: DATE, FLOATING, UTC, or TZID','TZID'),field('rule','One RRULE value','FREQ=WEEKLY;BYDAY=FR;UNTIL=20261204T190000')],
   quickDemos:untilForms,
   isFictionalRun({startLine,rule}){return Object.values(untilForms).some(x=>x.startLine===startLine&&x.rule===rule)||
     startLine===taskUntilDemo.startLine&&[taskUntilDemo.rule,'FREQ=DAILY;UNTIL=20261209T235959Z'].includes(rule);},
   run({startLine,kind,rule}){
     const line=String(startLine??'').trim();
     const type=line?startKind(line):String(kind??'').trim().toUpperCase(),raw=String(rule??'').trim().replace(/^RRULE:/i,'');
     if(!['DATE','FLOATING','UTC','TZID'].includes(type))throw Error('Choose a listed DTSTART form.');
     if(!raw||raw.length>3000||/[\r\n]/.test(raw))throw Error('Provide one nonempty RRULE of at most 3,000 characters.');
     const parts=new Map();
     for(const piece of raw.split(';')){
       const m=/^([A-Z]+)=([^=;]+)$/i.exec(piece.trim());
       if(!m)throw Error('Each rule part needs NAME=value.');
       const key=m[1].toUpperCase();
       if(parts.has(key))return key+' appears more than once.';
       parts.set(key,m[2].toUpperCase());
     }
     if(parts.has('COUNT')&&parts.has('UNTIL'))return 'COUNT and UNTIL cannot appear together.';
     if(!parts.has('UNTIL')){
       if(!parts.has('COUNT'))return 'No UNTIL or COUNT supplied; this RRULE has no end bound.';
       if(!/^\d+$/.test(parts.get('COUNT'))||BigInt(parts.get('COUNT'))<1n||BigInt(parts.get('COUNT'))>2147483647n)
         return 'COUNT must be an integer from 1 to 2147483647.';
       return 'COUNT is present; no UNTIL needs a type check.';
     }
     try{
       if(type==='DATE')date(parts.get('UNTIL'),'UNTIL');
       else stamp(parts.get('UNTIL'),'UNTIL',type!=='FLOATING');
     }catch(error){return 'For '+type+' DTSTART: '+error.message;}
     return 'UNTIL has the expected '+(type==='TZID'?'UTC':type)+' form. Recurrence dates were not evaluated.';
   },
   expected:'For TZID DTSTART: UNTIL needs YYYYMMDDTHHMMSSZ (UTC).'},
  {id:'ical-vtodo-until-kind-batch-review',title:'VTODO recurrence end type batch check',zh:'VTODO 重复任务截止类型批量核对',
   desc:'Open an iCalendar task export locally and find RRULE UNTIL values that disagree with each master task’s DTSTART type. Report source line positions without task contents.',
   zhDesc:'本地打开 iCalendar 任务导出，逐个核对主任务 RRULE 的 UNTIL 是否与 DTSTART 类型一致。报告源行位置，不含任务内容。',
   evidence:[ical+'#section-3.3.10','https://github.com/tasks/tasks/discussions/4916#discussioncomment-20170678'],
   fields:[field('tasks','UTF-8 calendar with VTODO tasks, or one standalone VTODO',taskUntilIcs(false),'area')],
   cleanFixture:taskUntilIcs(true),
   validateTextFile(text){if(icsText(text).length>100000)throw Error('Use at most 100,000 editor characters. The existing input was kept.');},
   isFictionalRun({tasks}){return [taskUntilIcs(false),taskUntilIcs(true)].includes(icsText(tasks).trim());},
   run({tasks}){
    const r=taskUntilReview(tasks);
    return ['VTODO components: '+r.total+'. UNTIL forms checked: '+r.compared+'. Without UNTIL: '+r.noBound+'. Overrides skipped: '+r.skipped+'.',
     'Findings: '+r.findings.length+'.',
     ...r.findings.slice(0,80).map(([start,,line,code])=>'Task at line '+start+', RRULE at line '+line+': '+taskUntilLabels[code]+'.'),
     ...(r.findings.length>80?['First 80 findings shown; download the CSV for all positions.']:[]),
     'No occurrences expanded, dates converted, or task data sent. This is not a full iCalendar validator.'].join('\n');
   },
   reviewCsv({tasks}){return ['task_start_line,dtstart_line,rrule_line,issue_code',...taskUntilReview(tasks).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'VTODO components: 2. UNTIL forms checked: 2. Without UNTIL: 0. Overrides skipped: 0.\nFindings: 1.\nTask at line 4, RRULE at line 8: UTC or TZID DTSTART requires a UTC date-time for UNTIL.\nNo occurrences expanded, dates converted, or task data sent. This is not a full iCalendar validator.'},
  {id:'ical-exdate-start-kind-review',title:'iCalendar EXDATE and DTSTART type check',zh:'iCalendar EXDATE 例外日期类型核对',
   desc:'Open one calendar event locally and check whether EXDATE values use the same DATE or DATE-TIME kind as DTSTART. Flag different time forms for review, without calculating any occurrences.',
   zhDesc:'本地检查一条日历事件的 EXDATE 和 DTSTART 日期类型。不同时间形式单独提示复核，不展开重复、不推算取消实例。',
   evidence:[ical+'#section-3.8.5.1','https://github.com/nextcloud/server/issues/44600','https://github.com/SimpleMobileTools/Simple-Calendar/issues/1983','https://github.com/tutao/tutanota/issues/5318'],
   fields:[field('event','One exported calendar event or standalone VEVENT',exdateFixture(false),'area')],
   cleanFixture:exdateFixture(true),
   validateTextFile(text){if(icsText(text).length>100000)throw Error('Use at most 100,000 editor characters. The existing input was kept.');},
   isFictionalRun({event}){return [exdateFixture(false),exdateFixture(true)].some(s=>icsText(event).trim()===s);},
   run({event}){
     const a=exdateReview(event);
     return ['DTSTART form: '+a.form+'.',
       'EXDATE properties: '+a.properties+'; values with readable parameters: '+a.values+'.',
       a.properties?'Findings: '+a.findings.length+'.':'No EXDATE was supplied; no exclusions checked.',
       ...a.findings.slice(0,80).map(([line,value,issue])=>'Line '+line+(value===null?'':', value '+value)+': '+exdateIssues[issue]+'.'),
       ...(a.findings.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
       'Type check only. Recurrence dates, actual cancellations and time-zone equivalence were not calculated.'].join('\n');
   },
   reviewCsv({event}){
    return ['property_start_line,value_position,issue',...exdateReview(event).findings.map(x=>x.join(','))].join('\r\n')+'\r\n';
   },
   expected:'DTSTART form: TZID.\nEXDATE properties: 3; values with readable parameters: 4.\nFindings: 3.\nLine 10, value 1: DATE versus DATE-TIME differs from DTSTART.\nLine 10, value 2: DATE versus DATE-TIME differs from DTSTART.\nLine 11, value 1: value does not match its declared DATE or DATE-TIME syntax.\nType check only. Recurrence dates, actual cancellations and time-zone equivalence were not calculated.'},
  {id:'itip-event-revision-order',title:'iTIP organizer revision order',zh:'iTIP 日历事件修订先后',
   desc:'Compare two organizer versions of the same iTIP event or same recurrence instance. Use SEQUENCE first, then UTC DTSTAMP as a tie-breaker. Manually verify the same UID and RECURRENCE-ID; this does not authenticate the organizer or handle updates.',
   zhDesc:'对同一 UID 及 RECURRENCE-ID 的两个组织者版本，先比较 SEQUENCE，同号再比 UTC DTSTAMP。不核实身份、不更新日历。',
   evidence:['https://www.rfc-editor.org/rfc/rfc5546.html#section-2.1.5'],
   fields:[field('seqA','Version A SEQUENCE (0 if omitted)','5'),field('stampA','Version A UTC DTSTAMP','20261201T150000Z'),
     field('seqB','Version B SEQUENCE (0 if omitted)','4'),field('stampB','Version B UTC DTSTAMP','20261202T150000Z')],
   quickDemos:{"tie": {"seqA": "0", "stampA": "20270102T120000Z", "seqB": "0", "stampB": "20270101T120000Z"}, "higher": {"seqA": "0", "stampA": "20270102T120000Z", "seqB": "1", "stampB": "20270101T120000Z"}},
   isFictionalRun(input){return Object.values(this.quickDemos).some(x=>Object.keys(x).every(k=>String(input[k]??'').trim()===x[k]));},
   run({seqA,stampA,seqB,stampB}){
     function seq(raw,label){
       const s=String(raw??'').trim();
       if(!/^\d{1,10}$/.test(s)||+s>2147483647)throw Error(label+' needs an integer from 0 to 2147483647.');
       return +s;
     }
     const a=seq(seqA,'Version A SEQUENCE'),b=seq(seqB,'Version B SEQUENCE');
     const x=stamp(stampA,'Version A DTSTAMP',true),y=stamp(stampB,'Version B DTSTAMP',true);
     if(a!==b)return 'Version '+(a>b?'A':'B')+' sorts later by higher SEQUENCE; DTSTAMP is not the tie-breaker here.';
     return x===y?'The sequencing fields tie; there is no later revision by these fields.':
       'Version '+(x>y?'A':'B')+' sorts later by newer DTSTAMP at the same SEQUENCE.';
   },
   expected:'Version A sorts later by higher SEQUENCE; DTSTAMP is not the tie-breaker here.'}
];
})();
