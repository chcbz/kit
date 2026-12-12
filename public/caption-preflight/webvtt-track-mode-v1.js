'use strict';
(() => {
 const button=document.querySelector('#track-mode-check');
 const status=document.querySelector('#track-mode-result');
 const fixture=document.querySelector('#track-mode-fixture');
 if(!button||!status||!fixture||!('HTMLTrackElement' in window))return;
 const initial='Attach the disabled sample';
 const states=['not loaded','loading','loaded','load error'];
 let track=null,busy=false;
 button.hidden=false;
 button.addEventListener('click',()=>{
  if(busy)return;
  if(!track){
   const video=document.createElement('video');
   track=document.createElement('track');
   track.kind='captions';
   track.srclang='en';
   track.src='/caption-preflight/captions-example.vtt';
   video.append(track);
   track.track.mode='disabled';
   fixture.append(video);
   status.textContent='Disabled mode: '+states[track.readyState]+'; '+(track.track.cues===null?'cue list unavailable.':'cue list available.');
   button.textContent='Switch the sample to hidden mode';
   return;
  }
  const sample=track;
  busy=true;
  button.setAttribute('aria-disabled','true');
  status.textContent='Hidden mode: loading the sample…';
  function finish(message){
   clearTimeout(deadline);
   sample.removeEventListener('load',loaded);
   sample.removeEventListener('error',failed);
   fixture.replaceChildren();
   track=null;
   busy=false;
   status.textContent=message;
   button.textContent=initial;
   button.removeAttribute('aria-disabled');
  }
  function loaded(){
   const cues=sample.track.cues;
   const outcome=cues===null?'loaded, but the cue list is unavailable.':'loaded '+cues.length+(cues.length===1?' cue.':' cues.');
   finish('Hidden mode: '+outcome+' This does not show captions on a video.');
  }
  function failed(){finish('Hidden mode: the track request or parse failed. Check the Network response.');}
  const deadline=setTimeout(()=>finish('Hidden mode: no result within 8 seconds. Check the Network response.'),8000);
  sample.addEventListener('load',loaded);
  sample.addEventListener('error',failed);
  sample.track.mode='hidden';
  if(sample.readyState===HTMLTrackElement.LOADED)loaded();
  else if(sample.readyState===HTMLTrackElement.ERROR)failed();
 });
})();
