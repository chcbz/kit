'use strict';
(()=>{
  // Keep the existing booklet calculator as the only source of imposition logic.
  function proofRows(input,shown,run){
    if(String(input.sheet).trim()===''||Number(input.sheet)!==0)throw Error('Run a full proof list (sheet 0) first.');
    const current=run(input);
    if(!shown||current!==shown)throw Error('Inputs changed. Run the full list again.');
    const lines=current.split('\n'),head='Sheet\tOutside left\tOutside right\tInside left\tInside right';
    const rows=lines.slice(3,-1);
    if(lines[2]!==head||rows.length!==Number(input.pages)/4||!rows.every(r=>/^\d+(?:\t\d+){4}$/.test(r)))throw Error('Unexpected proof list format. Use the text result instead.');
    return rows;
  }
  function proofCsv(input,shown,run){
    return '\uFEFFsheet_from_outside,outside_left_page,outside_right_page,inside_left_page,inside_right_page,manual_proof_notes\r\n'+
      proofRows(input,shown,run).map(r=>r.replace(/\t/g,',')+',\r\n').join('');
  }
  function planTsv(input,shown,run){
    const rows=proofRows(input,shown,run).flatMap(r=>{
      const [sheet,ol,or,il,ir]=r.split('\t');
      return [[sheet,'front',ol,or],[sheet,'back',il,ir]].map(row=>row.join('\t'));
    });
    return ['sheet\tside\tleft\tright',...rows,''].join('\r\n');
  }
  proofCsv.planTsv=planTsv;
  if(typeof module!=='undefined')module.exports=proofCsv;
  if(typeof document==='undefined')return;
  const el=id=>document.getElementById(id),tool=globalThis.KitPack?.find(t=>t.id==='booklet-sheet-pairs');
  const button=el('booklet-proof-csv'),plan=el('booklet-plan-tsv'),form=el('tool-form'),output=el('tool-output'),result=el('tool-result');
  if(!button||!tool)return;
  const values=()=>({pages:el('f-pages').value,sheet:el('f-sheet').value});
  const hide=()=>{button.hidden=true;if(plan)plan.hidden=true;};
  // Defer script is registered after the normal tool runner has installed its handlers.
  form.addEventListener('input',hide);
  el('tool-example').addEventListener('click',hide);
  form.addEventListener('submit',()=>{
    hide();if(result.hidden)return;
    try{proofRows(values(),output.value,tool.run);button.hidden=false;if(plan)plan.hidden=false;}catch{}
  });
  function download(control,tsv){
    if(result.hidden||control.hidden)return;
    try{
      const input=values(),data=(tsv?planTsv:proofCsv)(input,output.value,tool.run);
      const href=URL.createObjectURL(new Blob([data],{type:tsv?'text/tab-separated-values;charset=utf-8':'text/csv;charset=utf-8'}));
      const link=document.createElement('a');link.href=href;link.download=(tsv?'booklet-side-plan-':'booklet-proof-')+Number(input.pages)+'-pages.'+(tsv?'tsv':'csv');
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);
      el('tool-status').textContent=tsv?'Plan TSV download requested. Review the labels against the job ticket before comparing.':
        'Proof CSV download requested. Use the blank notes column after checking a folded proof.';
    }catch(e){hide();el('tool-status').textContent=e.message;}
  }
  button.addEventListener('click',()=>download(button,false));
  plan?.addEventListener('click',()=>download(plan,true));
})();
