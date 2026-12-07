'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 const tool=globalThis.KitPack?.find(t=>t.id==='chapter-ffmetadata');
 const button=el('chapter-vtt-download');
 if(!tool?.chapterVtt||!button)return;
 button.hidden=false;
 const inputs=()=>({src:el('f-src').value,end:el('f-end').value});
 const preview=el('chapter-review-preview'),note=el('chapter-review-count'),opening=el('chapter-opening-check'),review=el('chapter-review-download');
 const platform=document.createElement('details'),platformSummary=document.createElement('summary'),platformResults=document.createElement('ul');
 platform.id='chapter-youtube-review';
 platformSummary.textContent='YouTube description timing check (optional)';
 const platformNote=document.createElement('p'),guide=document.createElement('a');
 guide.href='https://support.google.com/youtube/answer/9884579';guide.textContent='YouTube manual chapter rules';
 platformNote.append('Chapter starts must increase. Use 00:00 as the first timestamp when copying to a description. The final duration uses your supplied program end. This does not test your channel, description parsing, or whether chapters will appear. ',guide);
 platform.append(platformSummary,platformResults,platformNote);
 if(tool.chapterYouTubeReview)preview?.closest('details')?.after(platform);
 if(preview&&review&&note&&opening&&tool.chapterPreview&&tool.chapterReviewCsv){
  el('tool-form').addEventListener('submit',()=>{
   preview.replaceChildren();note.textContent='';opening.textContent='';opening.hidden=true;
   platformResults.replaceChildren();
   if(el('tool-result').hidden)return;
   const current=inputs(),{count,openingGap,rows}=tool.chapterPreview(current);
   note.textContent=count>12?'Showing the first 11 of '+count+' chapters and the last one. The CSV includes them all.':
    count+(count===1?' chapter.':' chapters.');
   if(openingGap){
    opening.textContent='Opening not covered by a chapter: 00:00:00.000 → '+openingGap+'. Leave it if intentional, or add a 0:00 chapter if your delivery needs one. No chapter was added automatically.';
    opening.hidden=false;
   }
   for(const [i,start,end,duration,title,sourceLine] of rows){
    const li=document.createElement('li'),label=document.createElement('strong'),times=document.createElement('span');
    label.textContent=i+'. '+title;times.textContent=start+' → '+end+' ('+duration+') · Input line '+sourceLine;
    li.append(label,document.createElement('br'),times);
    preview.append(li);
   }
   if(tool.chapterYouTubeReview){
    const {startsAtZero,count,short}=tool.chapterYouTubeReview(current);
    const messages=[];
    if(!startsAtZero)messages.push('The first timestamp is not at zero.');
    if(count<3)messages.push('There are '+count+' timestamp(s); YouTube asks for at least three.');
    if(short.length)messages.push(short.length+' chapter(s) shorter than 10 seconds, including the final chapter if applicable.');
    for(const c of short.slice(0,8))messages.push('Chapter '+c.chapter+' (input line '+c.sourceLine+'): '+c.duration+'.');
    if(short.length>8)messages.push('Showing the first eight short spans. Use the timing CSV to review all spans.');
    if(!messages.length)messages.push('The supplied timings meet the first-at-zero, minimum-count and minimum-duration checks.');
    platformSummary.textContent='YouTube description timing check — '+((!startsAtZero||count<3||short.length)?'review needed':'timing passes');
    for(const message of messages){
      const li=document.createElement('li');li.textContent=message;platformResults.append(li);
    }
   }
  });
  review.addEventListener('click',()=>download(tool.chapterReviewCsv,'chapter-timing-review.csv','Chapter timing review download requested. Nothing was sent.'));
 }
 function download(make,name,message){
  if(el('tool-result').hidden||!el('tool-output').value)return;
  try{
   const url=URL.createObjectURL(new Blob([make(inputs())],{type:name.endsWith('.csv')?'text/csv;charset=utf-8':'text/vtt;charset=utf-8'}));
   const link=document.createElement('a');link.href=url;link.download=name;
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   el('tool-status').textContent=message;
  }catch{el('tool-status').textContent='Could not export the chapters. Recheck the input and run again.';}
 }
 button.addEventListener('click',()=>download(tool.chapterVtt,'chapters.vtt','WebVTT chapter download requested. Nothing was sent.'));
})();
