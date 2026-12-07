(() => {
'use strict';
const id='ass-style-font-family-handoff';
const fixture=[
  '[Script Info]','ScriptType: v4.00+','',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
  ...[['Default','Demo Dialogue'],['Signs','Demo Signs'],['Spare','Demo Unused']].map(([style,font])=>
    'Style: '+[style,font,36,'&H00FFFFFF','&H000000FF','&H00000000','&H00000000',0,0,0,0,100,100,0,0,1,2,0,2,10,10,10,1].join(',')),
  '',
  '[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  'Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,Look, a sample.',
  'Dialogue: 0,0:00:04.00,0:00:06.00,Signs,,0,0,0,,Example sign'
].join('\n');
const incomplete='Demo Dialogue', complete='Demo Dialogue\nDemo Signs';
const normalize=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
const messages={
  base_family_not_listed:'base font family not in supplied list',
  undefined_style:'dialogue style not declared in this file',
  ambiguous_style:'dialogue style declared more than once',
  font_or_reset_override_unchecked:'inline font or style reset tag outside scope'
};
function input(s,limit){
  const raw=normalize(s);
  if(raw.length>limit||raw.includes('\0'))throw Error('Use a UTF-8 text input within the character limit; binary and NUL bytes are not supported.');
  return raw;
}
function splitEvent(payload,columns){
  const cells=[];
  let cursor=0;
  for(let i=1;i<columns;i++){
    const next=payload.indexOf(',',cursor);
    if(next<0)return [];
    cells.push(payload.slice(cursor,next));
    cursor=next+1;
  }
  cells.push(payload.slice(cursor));
  return cells;
}
function inspect({ass,families}){
  const inventory=input(families,32000).trim();
  if(!inventory)throw Error('Supply one font family per line, or a single dash (-) for a confirmed empty inventory.');
  const names=new Set(inventory==='-'?[]:inventory.split('\n').map(x=>x.trim()).filter(Boolean));
  const styles=new Map(), dialogue=[];
  let section='',columns=null;
  const seen=new Set();
  for(const [i,source] of input(ass,400000).split('\n').entries()){
    const line=i+1, text=source.trim();
    const heading=/^\[([^\]]+)\]$/.exec(text);
    if(heading){
      section=heading[1].toLowerCase();columns=null;
      if(!['v4+ styles','events'].includes(section))continue;
      if(seen.has(section))throw Error('Repeated ['+section+'] section on line '+line+'.');
      seen.add(section);continue;
    }
    if(!['v4+ styles','events'].includes(section))continue;
    const rec=/^(Format|Style|Dialogue):\s*(.*)$/i.exec(text);
    if(!rec)continue;
    const kind=rec[1].toLowerCase(), isStyle=section==='v4+ styles';
    if(kind==='format'){
      if(columns)throw Error('Repeated Format line at '+line+'.');
      columns=rec[2].split(',').map(s=>s.trim().toLowerCase());
      if(new Set(columns).size!==columns.length||
        (isStyle? !columns.includes('name')||!columns.includes('fontname') :
          !columns.includes('style')||columns.at(-1)!=='text'))
        throw Error('Unsupported Format columns on line '+line+'. [Events] must put Text last.');
      continue;
    }
    if((isStyle&&kind!=='style')||(!isStyle&&kind!=='dialogue'))continue;
    if(!columns)throw Error('Missing Format before line '+line+'.');
    const cells=isStyle?rec[2].split(','):splitEvent(rec[2],columns.length);
    if(cells.length!==columns.length)throw Error('Field count does not match Format on line '+line+'.');
    const name=cells[columns.indexOf(isStyle?'name':'style')].trim();
    if(!name)throw Error('Empty style name on line '+line+'.');
    if(isStyle){
      const family=cells[columns.indexOf('fontname')].trim();
      if(!family)throw Error('Empty Fontname on line '+line+'.');
      if(!styles.has(name))styles.set(name,[]);
      styles.get(name).push({family,line});
    }else{
      dialogue.push({name,line,override:/\{[^{}]*\\(?:fn|r)[^{}]*\}/i.test(cells.at(-1))});
    }
  }
  if(!styles.size||!dialogue.length)throw Error('No usable [V4+ Styles] and Dialogue rows found. Use a text ASS v4+ export, not SSA v4 or embedded packets.');
  const findings=[];
  let matched=0;
  for(const {name,line,override} of dialogue){
    const declared=styles.get(name);
    if(!declared)findings.push([line,'','undefined_style']);
    else if(declared.length!==1)findings.push([line,'','ambiguous_style']);
    else if(!names.has(declared[0].family))findings.push([line,declared[0].line,'base_family_not_listed']);
    else matched++;
    if(override)findings.push([line,'','font_or_reset_override_unchecked']);
  }
  return {count:dialogue.length,matched,findings};
}
const caveat='Exact, case-sensitive family names after trimming. Baseline styles only; this does not check glyphs, font variants, embedded attachments, aliases or playback.';
const tool={
  id,title:'ASS base-style font family handoff check',zh:'ASS 字幕基础样式字体族交付核对',
  desc:'Sending an ASS subtitle file and separate fonts? Open local TTF or OTF files, or paste a family list. Find missing names or undefined styles by source line without uploading files.',
  zhDesc:'单独发送 ASS 字幕和字体文件夹时，将基础样式引用的字体与文件夹中的字体族名称核对，按原文行定位缺项，不上传字幕。',
  evidence:['https://github.com/libass/libass/wiki/ASS-File-Format-Guide','https://learn.microsoft.com/en-us/typography/opentype/spec/name','https://github.com/HandBrake/HandBrake/issues/2089','https://github.com/NuvioMedia/NuvioDesktop/issues/864'],
  fields:[['ass','Original ASS v4+ text',fixture,'area'],['families','Delivered font family names, one per line',incomplete,'area']],
  quickDemos:{missing:{ass:fixture,families:incomplete},control:{ass:fixture,families:complete}},
  maxInputChars:400000,
  validateTextFile(text){inspect({ass:text,families:'-'});},
  validateTextFileForField(text,key){if(key==='families')input(text,32000);else this.validateTextFile(text);},
  isFictionalRun({ass,families}){
    return normalize(ass).trim()===fixture&&[incomplete,complete].includes(normalize(families).trim());
  },
  run(values){
    const {count,matched,findings}=inspect(values);
    return ['Dialogue rows with a listed base family: '+matched+'/'+count+'.','Review flags: '+findings.length+'.',
      ...findings.slice(0,80).map(([line,style,code])=>'Dialogue line '+line+(style?', style line '+style:'')+': '+messages[code]+'.'),
      ...(findings.length>80?['First 80 flags shown; the CSV includes all.']:[]),caveat].join('\n');
  },
  reviewCsv(values){
    return ['dialogue_line,style_line,issue',...inspect(values).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';
  },
  expected:'Dialogue rows with a listed base family: 1/2.\nReview flags: 1.\nDialogue line 13, style line 7: base font family not in supplied list.\n'+caveat
};
globalThis.KitPack=[tool];
})();
