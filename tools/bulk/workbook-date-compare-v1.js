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
