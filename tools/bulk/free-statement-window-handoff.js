(() => {
'use strict';
const header='start_date\tend_date\topening_balance\tclosing_balance';
const fixture=header+'\n2026-02-01\t2026-02-28\t101.00\t105.00\n2026-01-01\t2026-01-31\t95.00\t100.00\n2026-03-02\t2026-03-31\t105.00\t115.00';
const repairedFixture=fixture.replace('101.00','100.00').replace('2026-03-02','2026-03-01');
const overlapFixture=repairedFixture.replace('2026-02-28','2026-03-01');
const demo=(rows)=>({start:'2026-01-01',finish:'2026-03-31',rows});
const quickDemos={gapAndMismatch:demo(fixture),alignedPeriods:demo(repairedFixture),cutoverOverlap:demo(overlapFixture)};
const end='Use printed periods and independently stated balances for one account and currency. This does not verify transactions or repair a ledger.';
const day=86400000;
function date(value,label){
  if(!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value))throw Error(label+': use YYYY-MM-DD.');
  const t=Date.parse(value+'T00:00:00Z');
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==value)throw Error(label+': invalid calendar date.');
  return t/day;
}
const iso=n=>new Date(n*day).toISOString().slice(0,10);
function amount(value,label){
  if(value===''||value==='-')return null;
  const match=/^(-?)([0-9]{1,18})(?:\.([0-9]{1,8}))?$/.exec(value);
  if(!match)throw Error(label+': use a signed decimal with no grouping, or - if not supplied.');
  const n=BigInt(match[2]+(match[3]||'').padEnd(8,'0'));
  return match[1]? -n : n;
}
function inventory(text){
  if(typeof text!=='string'||text.length>100000)throw Error('Use a TSV up to 100,000 characters.');
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/);
  if(lines.shift()!==header)throw Error('Use the exact four-column TSV headings from the template.');
  const rows=[];
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    const pos=i+2,label='Line '+pos,cells=line.split('\t').map(x=>x.trim());
    if(cells.length!==4||rows.length===500)throw Error(label+': use four tab-separated cells and at most 500 statement periods.');
    const start=date(cells[0],label+' start'),finish=date(cells[1],label+' end');
    if(start>finish)throw Error(label+': the period starts after it ends.');
    rows.push({pos,start,finish,open:amount(cells[2],label+' opening balance'),close:amount(cells[3],label+' closing balance')});
  }
  if(!rows.length)throw Error('Add at least one statement period.');
  return rows;
}
const signature=rows=>inventory(rows).map(r=>[r.start,r.finish,r.open,r.close].join(':')).sort().join('|');
const demos=new Set(Object.values(quickDemos).map(({rows})=>signature(rows)));
function review({start,finish,rows}){
  const first=date(start.trim(),'Expected start'),last=date(finish.trim(),'Expected end');
  if(first>last)throw Error('Expected start must not follow expected end.');
  const periods=inventory(rows).sort((a,b)=>a.start-b.start||b.finish-a.finish||a.pos-b.pos),issues=[];
  let edge=null,overlap=false,adjacent=0,compared=0;
  const add=(a,b,code,message)=>issues.push([a?.pos??'',b?.pos??'',code,message]);
  const missing=(a,b,from,to)=>add(a,b,'uncovered_dates','Uncovered dates: '+iso(from)+' to '+iso(to)+' (inclusive).');
  for(const p of periods){
    if(p.start<first||p.finish>last)throw Error('Line '+p.pos+' crosses or lies outside the expected dates. Select a review window that contains the whole printed period; do not trim the dates and reuse the balances.');
    if(!edge){
      if(p.start>first)missing(null,p,first,p.start-1);
    }else if(p.start<=edge.finish){
      overlap=true;
      const lastShared=Math.min(edge.finish,p.finish);
      const dates=iso(p.start)+(lastShared===p.start?'':' to '+iso(lastShared));
      const days=lastShared-p.start+1;
      add(edge,p,'overlapping_periods','Periods overlap on lines '+edge.pos+' and '+p.pos+': '+dates+' ('+days+' shared '+(days===1?'day':'days')+').');
    }else if(p.start>edge.finish+1)missing(edge,p,edge.finish+1,p.start-1);
    if(!edge||p.finish>edge.finish)edge=p;
  }
  if(edge.finish<last)missing(edge,null,edge.finish+1,last);
  if(!overlap){
    for(let i=1;i<periods.length;i++){
      const a=periods[i-1],b=periods[i];
      if(a.finish+1!==b.start)continue;
      adjacent++;
      if(a.close===null||b.open===null)add(a,b,'balance_not_supplied','Lines '+a.pos+' → '+b.pos+': balance not supplied; bridge not checked.');
      else{
        compared++;
        if(a.close!==b.open)add(a,b,'bridge_balance_mismatch','Lines '+a.pos+' → '+b.pos+': closing and next opening balances differ.');
      }
    }
  }
  return {count:periods.length,issues,overlap,adjacent,compared};
}
globalThis.KitPack=[{
  id:'bank-statement-period-bridge-check',title:'Bank statement period coverage and balance bridge',zh:'银行对账单日期覆盖与跨期余额衔接核对',
  desc:'Check an inventory of complete bank statements for missing or overlapping days. Compare the prior closing and next opening balance only across consecutive, non-overlapping periods.',
  zhDesc:'用完整对账单的起止日期找漏天与重叠，仅对连续且无重叠的统计期核对上期末余额和下期初余额。',
  evidence:['https://github.com/bigcapitalhq/bigcapital/issues/1606','https://github.com/Ralphovi/autobook/issues/109','https://www.freelancer.com/api/projects/0.1/projects/40851677/?full_description=true'],
  fields:[['start','Expected first covered day','2026-01-01','text'],['finish','Expected last covered day','2026-03-31','text'],['rows','Printed periods and balances TSV',fixture,'area']],
  fixture,repairedFixture,quickDemos,discardPriorOnFile:true,
  validateTsvFile(key,text){if(key==='rows')inventory(text);},
  isFictionalRun({rows}){try{return demos.has(signature(rows));}catch{return false;}},
  run(input){
    const r=review(input);
    return ['Statement periods: '+r.count+'. Findings: '+r.issues.length+'.',
      r.overlap?'Balance comparison skipped: at least two supplied periods overlap.':
        !r.adjacent?'Balance comparison not checked: no consecutive statement periods.':
        'Balance bridges compared: '+r.compared+' of '+r.adjacent+' consecutive borders.',
      ...r.issues.slice(0,80).map(x=>x[3]),
      ...(r.issues.length>80?['Showing 80 findings. Download all line references and issue codes.']:[]),end].join('\n');
  },
  reviewCsv(input){return 'from_line,to_line,issue\r\n'+review(input).issues.map(([a,b,k])=>[a,b,k].join(',')+'\r\n').join('');},
  expected:'Statement periods: 3. Findings: 2.\nBalance bridges compared: 1 of 1 consecutive borders.\nUncovered dates: 2026-03-01 to 2026-03-01 (inclusive).\nLines 3 → 2: closing and next opening balances differ.\n'+end
}];
})();
