(() => {
'use strict';
const header='record_key\tiso_date';
const approved=[header,'synthetic-01\t2026-11-03','synthetic-02\t2026-11-04','synthetic-03\t2026-11-13','synthetic-04\t2026-11-14','synthetic-05\t2026-11-15'].join('\n');
const observed=[header,'synthetic-03\t2026-11-13','synthetic-01\t2026-03-11','synthetic-02\t2026-04-11','synthetic-05\t2026-11-16','synthetic-06\t2026-11-17'].join('\n');
const samples={approved,observed};
const label={approved:'Approved',observed:'Observed'};
const clean=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
function iso(s){
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
 if(!m||+m[1]<1)return false;
 const year=+m[1],month=+m[2],day=+m[3],leap=year%4===0&&(year%100!==0||year%400===0);
 return month>=1&&month<=12&&day>=1&&day<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
}
function parse(raw,source){
 const normalized=clean(raw);
 if(normalized.length>160000)throw Error(source+': limit each TSV to 160,000 characters.');
 const lines=normalized.split('\n');
 if(lines[0]!==header||lines.length<2||lines.length>1001)throw Error(source+': use the exact two-column header and 1–1,000 data rows.');
 const map=new Map();
 for(let i=1;i<lines.length;i++){
  const [key,date,extra]=lines[i].split('\t'),at=source+' line '+(i+1);
  if(extra!==undefined||!key||key.length>512||key.trim()!==key||/[\x00-\x1f\x7f]/.test(key)||!iso(date??''))
   throw Error(at+': provide an exact record key and a real YYYY-MM-DD date.');
  if(map.has(key))throw Error(at+': duplicate record key; first seen on line '+map.get(key).line+'.');
  map.set(key,{line:i+1,date});
 }
 return map;
}
const swapped=date=>date.slice(0,5)+date.slice(8,10)+'-'+date.slice(5,7);
function run(input){
 const left=parse(input.approved,'Approved'),right=parse(input.observed,'Observed'),findings=[];
 let equal=0,swap=0,other=0,missing=0,extra=0;
 for(const [key,row] of left){
  const target=right.get(key);
  if(!target){missing++;findings.push('Approved line '+row.line+': MISSING_OBSERVED.');continue;}
  if(row.date===target.date){equal++;continue;}
  const reversal=swapped(row.date)===target.date;
  if(reversal)swap++;else other++;
  findings.push('Approved line '+row.line+' / observed line '+target.line+': '+(reversal?'DAY_MONTH_REVERSED':'OTHER_DATE_CHANGE')+'.');
 }
 for(const [key,row] of right)if(!left.has(key)){extra++;findings.push('Observed line '+row.line+': EXTRA_OBSERVED.');}
 return [`Equal: ${equal}; exact day/month reversals: ${swap}; other date changes: ${other}; missing: ${missing}; extra: ${extra}.`,
  ...findings,
  'Saved rows only. Check that both exports cover the same import, date field and key scope. A reversal pattern does not prove the cause.'].join('\n');
}
globalThis.KitPack=[{
 id:'csv-import-iso-date-readback-review',
 title:'CSV import date readback: approved ISO dates vs saved results',
 zh:'CSV 导入日期回读：批准的 ISO 日期与导入结果核对',
 desc:'Compare independently approved dates with a saved import export by exact record key. Separate day/month reversals, other changes, and missing rows without exposing IDs or dates.',
 zhDesc:'按精确键离线核对批准日期与导入后导出；区分日月互换、其他变化和缺行，报告不含键值或日期。',
 evidence:['https://github.com/Expensify/App/issues/107327','https://github.com/MonetenApp/Moneten/issues/509',
  'https://github.com/gristlabs/grist-core/issues/2798'],
 fields:[['approved','Approved record keys and ISO dates',approved,'area'],['observed','Saved result keys and ISO dates',observed,'area']],
 validateTsvFile(key,raw){parse(raw,label[key]);},
 isFictionalRun:input=>Object.entries(samples).some(([k,v])=>clean(input[k])===v),
 run,
 expected:'Equal: 1; exact day/month reversals: 2; other date changes: 1; missing: 1; extra: 1.\nApproved line 2 / observed line 3: DAY_MONTH_REVERSED.\nApproved line 3 / observed line 4: DAY_MONTH_REVERSED.\nApproved line 5: MISSING_OBSERVED.\nApproved line 6 / observed line 5: OTHER_DATE_CHANGE.\nObserved line 6: EXTRA_OBSERVED.\nSaved rows only. Check that both exports cover the same import, date field and key scope. A reversal pattern does not prove the cause.',
}];
})();
