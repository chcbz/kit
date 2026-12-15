'use strict';
(()=>{
 const demo='billing_group\tduration_seconds\nA\t600\nA\t600\nA\t600\nB\t1800';
 const taskDemo='billing_group\tduration_seconds\nA\t420\nA\t1320\nA\t2460';
 const boundaryDemo='billing_group\tduration_seconds\nbelow\t5399\nexact\t5400\nabove\t5401';
 const offsetDemo='billing_group\tduration_seconds\nAlpha\t30\nAlpha\t30\nBeta\t29\nBeta\t29';
 const header='Description,Task,Project,Client,User,Start,End,Duration,Duration (decimal),Billable,Break,Tags';
 const csvDemo=[
  header,
  '"Design, draft",,Example A,Demo client,Example user,2026-01-05 09:00:00,2026-01-05 09:10:00,0:10:00,0.1666666667,Yes,No,',
  '"Review\nnext revision",,Example A,Demo client,Example user,2026-01-05 09:30:00,2026-01-05 09:40:00,0:10:00,0.1666666667,Yes,No,',
  'Design,,Example A,Demo client,Example user,2026-01-05 10:00:00,2026-01-05 10:10:00,0:10:00,0.1666666667,Yes,No,',
  'Test,,Example A,Demo client,Example user,2026-01-06 09:00:00,2026-01-06 09:30:00,0:30:00,0.5,Yes,No,',
  'Internal,,Example A,Demo client,Example user,2026-01-05 10:20:00,2026-01-05 10:40:00,0:20:00,0.3333333333,No,No,',
  'Coffee,,Example A,Demo client,Example user,2026-01-05 10:40:00,2026-01-05 10:45:00,0:05:00,0.0833333333,Yes,Yes,'
 ].join('\n');
 const taskCsv=[
  header,
  'Plan,Build page,Example Site,Demo client,Example user,2026-01-05 09:00:00,2026-01-05 09:07:00,0:07:00,0.1166666667,Yes,No,',
  'Draft,Build page,Example Site,Demo client,Example user,2026-01-05 10:00:00,2026-01-05 10:22:00,0:22:00,0.3666666667,Yes,No,',
  'Review,Build page,Example Site,Demo client,Example user,2026-01-06 09:00:00,2026-01-06 09:41:00,0:41:00,0.6833333333,Yes,No,',
  'Export,Package files,Example Site,Demo client,Example user,2026-01-06 10:00:00,2026-01-06 10:16:00,0:16:00,0.2666666667,Yes,No,'
 ].join('\n');
 const mode={up:'Up',down:'Down',nearest:'Nearest (ties up)'};
 const norm=x=>{
  const text=String(x??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  let end=text.length;
  while(end>0&&text.charCodeAt(end-1)===10)end--;
  return text.slice(0,end);
 };
 function csvRecords(s){
  const rows=[];
  let cells=[],value='',quoted=false,closed=false,line=1,first=1;
  const fail=()=>{throw Error('Invalid CSV quoting in the record starting on line '+first+'.');};
  const cell=()=>{cells.push(value);value='';closed=false;};
  const end=()=>{cell();rows.push({cells,line:first});cells=[];if(rows.length>1001)throw Error('Limit the report to 1,000 data records.');};
  for(let i=0;i<s.length;i++){
   const c=s[i];
   if(quoted){
    if(c==='"'&&s[i+1]==='"'){value+='"';i++;}
    else if(c==='"'){quoted=false;closed=true;}
    else{value+=c;if(c==='\n')line++;}
   }else if(c===',')cell();
   else if(c==='\n'){end();first=++line;}
   else if(c==='"'){if(closed||value)fail();quoted=true;}
   else{if(closed)fail();value+=c;}
  }
  if(quoted)fail();
  end();
  return rows;
 }
 function day(stamp){
  if(!/^\d{4}-\d\d-\d\d (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(stamp))return '';
  const date=stamp.slice(0,10),d=new Date(date+'T00:00:00Z');
  return Number.isFinite(+d)&&d.toISOString().slice(0,10)===date?date:'';
 }
 function importCsv(s,scope){
  const [h,...records]=csvRecords(s);
  if(h.cells.length!==12||h.cells.join('\t')!==header.replace(/,/g,'\t')||!records.length)
   throw Error('Choose the Solidtime Detailed Report CSV with its original English header, or the two-column TSV.');
  let breakCount=0,nonbillable=0;
  const entries=[];
  const scopes={day:new Map(),task:new Map(),project:new Map(),description:new Map()};
  for(const {cells,line} of records){
   const [description,task,project,client,,start,end,duration,,billable,isBreak]=cells;
   if(cells.length!==12||!['Yes','No'].includes(billable)||!['Yes','No'].includes(isBreak))
    throw Error('Invalid column count or Billable/Break flag at CSV line '+line+'.');
   if(isBreak==='Yes'){breakCount++;continue;}
   if(billable==='No'){nonbillable++;continue;}
   const date=day(start),clock=/^(\d{1,4}):([0-5]\d):([0-5]\d)$/.exec(duration);
   if(!date||!day(end)||!clock||!project.trim())
    throw Error('CSV line '+line+' needs a project name, a complete start/end and unrounded Duration H:MM:SS.');
   if(scope==='description'&&!description.trim())
    throw Error('CSV line '+line+' has a blank Description. Choose another grouping or assign approved billing groups in TSV.');
   if(scope==='task'&&!task.trim())
    throw Error('CSV line '+line+' has a blank Task. Choose another grouping or assign approved billing groups in TSV.');
   const seconds=+clock[1]*3600 + +clock[2]*60 + +clock[3];
   if(seconds>31622400)throw Error('Duration exceeds the supported limit at CSV line '+line+'.');
   const keys={
    day:JSON.stringify([client,project,date]),
    task:task.trim()?JSON.stringify([client,project,task]):null,
    project:JSON.stringify([client,project]),
    description:description.trim()?JSON.stringify([client,project,description]):null
   };
   for(const [name,key] of Object.entries(keys)){
    // One unassigned entry invalidates the entire alternative, not just that row.
    if(key===null)scopes[name]=null;
    const totals=scopes[name];
    if(totals)totals.set(key,(totals.get(key)||0)+seconds);
   }
   entries.push({key:keys[scope],seconds,line});
  }
  if(!entries.length)throw Error('No billable non-break entries found in the report.');
  return {entries,scopes,source:scope==='description'
   ?'Solidtime Detailed Report: grouped by exact client, project and description across dates in this file.'
   :scope==='task'
   ?'Solidtime Detailed Report: grouped by exact client, project and task across dates in this file.'
   :scope==='project'
   ?'Solidtime Detailed Report: grouped by exact client and project across dates in this file.'
   :'Solidtime Detailed Report: grouped by exact client, project and printed start date.',breakCount,nonbillable};
 }
 function importEntries(s,scope){
  if(!s||s.length>100000||s.includes('\0'))throw Error('Use UTF-8 text with at most 100,000 characters.');
  const lines=s.split('\n');
  if(lines[0]!=='billing_group\tduration_seconds'){
   if(!['day','project','description','task'].includes(scope))throw Error('Choose a Solidtime CSV grouping.');
   return importCsv(s,scope);
  }
  if(lines.length<2||lines.length>1001)throw Error('Use the two-column TSV template with 1–1,000 data rows.');
  const entries=lines.slice(1).map((text,i)=>{
   const [key,seconds,...rest]=text.split('\t');
   if(rest.length||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(key??'')||!/^\d{1,8}$/.test(seconds??'')||Number(seconds)>31622400)
    throw Error('Line '+(i+2)+': enter a short case-sensitive group key and nonnegative whole seconds, at most 31,622,400.');
   return {key,seconds:Number(seconds),line:i+2};
  });
  return {entries};
 }
 function inspect({entries,minutes,direction,csvScope}){
  const s=norm(entries),q=String(minutes??'').trim(),m=String(direction??'').trim();
  if(!/^\d{1,3}$/.test(q)||+q<1||+q>120)throw Error('Enter a whole rounding step from 1 to 120 minutes.');
  if(!Object.hasOwn(mode,m))throw Error('Choose up, down, or nearest.');
  const input=importEntries(s,csvScope||'day');
  const step=Number(q)*60;
  const round=n=>{const r=n%step;return n-r+((m==='up'&&r>0||m==='nearest'&&r*2>=step)?step:0);};
  const groups=new Map(),positions=[];
  for(const {key,seconds,line} of input.entries){
   const row=groups.get(key)||{n:0,raw:0,per:0,line,lines:[]};
   const per=round(seconds);
   row.n++;row.raw+=seconds;row.per+=per;row.lines.push(line);
   positions.push([line,row.line,seconds,per,per-seconds]);
   groups.set(key,row);
  }
  const comparison=input.scopes&&Object.entries(input.scopes).map(([name,totals])=>{
   const value=totals?duration([...totals.values()].reduce((sum,n)=>sum+round(n),0)):'unavailable (blank '+name+')';
   return name+': '+value;
  });
  return {positions,comparison,source:input.source,nonbillable:input.nonbillable,breakCount:input.breakCount,
   rows:[...groups.values()].map(row=>({...row,after:round(row.raw),delta:row.per-round(row.raw)}))};
 }
 const duration=n=>Math.floor(n/60)+'m '+String(n%60).padStart(2,'0')+'s';
 const delta=n=>(n<0?'−':n>0?'+':'')+duration(Math.abs(n));
 function run(input){
  const {rows,source,nonbillable,breakCount,comparison}=inspect(input),total=key=>rows.reduce((s,r)=>s+r[key],0);
  const differing=rows.filter(row=>row.delta!==0);
  const higher=differing.filter(row=>row.delta>0),lower=differing.filter(row=>row.delta<0);
  const unchanged=rows.length-differing.length;
  const limited=rows.length>80;
  const preview=limited?[...differing,...rows.filter(row=>row.delta===0)].slice(0,80):rows;
  const out=[mode[String(input.direction).trim()]+' to '+Number(input.minutes)+' minutes.',
   'Groups: '+rows.length+'; differing: '+differing.length+'.',
   'Raw: '+duration(total('raw'))+'; each entry: '+duration(total('per'))+'; after grouping: '+duration(total('after'))+'.',
   'Each entry minus after grouping: '+delta(total('delta'))+'.'];
  if(comparison)out.push('Grouped totals within each client and project (summed):',
   ...comparison,'Details and CSV: '+(input.csvScope||'day')+' grouping only.');
  if(higher.length&&lower.length){
   const sum=list=>list.reduce((seconds,row)=>seconds+row.delta,0);
   out.push('Offsets across groups: '+higher.length+' higher by a total of '+delta(sum(higher))+
    '; '+lower.length+' lower by a total of '+delta(sum(lower))+'. Review both directions even if the net difference is zero.');
  }
  if(limited)out.push('Showing '+Math.min(differing.length,80)+' of '+differing.length+' differing groups and '+Math.max(80-differing.length,0)+' of '+unchanged+' unchanged groups. Totals and CSV include every group; the CSV is in source order.');
  for(const r of preview)out.push('Group starting on line '+r.line+': '+r.n+(r.n===1?' entry':' entries')+'; raw '+duration(r.raw)+'; each entry '+duration(r.per)+'; after grouping '+duration(r.after)+'; delta '+delta(r.delta)+'.'+
   (r.delta?' Entry lines: '+r.lines.join(', ')+'.':''));
  if(source)out.push(source+' Excluded '+nonbillable+' non-billable and '+breakCount+' break record(s).');
  return [...out,'Use unrounded, billable durations and your agreed groups. No policy, rates, taxes, rounding of timestamps or invoice amounts were inferred.'].join('\n');
 }
 globalThis.KitPack=[{
  id:'billing-time-entry-rounding-scope',title:'Billable time: round each entry or each group?',zh:'计费工时：逐条舍入与分组后舍入核对',
  desc:'Compare per-entry and per-group rounding from a local Solidtime Detailed Report CSV or custom TSV. Find differences by original source line. No file uploads or invoice edits.',
  zhDesc:'本地用同一份未舍入工时清单，比较先逐条舍入和先分组汇总的差额；原表与账单不修改、不上传。',
  evidence:['https://github.com/solidtime-io/solidtime/discussions/1354','https://github.com/solidtime-io/solidtime/issues/861','https://github.com/kimai/kimai/discussions/6351','https://clockify.me/help/track-time-and-expenses/time-rounding'],
  fields:[['entries','Unrounded entries: Solidtime CSV or two-column TSV',demo,'area'],['minutes','Rounding step (whole minutes)','30','text'],['direction','Direction: up, down, or nearest','up','text'],['csvScope','Solidtime CSV grouping','day','text']],
  csvDemo,taskDemo,taskCsv,
  quickDemos:{
   exactBoundary:{entries:boundaryDemo,minutes:'15',direction:'up'},
   offsetGroups:{entries:offsetDemo,minutes:'1',direction:'nearest'},
   threeEntries:{entries:demo,minutes:'30',direction:'up'},
   oneInvoiceLine:{entries:taskDemo,minutes:'15',direction:'up'},
   solidtimeReport:{entries:csvDemo,minutes:'30',direction:'up'},
   solidtimeTaskReport:{entries:taskCsv,minutes:'15',direction:'up',csvScope:'task'}
  },
  maxInputChars:100000,
  discardPriorOnFile:true,
  validateTsvFile(_key,entries){inspect({entries,minutes:30,direction:'up'});},
  isFictionalRun({entries}){return [demo,csvDemo,taskDemo,taskCsv,boundaryDemo,offsetDemo].includes(norm(entries));},
  run,
  detailExportSuffix:'positions',
  detailCsv(input){
   const {positions,source}=inspect(input);
   const key=source?'first_csv_line':'first_tsv_line';
   return ['source_line,'+key+',raw_seconds,per_entry_seconds,per_entry_minus_raw_seconds',
    ...positions.map(row=>row.join(','))].join('\r\n')+'\r\n';
  },
  reviewCsv(input){
   const {rows,source}=inspect(input);
   return [(source?'first_csv_line':'first_tsv_line')+',entries,raw_seconds,per_entry_seconds,after_grouping_seconds,per_entry_minus_grouped_seconds',
    ...rows.map(r=>[r.line,r.n,r.raw,r.per,r.after,r.delta].join(','))].join('\r\n')+'\r\n';
  },
  expected:run({entries:demo,minutes:'30',direction:'up'})
 }];
})();
