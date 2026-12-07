'use strict';
(()=>{
 const el=id=>document.getElementById(id),button=el('manifest-exceptions-download');
 const tool=globalThis.KitPack?.find(t=>t.id==='delivery-hash-compare');
 const result=el('tool-result'),output=el('tool-output'),summary=el('manifest-review-summary');
 if(!tool?.exceptionsCsv||!button||!result||!output||!summary)return;
 const hints=document.createElement('section');
 hints.id='manifest-path-hints';hints.hidden=true;
 const copies=document.createElement('section'),copyLabel=document.createElement('h2'),copyStatus=document.createElement('p'),
  copyHelp=document.createElement('p'),copyButton=document.createElement('button');
 copies.id='manifest-copy-counts';copies.hidden=true;
 copyLabel.textContent='Listed checksum copy counts, ignoring paths';
 copyStatus.id='manifest-copy-status';
 copyHelp.className='muted';
 copyHelp.textContent='Separate from the exact path check. The CSV shows rows belonging to each changed checksum group and the receiver-minus-sender count, without file names or digests. It does not say which copy is missing. No files were rehashed.';
 copyButton.type='button';copyButton.textContent='Download copy-count findings CSV';
 copies.append(copyLabel,copyStatus,copyHelp,copyButton);
 summary.after(hints,copies);
 const inputs=()=>({src:el('f-src').value,dst:el('f-dst').value});
 const resetHints=()=>{hints.hidden=true;hints.replaceChildren();copies.hidden=true;copyStatus.textContent='';};
 for(const key of ['src','dst'])el('f-'+key).addEventListener('input',resetHints);
 el('tool-example').addEventListener('click',resetHints);
 el('tool-form').addEventListener('submit',()=>{
  resetHints();
  if(result.hidden)return;
  const counts={MATCH:0,CHANGED:0,MISSING:0,EXTRA:0};
  for(const row of output.value.split('\n'))counts[row.slice(0,row.indexOf(' '))]++;
  const {CHANGED:changed,MISSING:missing,EXTRA:extra}=counts;
  summary.textContent=changed+missing+extra
   ? `${changed} changed · ${missing} missing · ${extra} extra`
   : 'Both lists match. The exceptions CSV contains only the header.';
  if(tool.digestCopyCounts&&tool.digestCopyCsv){
   const counts=tool.digestCopyCounts(inputs());
   copyStatus.textContent=counts.findings.length
    ? `${counts.findings.length} checksum ${counts.findings.length===1?'group differs':'groups differ'} · ${counts.missing} fewer listed ${counts.missing===1?'copy':'copies'} · ${counts.extra} more listed ${counts.extra===1?'copy':'copies'}.`
    : 'All listed checksum copy counts match. This does not verify paths or the original files.';
   copies.hidden=false;
  }
  if(!missing||!extra||!tool.pathReviewHints)return;
  const pairs=tool.pathReviewHints(inputs());
  if(!pairs.length)return;
  const title=document.createElement('h2'),note=document.createElement('p'),list=document.createElement('ul');
  title.textContent='Same listed checksum, different paths';
  note.textContent=`Showing ${Math.min(5,pairs.length)} of ${pairs.length} unambiguous checksum pair(s). Check folder roots, copies or renames before requesting a resend. These remain missing and extra in the report; no physical files were checked.`;
  for(const pair of pairs.slice(0,5)){
   const row=document.createElement('li');row.style.overflowWrap='anywhere';
   row.textContent=`Sender row ${pair.senderRow} ${JSON.stringify(pair.sender)} ↔ receiver row ${pair.receiverRow} ${JSON.stringify(pair.receiver)}`;
   list.append(row);
  }
  hints.append(title,note,list);hints.hidden=false;
 });
 button.hidden=false;
 copyButton.addEventListener('click',()=>{
  if(result.hidden||copies.hidden||!output.value)return;
  try{
   const report=tool.digestCopyCsv(inputs());
   const url=URL.createObjectURL(new Blob([report],{type:'text/csv;charset=utf-8'}));
   const anchor=document.createElement('a');anchor.href=url;anchor.download='delivery-manifest-copy-counts.csv';
   document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   el('tool-status').textContent='Copy-count CSV download requested. Your file stays on this device.';
  }catch{el('tool-status').textContent='Could not export the copy counts. Check the manifests and run again.';}
 });
 button.addEventListener('click',()=>{
  if(result.hidden||!output.value)return;
  try{
   const report=tool.exceptionsCsv(inputs());
   const url=URL.createObjectURL(new Blob([report],{type:'text/csv;charset=utf-8'}));
   const anchor=document.createElement('a');anchor.href=url;anchor.download='delivery-manifest-exceptions.csv';
   document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   el('tool-status').textContent='Exceptions CSV download requested. Your file stays on this device.';
  }catch{el('tool-status').textContent='Could not export the exceptions. Check the manifests and run again.';}
 });
})();
