'use strict';
const el=id=>document.getElementById(id);
let last=null, current=null, turn=0;
function clear(){current=null;el('results').hidden=true;el('error').textContent='';el('rows').replaceChildren();}
function run(source, label, countUse=false, fileEncoding=''){
  clear();last={source,label,fileEncoding};
  try{
    const result=CaptionPreflight.check(source,Number(el('chars').value),Number(el('speed').value),fileEncoding);current=result;
    el('title').textContent=label;el('summary').textContent=result.count+' cues checked · '+result.rows.length+' findings · '+result.chars+' characters/line · '+result.speed+' CPS';
    el('encoding').textContent=fileEncoding ? 'Source bytes: '+fileEncoding+'. '+(fileEncoding.startsWith('UTF-16')?'Read locally for QA only. This does not convert your SRT to UTF-8. Confirm your delivery encoding.':'') : 'Text input: original file encoding is not inspected.';
    const frag=document.createDocumentFragment();
    for(const v of result.rows.slice(0,80)){
      const tr=document.createElement('tr');for(const text of [v.block+' / '+v.id,v.at,v.rule,v.note]){const cell=document.createElement('td');cell.textContent=text;tr.append(cell);}frag.append(tr);
    }
    el('rows').append(frag);el('grid').hidden=!result.rows.length;
    el('cap').textContent=result.rows.length>80?'Showing the first 80 findings. The CSV includes all findings.':result.rows.length?'The CSV includes all findings and your selected limits.':'No findings in the checks performed. Content and sync were not reviewed.';
    el('results').hidden=false;
    if(countUse && source!==CaptionPreflight.encodingSample && source!==CaptionPreflight.sample) window.kitUsed?.('caption-preflight');
  }catch(e){clear();el('error').textContent=e.message;}
}
el('demo').onclick=()=>{turn++;run(CaptionPreflight.sample,'Example results');};
el('run').onclick=()=>{turn++;run(el('paste').value,'Pasted SRT',true);};
const pasteHint=el('paste-size')?.textContent;
function updatePasteBudget(){
  const meter=el('paste-size');
  if(!meter)return;
  const text=el('paste').value,limit=CaptionPreflight.MAX_BYTES;
  if(!text){meter.textContent=pasteHint;return;}
  // Avoid allocating another full copy for a paste that cannot fit even as ASCII.
  const bytes=text.length>limit?null:new TextEncoder().encode(text).byteLength;
  meter.textContent=bytes===null||bytes>limit
    ?'Over 512 KiB in UTF-8. Split between complete cues before checking. No partial check will run.'
    :bytes.toLocaleString('en-US')+' / 524,288 UTF-8 bytes of pasted text.';
}
el('paste').oninput=()=>{turn++;last=null;clear();updatePasteBudget();};
for(const id of ['chars','speed'])el(id).oninput=()=>{if(last)run(last.source,last.label,false,last.fileEncoding);};
el('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;const id=++turn;last=null;clear();e.target.value='';
  try{
    if(file.size>CaptionPreflight.MAX_BYTES) throw Error('File is too large. Split it into batches of up to 512 KiB.');
    const bytes=await file.arrayBuffer();if(id!==turn)return;
    const {text,encoding}=CaptionPreflight.readFileBytes(bytes);
    run(text,'File: '+file.name,true,encoding);
  }catch(err){if(id===turn){clear();el('error').textContent=err.message;}}
};
el('download').onclick=()=>{if(!current)return;const u=URL.createObjectURL(new Blob([CaptionPreflight.report(current)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='caption-preflight-qa.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);};
