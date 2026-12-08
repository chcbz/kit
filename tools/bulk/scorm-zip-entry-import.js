'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const pick=el('scorm-zip-file'),entries=el('f-entries'),status=el('scorm-zip-status'),run=el('tool-run');
 const tool=globalThis.KitPack?.find(t=>t.id===(pick?.dataset.tool||'scorm-zip-root-manifest-check'));
 if(!pick||!entries||!status||!run||!tool)return;
 const launch=tool.id==='scorm-zip-root-manifest-check'?el('f-launch'):null;
 const reuse=el('scorm-zip-reuse');
 let launchIsExample=Boolean(launch?.value);
 launch?.addEventListener('input',()=>{launchIsExample=false;});
 let revision=0,reading=false,held=false,pausedDemos=[];
 const finish=()=>{if(reading){reading=false;run.disabled=held;for(const button of pausedDemos)button.disabled=false;pausedDemos=[];}};
 const invalidate=()=>{
  revision++;
  if(held){held=false;reuse.hidden=true;run.disabled=false;}
  finish();status.textContent='';
 };
 if(launch)pick.closest('main')?.addEventListener('kit:example-loaded',()=>{launchIsExample=true;invalidate();});
 reuse?.addEventListener('click',()=>{
  if(!held)return;
  invalidate();status.textContent='Using the previous entry names, not the failed ZIP. Select Run to review them.';
  run.focus();
 });
 entries.addEventListener('input',invalidate);
 for(const id of ['tool-example','tool-clear-example'])el(id)?.addEventListener('click',invalidate);
 pick.addEventListener('change',async()=>{
  const file=pick.files?.[0];if(!file)return;
  pick.value='';
  // Hide results for the previous ZIP as soon as a replacement is selected. Keep the input draft on failure.
  entries.dispatchEvent(new Event('input',{bubbles:true}));
  const current=++revision;
  if(!reading){
   pausedDemos=[...document.querySelectorAll('[data-kit-demo="wrappedZip"],[data-kit-demo="rootZip"],[data-kit-demo="caseZip"]')].filter(button=>!button.disabled);
   for(const button of pausedDemos)button.disabled=true;
  }
  reading=true;run.disabled=true;status.textContent='Reading ZIP names locally…';
  try{
   const names=await tool.readZip(file,()=>current!==revision);
   if(current!==revision)return;
   if(typeof tool.validateZipNames==='function')tool.validateZipNames(names);
   else tool.run({entries:names,launch:''});
   const toClear=tool.fixtureFieldsToClear?.(names,el('f-document')?.value,el('f-refs')?.value)||[];
   for(const key of toClear)el('f-'+key).value='';
   const clearLaunch=launch?.value&&launchIsExample&&!tool.isFictionalRun({entries:names});
   if(clearLaunch){launch.value='';launchIsExample=false;}
   entries.value=names;entries.dispatchEvent(new Event('input',{bubbles:true}));
   status.textContent='ZIP entry names loaded locally. '+(tool.validateZipNames?
    (toClear.length?'Example inputs cleared. ':'')+'Supply the original HTML path and references before running.':
    clearLaunch?'Example launch path cleared. Select Run for a root-only check, or enter the actual launch path.':
    launch?.value&&!launchIsExample?'Your entered launch path was kept. Confirm it applies to this ZIP, then select Run.':
    'Review the optional launch path, then select Run.');
  }catch(error){if(current===revision){
   held=Boolean(reuse);
   if(held)reuse.hidden=!entries.value.trim();
   status.textContent=error.message+' Existing entry names were kept.'+(held?' Open another ZIP, or edit the entry names to continue.':'');
  }}
  finally{if(current===revision)finish();}
 });
 pick.disabled=false;
})();
