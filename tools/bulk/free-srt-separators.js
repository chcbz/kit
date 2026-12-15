(() => {
'use strict';
const cues=[
  ['1','00:00:01,000 --> 00:00:02,000','Sample first caption.'],
  ['2','00:00:03,000 --> 00:00:04,000','Sample second caption.'],
  ['3','00:00:05,000 --> 00:00:06,000','Sample third caption.']
].map(lines=>lines.join('\n'));
const broken=cues.join('\n'),clean=cues.join('\n\n'),limit=100000;
const japaneseCues=[
  '1\n00:00:01,000 --> 00:00:02,500\n次の駅で降ります。',
  '2\n00:00:03,000 --> 00:00:04,500\n傘を忘れないで。'
];
const japaneseBroken=japaneseCues.join('\n'),japaneseClean=japaneseCues.join('\n\n');
const frenchCues=['1\n00:00:01,000 --> 00:00:02,500\nBonjour.','2\n00:00:03,000 --> 00:00:04,000\nÀ bientôt.'];
const frenchBroken=frenchCues.join('\n'),frenchClean=frenchCues.join('\n\n');
const frenchPeriod=frenchClean.replace('04,000','04.000');
const frenchSpaces=frenchCues.join('\n \t\n');
const normalize=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
const countLine=/^[ \t]*[0-9]+[ \t]*$/;
const blank=/^[ \t]*$/;
const timing=/^[ \t]*[0-9]{2}:[0-5][0-9]:[0-5][0-9],[0-9]{3}[ \t]+-->[ \t]+[0-9]{2}:[0-5][0-9]:[0-5][0-9],[0-9]{3}[ \t]*$/;
const labels={
  missing_blank_separator:'possible missing blank line before the cue number',
  whitespace_only_separator:'preceding separator contains only spaces or tabs, but has no empty line; some importers may join the cues',
  unnumbered_timing:'timing range without a directly preceding cue number',
  unsupported_timing:'timing-like text outside the supported basic syntax'
};
function fileCheck(text){
  if(normalize(text).length>limit)throw Error('Use at most 100,000 editor characters. The existing input was kept.');
}
function inspect(text){
  fileCheck(text);
  const lines=normalize(text).split('\n'),findings=[],periods=[];
  let candidates=0,sameBlock=false,strictBlock=false;
  for(let i=0;i<lines.length;i++){
    const line=lines[i],numbered=i>0&&countLine.test(lines[i-1]);
    if(blank.test(line)){sameBlock=false;if(!line)strictBlock=false;continue;}
    if(timing.test(line)){
      if(!numbered){findings.push(['',i+1,'unnumbered_timing']);continue;}
      candidates++;
      if(sameBlock)findings.push([i,i+1,'missing_blank_separator']);
      else if(strictBlock&&i>1&&blank.test(lines[i-2]))findings.push([i,i+1,'whitespace_only_separator']);
      sameBlock=strictBlock=true;
    }else if(/^[ \t]*[0-9]{1,3}:[0-9]{2}:[0-9]{2}[,.]/.test(line)||(numbered&&line.includes('-->'))){
      if(numbered&&line.includes('.')&&timing.test(line.replaceAll('.',',')))periods.push(i+1);
      findings.push([numbered?i:'',i+1,'unsupported_timing']);
    }
  }
  const hint=periods.length?'Numbered ranges with a period before milliseconds: '+periods.length+' (first at line '+periods[0]+'). Not counted as basic pairs. Check for a comma at the timestamp, not in dialogue.':'';
  if(!candidates)throw Error('No basic numbered SRT cue was recognized. '+(hint||'Check UTF-8, cue numbers and comma-millisecond timing lines.'));
  return {candidates,findings,hint};
}
const caveat='Review candidate boundaries against the source. No captions were changed; this is not full SRT validation or a playback test.';
globalThis.KitPack=[{
  id:'srt-missing-cue-separator-review',
  title:'SRT missing cue separator check',zh:'SRT 字幕块缺少空行检查',
  desc:'Locate likely missing blank lines between numbered SRT cues. Open your UTF-8 SRT privately, compare the original source line numbers and export positions without dialogue.',
  zhDesc:'本地打开 UTF-8 SRT，定位可能遗漏的字幕块空行。按原文行号复核，可导出不含对白的报告。',
  evidence:['https://www.loc.gov/preservation/digital/formats/fdd/fdd000569.shtml','https://github.com/BasedHardware/omi/issues/21205','https://github.com/yama6a/subtitle-toolbox-php/issues/389','https://github.com/OpenMontageInc/OpenMontage/pull/712','https://github.com/rodrigopolo/srtsync/pull/1'],
  fields:[['srt','Original UTF-8 SRT text',broken,'area']],cleanFixture:clean,
  quickDemos:{frenchPeriod:{srt:frenchPeriod},japaneseBroken:{srt:japaneseBroken},japaneseClean:{srt:japaneseClean},frenchBroken:{srt:frenchBroken},frenchClean:{srt:frenchClean},frenchSpaces:{srt:frenchSpaces}},
  validateTextFile:fileCheck,
  isFictionalRun({srt}){return [broken,clean,japaneseBroken,japaneseClean,frenchBroken,frenchClean,frenchSpaces,frenchPeriod].includes(normalize(srt).trim());},
  run({srt}){
    const {candidates,findings,hint}=inspect(srt);
    const missing=findings.filter(row=>row[2]==='missing_blank_separator').length;
    const spaces=findings.filter(row=>row[2]==='whitespace_only_separator').length;
    return ['Numbered timing pairs: '+candidates+'.',
      'Possible missing separators: '+missing+'. Other timing lines to review: '+(findings.length-missing-spaces)+'.',
      ...(hint?[hint]:[]),
      ...(spaces?['Space/tab-only separators to review: '+spaces+'.']:[]),
      ...findings.slice(0,80).map(([number,line,issue])=>(number?'Number line '+number+'; timing line ':'Timing line ')+line+': '+labels[issue]+'.'),
      ...(findings.length>80?['Showing 80 findings. Download the CSV for all positions.']:[]),caveat].join('\n');
  },
  reviewCsv({srt}){return ['number_line,timing_line,issue',...inspect(srt).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
  expected:'Numbered timing pairs: 3.\nPossible missing separators: 2. Other timing lines to review: 0.\nNumber line 4; timing line 5: possible missing blank line before the cue number.\nNumber line 7; timing line 8: possible missing blank line before the cue number.\n'+caveat
}];
})();
