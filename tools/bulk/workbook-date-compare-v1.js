'use strict';
(() => {
  const get=id=>document.getElementById(id);
  const result=get('tool-result'), capture=get('f-capture'), pin=get('pin-date-system');
  if(!result||!capture||!pin)return;
  const labels=new Map([
    ['explicit-1904','1904 (explicit true)'],
    ['explicit-1900','1900 (explicit false)'],
    ['no-attribute','1900 (flag omitted)'],
    ['no-properties','1900 (workbook properties omitted)']
  ]);
  let baseline=null;
  const pair=get('date-pair'), left=get('date-before'), right=get('date-after'), answer=get('date-pair-answer');
  // Date.UTC is calendar arithmetic here; the spreadsheet supplies no time zone.
  function readSerial(field,code){
    const mac=code==='explicit-1904', text=field.value.trim();
    if(!/^\d{1,7}(?:\.\d{1,12})?$/.test(text))throw Error('Enter a nonnegative serial with a decimal point for time, not a formatted date.');
    const [whole,decimal='0']=text.split('.'), day=Number(whole);
    if(day<(mac?0:1)||day>(mac?2957003:2958465))throw Error('Outside the supported '+(mac?'1904':'1900')+' date range.');
    if(!mac&&day===60)throw Error('Serial 60 is the fictitious 1900-02-29 in the 1900 system. No calendar comparison is possible.');
    const raw=Number('0.'+decimal)*86400, seconds=Math.round(raw);
    if(seconds===86400||Math.abs(seconds-raw)>0.001)throw Error('Use a whole-second time, not a subsecond value or a rounded-up midnight.');
    const start=mac?Date.UTC(1904,0,1):Date.UTC(1899,11,day<60?31:30);
    const ms=start+day*86400000+seconds*1000;
    return {ms,label:new Date(ms).toISOString().slice(0,19).replace('T',' ')};
  }
  function clearPair(){
    if(!pair)return;
    left.value=right.value=answer.textContent='';
  }
  if(pair){
    for(const input of [left,right])input.oninput=()=>{answer.textContent='';};
    get('date-pair-run').onclick=()=>{
      const next=current();
      if(!next||!baseline)return;
      let side='Baseline';
      try{
        const a=readSerial(left,baseline.code);
        side='Current';
        const b=readSerial(right,next.code);
        const diff=(b.ms-a.ms)/1000;
        const days=diff%86400===0;
        const amount=Math.abs(diff)/(days?86400:1);
        const gap=amount.toLocaleString('en-US')+(days?' day':' second')+(amount===1?'':'s');
        const prefix='Baseline: '+a.label+'. Current: '+b.label+'. ';
        answer.textContent=prefix+(!diff?'Same date and time. No adjustment indicated for this pair.':
          'Current is '+gap+
          (diff>0?' later.':' earlier.')+(Math.abs(diff)===1462*86400?' This matches the Excel epoch gap, not proof of its cause.':''));
      }catch(e){answer.textContent=side+': '+e.message;}
    };
  }

  function current(){
    if(result.hidden)return null;
    try{
      const {code,example}=JSON.parse(capture.value);
      return labels.has(code)?{code,description:labels.get(code)+(example?' — example':'')}:null;
    }catch{return null;}
  }
  function refresh(){
    const next=current();
    get('date-comparison').hidden=!next&&!baseline;
    pin.disabled=!next;
    clearPair();
    if(pair)pair.hidden=!next||!baseline;
    pin.textContent=baseline?'Replace baseline with this result':'Keep this date system as baseline';
    get('forget-date-system').hidden=!baseline;
    get('date-baseline').textContent=baseline?'Baseline: '+baseline.description:'';
    let comparison='';
    if(baseline&&next){
      const direction=Number(next.code==='explicit-1904')-Number(baseline.code==='explicit-1904');
      comparison='Current: '+next.description+'. '+(direction?
        'Date system changed. Cells were not checked. If both files store 40729, the current date is 1,462 days '+(direction>0?'later (2015-07-06).':'earlier (2011-07-05).'):
        baseline.code===next.code?'Same date system and declaration state.':'Same 1900 date system, different declaration state.');
    }
    get('date-difference').textContent=comparison;
  }
  function forget(){baseline=null;refresh();}
  pin.onclick=()=>{
    const value=current();
    if(!value)return;
    baseline=value;
    refresh();
    get('date-difference').textContent='Baseline saved for this tab. Open another file and run the check, or choose a different example.';
  };
  get('forget-date-system').onclick=forget;
  new MutationObserver(refresh).observe(result,{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('pagehide',forget);
  refresh();
})();
