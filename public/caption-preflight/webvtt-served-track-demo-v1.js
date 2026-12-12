'use strict';
(() => {
  const button=document.getElementById('served-track-run');
  const results=document.getElementById('served-track-results');
  const fixtures=document.getElementById('served-track-fixtures');
  if(!fixtures||!('HTMLTrackElement' in window))return;
  const readTrack=url=>new Promise(resolve=>{
    const video=document.createElement('video'),track=document.createElement('track');
    function finish(result){
      clearTimeout(deadline);
      track.removeEventListener('load',loaded);
      track.removeEventListener('error',failed);
      video.remove();
      resolve(result);
    }
    function loaded(){
      const list=track.track.cues;
      if(list==null){finish({state:'loaded; cue count unavailable'});return;}
      const times=Array.from(list,c=>[c.startTime,c.endTime]);
      finish({state:`loaded ${times.length} ${times.length===1?'cue':'cues'}`,times});
    }
    const failed=()=>finish({state:'rejected by the browser'});
    const deadline=setTimeout(()=>finish({state:'no result within 8 seconds'}),8000);
    track.kind='captions';track.srclang='en';track.src=url;
    track.addEventListener('load',loaded);
    track.addEventListener('error',failed);
    video.append(track);
    fixtures.append(video);
    track.track.mode='hidden';
  });
  if(button&&results){
    button.hidden=false;
    button.addEventListener('click',async()=>{
      if(button.getAttribute('aria-disabled')==='true')return;
      button.setAttribute('aria-disabled','true');
      results.textContent='Checking all three responses…';
      try{
        const [vtt,html,renamed]=await Promise.all([
          readTrack('/caption-preflight/captions-example.vtt'),
          readTrack('/caption-preflight/webvtt-for-html-video.html'),
          readTrack('/caption-preflight/renamed-subrip-example.vtt'),
        ]);
        results.textContent=`WebVTT file: ${vtt.state}. HTML page: ${html.state}. Renamed SRT: ${renamed.state}. This is a parser check, not a playback test.`;
      }catch(_){
        results.textContent='This browser could not run the comparison. Check the three responses in your Network panel.';
      }finally{
        button.removeAttribute('aria-disabled');
      }
    });
  }
  const formatButton=document.getElementById('served-format-run');
  const formatResults=document.getElementById('served-format-results');
  if(formatButton&&formatResults){
    formatButton.hidden=false;
    formatButton.addEventListener('click',async()=>{
      if(formatButton.getAttribute('aria-disabled')==='true')return;
      formatButton.setAttribute('aria-disabled','true');
      formatResults.textContent='Checking the fixed response…';
      const url='/caption-preflight/captions-example.vtt?type=srt';
      try{
        const response=await fetch(url,{credentials:'omit'});
        const type=(response.headers.get('Content-Type')||'').split(';')[0].trim();
        const body=await response.text();
        if(!response.ok||type.toLowerCase()!=='text/vtt'||!/^WEBVTT(?:[ \t][^\r\n]*)?(?:\r\n?|\n)/.test(body)){
          formatResults.textContent='The sample response does not have the expected WebVTT status, type and header. Check it in the Network panel.';
          return;
        }
        const track=await readTrack(url);
        formatResults.textContent='URL query: type=srt. Response: '+response.status+' '+type+'; first line starts with WEBVTT. Browser track: '+track.state+'.';
      }catch(_){
        formatResults.textContent='Could not read the sample. Open the linked response to inspect it manually.';
      }finally{
        formatButton.removeAttribute('aria-disabled');
      }
    });
  }
  const hoursButton=document.getElementById('hour-width-run');
  const hoursResults=document.getElementById('hour-width-results');
  if(!hoursButton||!hoursResults)return;
  const showTimes=track=>track.times?.length
    ? track.times.map(([start,end])=>`${start.toFixed(3)} s to ${end.toFixed(3)} s`).join('; ')
    : track.state;
  hoursButton.hidden=false;
  hoursButton.addEventListener('click',async()=>{
    if(hoursButton.getAttribute('aria-disabled')==='true')return;
    hoursButton.setAttribute('aria-disabled','true');
    hoursResults.textContent='Reading the two sample tracks…';
    try{
      const [short,padded]=await Promise.all([
        readTrack('/caption-preflight/fictional-one-digit-hour.vtt'),
        readTrack('/caption-preflight/fictional-padded-hour.vtt'),
      ]);
      const same=short.times?.length>0&&JSON.stringify(short.times)===JSON.stringify(padded.times);
      hoursResults.textContent=`One-digit hour: ${showTimes(short)}. Padded hour: ${showTimes(padded)}.`
        +(same?' This browser read the same cue times from both files.':' The browser did not report identical nonempty cue lists.')
        +' This does not validate the source format or play the captions.';
    }catch(_){
      hoursResults.textContent='Could not read the two tracks in this browser. The files are still available to download.';
    }finally{
      hoursButton.removeAttribute('aria-disabled');
    }
  });
})();
