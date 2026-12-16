(() => {
'use strict';
const style='::cue { color: yellow; }';
const cue='00:00.000 --> 00:02.000\nWelcome';
const sample='WEBVTT\n\nSTYLE\n\n'+style+'\n\n'+cue;
const repaired='WEBVTT\n\nSTYLE\n'+style+'\n\n'+cue;
const kept='::cue { color: #ff0000; }';
const dropped='::cue { background-color: #00ff00; }';
const lessonCue='00:00.000 --> 00:15.000\nHello public test';
const split='WEBVTT\n\nSTYLE\n'+kept+'\n\n'+dropped+'\n\n'+lessonCue;
const splitControl=split.replace(kept+'\n\n',kept+'\n');
const norm=source=>String(source??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
const time='(?:[0-9]{2,}:)?[0-5][0-9]:[0-5][0-9]\\.[0-9]{3}';
const timing=new RegExp('^'+time+'[ \\t]+-->[ \\t]+'+time+'(?:[ \\t]|$)');
const notes=/^NOTE(?:[ \t]|$)/, styleHead=/^STYLE[ \t]*$/;
const reason={
 empty_style:'STYLE is followed by an empty line or has no rule text.',
 detached_cue_rule:'A cue CSS rule starts a separate block; check for an extra blank line after STYLE.',
 split_style_rule:'A cue CSS rule starts a separate block after existing STYLE rules; check for a blank line inside the stylesheet.',
 late_style:'STYLE is after a recognizable cue; keep style blocks before the first cue.',
 arrow_in_style:'A raw arrow occurs in STYLE; check for a missing blank separator or invalid CSS text.'
};
// A detached rule can begin after a CSS comment. Stop at the first other token.
function detachedLine(lines,start,end){
 let comment=false;
 for(let j=start;j<end;j++){
  const line=lines[j];
  let i=0;
  while(i<line.length){
   if(comment){
    const close=line.indexOf('*/',i);
    if(close<0)break;
    i=close+2;comment=false;
   }else if(/[ \t\f]/.test(line[i]))i++;
   else if(line.startsWith('/*',i)){comment=true;i+=2;}
   else return /^::cue(?:-region)?(?=\s|\(|\{)/.test(line.slice(i))?j+1:0;
  }
 }
 return 0;
}
function review(source){
 const text=norm(source);
 if(text.length>160000||text.includes('\u0000'))throw Error('Use one UTF-8 WebVTT text track of at most 160,000 characters, without NUL bytes.');
 const lines=text.split('\n');
 if(!/^WEBVTT(?:[ \t][^\r\n]*)?$/.test(lines[0])||lines[0].includes('-->'))throw Error('Missing or invalid WEBVTT header.');
 let i=1;
 for(;i<lines.length&&lines[i]!=='';i++){
  if(styleHead.test(lines[i])||timing.test(lines[i]))throw Error('Insert the required empty line after the WEBVTT header or metadata.');
 }
 let styles=0,cues=0,priorStyle=null;
 const findings=[];
 while(i<lines.length){
  if(lines[i]===''){i++;continue;}
  const start=i++;
  for(;i<lines.length&&lines[i]!=='';i++);
  const first=lines[start],body=lines.slice(start+1,i);
  const pending=priorStyle;priorStyle=null;
  if(notes.test(first))continue;
  // A STYLE line immediately followed by a timing line may instead be a cue ID.
  if(timing.test(first)||!first.includes('-->')&&timing.test(body[0]??'')){
   cues++;continue;
  }
  if(styleHead.test(first)){
   styles++;
   if(cues)findings.push([start+1,'late_style']);
   const hasCss=body.some(line=>line.trim());
   if(!hasCss)findings.push([start+1,'empty_style']);
   priorStyle=hasCss?'split_style_rule':'detached_cue_rule';
   body.forEach((line,offset)=>{if(line.includes('-->'))findings.push([start+offset+2,'arrow_in_style']);});
  }else if(pending){
   const line=detachedLine(lines,start,i);
   if(line){findings.push([line,pending]);priorStyle=pending;}
  }
 }
 return {styles,cues,findings};
}
globalThis.KitPack=[{
 id:'webvtt-style-block-boundary-review',title:'WebVTT STYLE block boundary check',zh:'WebVTT STYLE 样式块边界核对',
 desc:'Find detached cue CSS and STYLE blocks placed after captions. Open a local WebVTT or paste it; the check reports line numbers, not CSS or caption text. It does not run the CSS or predict playback.',
 zhDesc:'本地打开或粘贴 WebVTT，定位被空行截断的字幕 CSS、首条字幕后的 STYLE 及块内时间箭头。只报告行号，不执行 CSS 或预测播放。',
 evidence:['https://www.w3.org/TR/webvtt1/#webvtt-style-block','https://github.com/CCExtractor/ccextractor/issues/2465'],
 fields:[['source','Complete WebVTT document',sample,'area']],
 validateVttFile:review,discardPriorOnFile:true,offlineInvalid:{key:'source',value:'not a VTT'},
 isFictionalRun({source}){return [sample,repaired,split,splitControl].includes(norm(source).replace(/\n+$/,''));},
 run({source}){
  const {styles,cues,findings}=review(source);
  return [`STYLE blocks: ${styles}. Recognizable cue blocks: ${cues}. Findings: ${findings.length}.`,
   ...findings.slice(0,80).map(([line,code])=>'Line '+line+': '+reason[code]),
   ...(findings.length>80?['Showing the first 80 findings; download the CSV for all positions.']:[]),
   'Checks written boundaries, not CSS validity, selector matches, or player rendering.'].join('\n');
 },
 reviewCsv({source}){return ['source_line,issue_code',...review(source).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
 expected:'STYLE blocks: 1. Recognizable cue blocks: 1. Findings: 2.\nLine 3: '+reason.empty_style+'\nLine 5: '+reason.detached_cue_rule+'\nChecks written boundaries, not CSS validity, selector matches, or player rendering.'
}];
})();
