(()=>{
  'use strict';
  function time(value){
    const m=/^(\d{2}):([0-5]\d):([0-5]\d)(?:[.,](\d{1,3}))?$/.exec(value.trim());
    return m ? ((Number(m[1])*60+Number(m[2]))*60+Number(m[3]))*1000+
      Number((m[4]||'').padEnd(3,'0')) : NaN;
  }
  const difference=(cue,audio)=>time(audio)-time(cue);
  if(typeof document==='undefined'){module.exports=difference;return;}
  const el=id=>document.getElementById(id);
  const cue=el('pair-cue'),audio=el('pair-audio'),apply=el('pair-apply');
  const message=el('pair-result'),field=el('f-offset');
  function preview(){
    const delta=difference(cue.value,audio.value);
    apply.disabled=!Number.isFinite(delta);
    if(apply.disabled){
      message.textContent=!cue.value.trim()||!audio.value.trim()?'Enter both times to calculate the shift.':
        'Check '+(!Number.isFinite(time(cue.value))?'the subtitle':'the audio')+' time. Use HH:MM:SS,mmm with minutes and seconds below 60.';
    }else{
      message.textContent=delta===0?'0 ms: the times already match.':
        (delta>0?'Delay subtitles by '+delta+' ms (+':'Advance subtitles by '+(-delta)+' ms (')+delta+' ms).';
    }
    return delta;
  }
  for(const input of [cue,audio])input.addEventListener('input',preview);
  apply.addEventListener('click',()=>{
    const delta=preview();
    if(!Number.isFinite(delta))return;
    field.value=String(delta);
    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.focus();
  });
  preview();
})();
