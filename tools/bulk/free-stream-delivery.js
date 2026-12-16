(() => {
'use strict';
const hls='https://www.rfc-editor.org/rfc/rfc8216.html';
const vtt='https://www.w3.org/TR/webvtt1/';
const f=(k,l,v,t='text')=>[k,l,v,t];
const u64=18446744073709551615n;
function int(raw,label,max=u64){
  const s=String(raw??'').trim();
  if(!/^\d{1,20}$/.test(s)||BigInt(s)>max)throw Error(label+' needs a nonnegative integer up to '+max+'.');
  return BigInt(s);
}
function seconds(raw,label){
  const m=/^(\d{1,10})(?:\.(\d{1,6}))?$/.exec(String(raw??'').trim());
  if(!m)throw Error(label+' needs decimal seconds with up to six fractional digits.');
  return BigInt(m[1])*1000000n+BigInt((m[2]||'').padEnd(6,'0'));
}
function fmt(n){const a=n<0n?-n:n;return (n<0n?'-':'')+a/1000000n+'.'+String(a%1000000n).padStart(6,'0').replace(/0{1,3}$/,'');}
function rows(raw){
  const s=String(raw??'');
  if(s.length>50000)throw Error('Provide at most 50,000 characters.');
  const a=s.split(/\r\n?|\n/).map((v,i)=>[v.trim(),i+1]).filter(([v])=>v);
  if(!a.length||a.length>1000)throw Error('Supply 1–1,000 data lines.');
  return a;
}
function wall(raw,label){
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:?\d{2})$/.exec(String(raw??'').trim());
  if(!m||m[1]==='0000'||+m[4]>23||+m[5]>59||+m[6]>59)throw Error(label+' needs a timestamp with seconds and an explicit numeric timezone or Z.');
  const date=new Date(Date.UTC(2000,0,1));date.setUTCFullYear(+m[1],m[2]-1,+m[3]);
  const z=m[8].replace(':',''),h=+(z.slice(1,3)||0),min=+(z.slice(3)||0);
  if(date.getUTCMonth()!==m[2]-1||date.getUTCDate()!==+m[3]||h>23||min>59)throw Error(label+' contains an invalid date or timezone.');
  return BigInt(date.getTime()+(+m[4]*60+ +m[5]+(z[0]==='-'?1:-1)*(h*60+min))*60000+ +m[6]*1000+Number((m[7]||'').padEnd(3,'0')))*1000n;
}
function cue(raw,label){
  const m=/^(?:(\d{2,6}):)?(\d{2}):(\d{2})\.(\d{3})$/.exec(String(raw??'').trim());
  if(!m||Number(m[2])>=60||Number(m[3])>=60)throw Error(label+' needs a valid WebVTT mm:ss.mmm or hh:mm:ss.mmm timestamp.');
  return ((BigInt(m[1]||0)*60n+BigInt(m[2]))*60n+BigInt(m[3]))*1000n+BigInt(m[4]);
}
const cueTimingLine=/^((?:\d{2,6}:)?\d{2}:\d{2}\.\d{3})[ \t]+-->[ \t]+((?:\d{2,6}:)?\d{2}:\d{2}\.\d{3})(?:[ \t].*)?$/;
const inlineCueDemo='00:05.000 --> 00:08.000\nA <00:04.500>B <00:06.500>C';
const inlineTrackDemo='WEBVTT\n\n00:01.000 --> 00:03.400\n<00:01.000>Ready <00:01.650>now\n\n00:05.000 --> 00:08.000\nHold <00:06.800> steady\nthen <00:06.200> go';
const inlineTrackControl=inlineTrackDemo.replace('<00:01.000>','<00:01.100>').replace('<00:06.200>','<00:07.200>');
const inlineAngleRaw='WEBVTT\n\n00:01.000 --> 00:05.000\n<draft <00:02.000>first\n<00:04.000>second';
const inlineAngleEscaped=inlineAngleRaw.replace('<draft','&lt;draft');
function scanCues(source,visit,{allowEmpty=false,inspectPayload=false,inspectSettings=false,normalizedOnly=false,onRegion=null}={}){
  if(typeof source!=='string'||!source.trim()||source.length>120000)throw Error('Paste up to 120,000 characters of WebVTT text.');
  const lines=source.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/);
  if(!/^WEBVTT(?:[ \t][^\r\n]*)?$/.test(lines[0])||lines[0].includes('-->'))throw Error('Start with a valid WEBVTT header.');
  let at=1,cues=0;
  while(at<lines.length&&lines[at]!==''){
    if(normalizedOnly&&/^\s*X-TIMESTAMP-MAP\s*=/i.test(lines[at]))throw Error('Normalize both inputs to one presentation timeline before supplying timing blocks; X-TIMESTAMP-MAP is not applied here.');
    if(onRegion&&/^Region:[ \t]*/i.test(lines[at]))throw Error('Legacy Region: headers are not supported; supply a track with standalone REGION blocks.');
    if(lines[at].includes('-->'))throw Error('Separate the header and cue blocks with an empty line.');
    at++;
  }
  while(at<lines.length){
    if(!lines[at]){at++;continue;}
    const start=at;
    while(at<lines.length&&lines[at]!=='')at++;
    const t=lines[start];
    if(/^NOTE(?:$|[ \t])/.test(t))continue;
    const direct=cueTimingLine.exec(t),named=at>start+1&&!t.includes('-->')?cueTimingLine.exec(lines[start+1]):null;
    if(!direct&&!named&&onRegion&&/^REGION[ \t]*$/.test(t)){
      onRegion(start+1,lines.slice(start+1,at),cues>0);
      continue;
    }
    if(!direct&&!named&&/^(?:STYLE|REGION)[ \t]*$/.test(t))continue;
    if(!direct&&!named)throw Error('Could not locate a supported cue timing line in the block at line '+(start+1)+'.');
    const m=direct||named,line=start+(direct?1:2),label='Cue timing at line '+line;
    const record={id:direct?null:t,blockLine:start+1,line,blockEnd:at,start:cue(m[1],label),end:cue(m[2],label)};
    if(inspectPayload)record.payload=lines.slice(line,at).join('\n');
    if(onRegion||inspectSettings)record.settings=m[0].slice(m[0].indexOf('-->')+3).trim().split(/[ \t]+/).slice(1);
    visit(record);
    cues++;
  }
  if(!cues&&!allowEmpty)throw Error('No supported cue blocks found.');
  return cues;
}
const inlineTrials={
 rewind:'00:01.000 --> 00:05.000\n<00:04.000>A <00:02.000>B <00:03.000>C',
 crowded:'00:01.000 --> 00:01.002\n<00:01.001>A <00:01.001>B',
 fits:'00:01.000 --> 00:01.003\n<00:01.001>A <00:01.002>B',
 rawAngle:inlineAngleRaw.slice(8),escapedAngle:inlineAngleEscaped.slice(8)
};
const cueTrials=Object.fromEntries(Object.entries(inlineTrials).map(([k,block])=>[k,{block}]));
const trackTrials=Object.fromEntries(Object.entries(inlineTrials).map(([k,block])=>[k,{source:'WEBVTT\n\n'+block}]));
function capacityIssue(count,start,end){
  const slots=end-start-1n;
  if(BigInt(count)>slots)return count+' timestamps but only '+slots+' distinct millisecond slot'+(slots===1n?'':'s')+' inside the cue. Check cue boundaries or tag count before retiming.';
}
function* inlineCandidates(lines){
  let open=false;
  for(const [i,line] of lines.entries()){
    for(const match of line.matchAll(/<([^<>]*)(>|(?=<|$))|>/g)){
      const [,value,close]=match;
      if(value===undefined){open=false;continue;}
      const nested=open;
      open=!close;
      if(/^[0-9+-]/.test(value))yield {i,col:match.index+1,value,close,nested};
    }
  }
}
const inlineTrackMessages={
  timestamp_not_inside:'timestamp must be strictly inside the cue',
  timestamp_not_increasing:'timestamp must exceed all earlier timestamps in this cue',
  timestamp_malformed:'timestamp tag is incomplete or invalid',
  timestamp_after_unclosed_angle:'timestamp-like text follows an unclosed <; check whether the earlier bracket should be escaped as &lt;'
};
function inlineTrackReview(source){
  let tags=0;
  const findings=[],crowded=[];
  const cues=scanCues(source,c=>{
    if(c.end<=c.start)throw Error('End must be later than start at timing line '+c.line+'.');
    if(c.payload.includes('-->'))throw Error('A raw timing arrow inside the cue body may hide a cue boundary near timing line '+c.line+'.');
    let max=null,parsed=0;
    for(const {i,col,value,close,nested} of inlineCandidates(c.payload.split('\n'))){
        tags++;
        const add=key=>findings.push([c.line,c.line+i+1,col,key]);
        // Report the ambiguous position without treating it as a usable time for later order checks.
        if(nested){add('timestamp_after_unclosed_angle');continue;}
        let valueMs;
        try{
          if(!close||value!==value.trim())throw Error('Incomplete tag');
          valueMs=cue(value,'Inline time');
        }catch{add('timestamp_malformed');continue;}
        if(valueMs<=c.start||valueMs>=c.end)add('timestamp_not_inside');
        if(max!==null&&valueMs<=max)add('timestamp_not_increasing');
        parsed++;
        if(max===null||valueMs>max)max=valueMs;
    }
    const hint=capacityIssue(parsed,c.start,c.end);
    if(hint)crowded.push('Cue timing line '+c.line+': '+hint);
  },{inspectPayload:true});
  return {cues,tags,findings,crowded};
}
const regionRefFixture='WEBVTT\n\nREGION\nid:lower width:80% lines:2\n\n00:00.000 --> 00:02.000 region:Lower\nFictional caption';
const regionRefFixed=regionRefFixture.replace('region:Lower','region:lower');
const regionProblems={
  late_region:'REGION block is after the first cue; it is not counted.',
  region_id_missing:'REGION block has no usable id.',
  region_id_repeated:'REGION block specifies more than one id.',
  duplicate_region_id:'REGION id is defined more than once.',
  region_setting_repeated:'Cue specifies more than one region setting.',
  missing_region:'Cue region has no matching earlier REGION id (case-sensitive).',
  ambiguous_region:'Cue region matches more than one REGION block.'
};
function regionRefs(source){
  const regions=new Map(),hits=[],add=(line,related,key)=>hits.push([line,related,key]);
  let refs=0;
  const cues=scanCues(source,r=>{
    if(r.payload.includes('-->'))throw Error('A raw arrow inside the cue body may hide a block boundary near timing line '+r.line+'.');
    const settings=r.settings.filter(s=>s.startsWith('region:'));
    if(!settings.length)return;
    refs++;
    if(settings.length>1){add(r.line,'','region_setting_repeated');return;}
    const matches=regions.get(settings[0].slice(7));
    if(!matches)add(r.line,'','missing_region');
    else if(matches.length>1)add(r.line,matches[0],'ambiguous_region');
  },{allowEmpty:true,inspectPayload:true,onRegion(line,body,late){
    if(body.some(s=>s.includes('-->')))throw Error('Unexpected timing arrow inside REGION block at line '+line+'.');
    if(late){add(line,'','late_region');return;}
    const ids=body.flatMap(s=>s.split(/[\t\f ]+/)).filter(s=>s.startsWith('id:')).map(s=>s.slice(3));
    if(ids.length>1){add(line,'','region_id_repeated');return;}
    if(!ids[0]){add(line,'','region_id_missing');return;}
    const prior=regions.get(ids[0]);
    if(prior){add(line,prior[0],'duplicate_region_id');prior.push(line);}
    else regions.set(ids[0],[line]);
  }});
  if(!cues&&!regions.size&&!hits.length)throw Error('No supported cue or REGION blocks found.');
  return {cues,refs,hits};
}
const roundTripOriginal='WEBVTT\n\nNOTES-1\n00:00.000 --> 00:01.000\nFictional dropped cue\n\nstay\n00:01.000 --> 00:02.000\nFictional retained cue';
const roundTripExport='WEBVTT\n\nstay\n00:01.000 --> 00:02.000\nFictional retained cue with an edit\n\nexport-addition\n00:02.000 --> 00:03.000\nFictional added cue';
const layoutOriginal='WEBVTT\n\nsign\n00:12.000 --> 00:15.000 line:10% align:start\nFictional sign';
const layoutExport=layoutOriginal.replace(' line:10% align:start','');
const edgePayload='  Fictional opening\n  Fictional closing  ';
const edgeTrack='WEBVTT\n\nwhitespace-demo\n00:12.000 --> 00:15.000\n';
const edgeOriginal=edgeTrack+edgePayload;
const edgeTrimmed=edgeTrack+edgePayload.trim();
const sharedLayoutCue='00:12.000 --> 00:15.000 line:10% align:start\nFictional sign';
const sharedPlainCue='00:12.000 --> 00:15.000\nFictional dialogue';
const sharedLayoutOriginal='WEBVTT\n\n'+sharedLayoutCue+'\n\n'+sharedPlainCue;
const sharedLayoutExport='WEBVTT\n\n'+sharedPlainCue+'\n\n'+sharedLayoutCue.replace(' line:10% align:start','');
const layoutKeys=['vertical','line','position','size','align','region'];
function placement(c){
  const values=Object.fromEntries(layoutKeys.map(key=>[key,[]]));
  for(const token of c.settings){
    const at=token.indexOf(':'),key=token.slice(0,at);
    if(at>0&&Object.hasOwn(values,key))values[key].push(token.slice(at+1));
  }
  return Object.values(values);
}
const rawArrowExample='WEBVTT\n\n00:00:00.000 --> 00:00:01.000\n<v R&amp;D &lt;x&gt;>a &lt; b &amp; c --> d</v>\n\n00:00:01.000 --> 00:00:02.000\nTail';
const lineBudgetSample='WEBVTT\n\n00:01.000 --> 00:04.000\n<v Narrator>Wait &amp; listen.</v>\nThe lights are on.\nOpen the blue door.\n\n00:05.000 --> 00:08.000\nThis fictional sentence is intentionally too long.';
const lineBudgetRepaired=lineBudgetSample.replace('The lights are on.\nOpen the blue door.','The lights are on. Open the blue door.').replace('sentence is intentionally','sentence is\nintentionally');
const partialBudget='WEBVTT\n\n00:00.000 --> 00:05.000\n<ruby>A<rt>B</rt></ruby>\n1234567890';
const lineBudgetLabel={unsupported_line:'this line was not measured: unsupported markup or reference',line_limit:'written line count exceeds the selected limit',width_limit:'text code points exceed the selected line limit',unsupported_markup:'width not checked: cue contains unsupported markup or references',raw_arrow:'cue not checked: a raw arrow may be hiding a boundary'};
const vttTextEntities={'&amp;':'&','&lt;':'<','&gt;':'>','&nbsp;':'\u00a0','&lrm;':'\u200e','&rlm;':'\u200f'};
function budgetText(line){
  let text='',at=0;
  while(at<line.length){
    const from=at;
    while(at<line.length&&line[at]!=='<'&&line[at]!=='&')at++;
    text+=line.slice(from,at);
    if(at===line.length)break;
    if(line[at]==='&'){
      const ref=/^&(?:amp|lt|gt|nbsp|lrm|rlm);/.exec(line.slice(at))?.[0];
      if(!ref)return null;
      text+=vttTextEntities[ref];at+=ref.length;continue;
    }
    const to=line.indexOf('>',at+1);
    if(to<0)return null;
    const tag=line.slice(at+1,to);
    if(!/^(?:\/(?:b|i|u|c|v|lang)|(?:b|i|u|c)(?:\.[^.<>&\s]+)*|(?:v|lang)(?:\.[^.<>&\s]+)*(?:[ \t]+[^<>]+)?)$/.test(tag)){
      try{if(tag!==tag.trim())return null;cue(tag,'Inline cue timestamp');}catch{return null;}
    }
    at=to+1;
  }
  return Array.from(text.trim()).length;
}
function lineBudgetReview({source,maxLines,maxChars}){
  const cap=(raw,max,label)=>{
    const s=String(raw??'').trim();
    if(!/^[1-9]\d{0,2}$/.test(s)||Number(s)>max)throw Error(label+' must be a whole number from 1 through '+max+'.');
    return Number(s);
  };
  const lines=cap(maxLines,20,'Max written lines'),chars=cap(maxChars,200,'Max code points'),hits=[];
  let checked=0,measured=0;
  const blocks=scanCues(source,c=>{
    if(c.payload.includes('-->')){hits.push([c.line,'','raw_arrow']);return;}
    checked++;
    const payload=c.payload?c.payload.split('\n'):[];
    if(payload.length>lines)hits.push([c.line,'','line_limit',payload.length]);
    const widths=payload.map(budgetText);
    if(widths.length&&widths.every(n=>n===null)){hits.push([c.line,'','unsupported_markup']);return;}
    if(!widths.includes(null))measured++;
    widths.forEach((n,i)=>{
      if(n===null)hits.push([c.line,c.line+i+1,'unsupported_line']);
      else if(n>chars)hits.push([c.line,c.line+i+1,'width_limit',n]);
    });
  },{inspectPayload:true});
  return {blocks,checked,measured,hits};
}
function lineBudgetReport(input){
  const {blocks,checked,measured,hits}=lineBudgetReview(input);
  return ['Cue blocks: '+blocks+'; line counts checked: '+checked+'; widths checked: '+measured+'. Findings: '+hits.length+'.',
    ...(hits.some(r=>r[2]==='unsupported_line')?['The width count includes fully measured cues only. Supported lines in partially measured cues are still checked.']:[]),
    ...hits.slice(0,80).map(([timing,payload,issue,n])=>'Timing line '+timing+(payload?' / text line '+payload:'')+': '+lineBudgetLabel[issue]+(n?' ('+n+')':'')+'.'),
    ...(hits.length>80?['First 80 shown. Download all finding positions.']:[]),
    'Counts written lines and code points, not player wrapping, pixel width or reading speed.'].join('\n');
}
function payloadArrows(source){
  const hits=[];
  const blocks=scanCues(source,c=>{
    c.payload.split('\n').forEach((text,i)=>{
      if(!text.includes('-->'))return;
      const candidate=cueTimingLine.exec(text.trim());
      const issue=candidate&&!candidate[0].slice(candidate[0].indexOf('-->')+3).includes('-->')?'possible_missing_cue_separator':'raw_arrow_in_payload';
      hits.push([c.line,c.line+i+1,issue]);
    });
  },{inspectPayload:true});
  return {blocks,hits};
}
function roundTripTrack(raw,key,inspectPayload=false,inspectSettings=false){
  const track=[], counts=new Map();
  let rawArrowBlocks=0;
  try{
    scanCues(raw,c=>{
      if(c.end<=c.start)throw Error('End must be later than start at timing line '+c.line+'.');
      if(c.payload.includes('-->'))rawArrowBlocks++;
      if(!inspectPayload)delete c.payload;
      if(inspectSettings){c.placement=placement(c);delete c.settings;}
      track.push(c);
      if(c.id!==null)counts.set(c.id,(counts.get(c.id)||0)+1);
    },{allowEmpty:true,normalizedOnly:true,inspectPayload:true,inspectSettings});
  }catch(e){throw Error((key==='after'?'Export: ':'Original: ')+e.message);}
  return {track,counts,rawArrowBlocks};
}
function roundTripCues({before,after,payload='no',layout='no'}){
  if(payload!=='no'&&payload!=='yes')throw Error('Choose whether to compare cue text.');
  if(layout!=='no'&&layout!=='yes')throw Error('Choose whether to compare cue placement settings.');
  const compare=payload==='yes',compareLayout=layout==='yes';
  const a=roundTripTrack(before,'before',compare,compareLayout),b=roundTripTrack(after,'after',compare,compareLayout);
  const used=new Set(),pending=[],exact=new Map(),unique=new Map(),findings=[];
  const signature=c=>JSON.stringify([c.id,String(c.start),String(c.end)]);
  const exactKey=c=>compare?JSON.stringify([signature(c),c.payload]):signature(c);
  const groups=list=>{
    const map=new Map();
    for(const c of list){
      const key=signature(c),g=map.get(key)||{count:0,placed:false,payloads:compare?new Map():null};
      g.count++;g.placed ||= c.placement.some(x=>x.length);
      if(compare)g.payloads.set(c.payload,(g.payloads.get(c.payload)||0)+1);
      map.set(key,g);
    }
    return map;
  };
  const originalGroups=compareLayout?groups(a.track):null, exportGroups=compareLayout?groups(b.track):null, warned=new Set();
  function reviewPlacement(c,partner,retimed=false){
    if(!compareLayout)return;
    const key=signature(c),left=originalGroups.get(key),right=exportGroups.get(key);
    const uniqueTextPair=compare&&!retimed&&!c.payload.includes('-->')&&c.payload===partner.payload&&
      left.payloads.get(c.payload)===1&&right.payloads.get(c.payload)===1;
    if(!retimed&&(left.count>1||right.count>1)&&!uniqueTextPair){
      if((left.placed||right.placed)&&!warned.has(key)){
        warned.add(key);findings.push([c.line,'','cue_placement_pair_ambiguous']);
      }
      return;
    }
    const x=c.placement,y=partner.placement;
    if(JSON.stringify(x)===JSON.stringify(y))return;
    const present=z=>z.some(w=>w.length);
    findings.push([c.line,partner.line,!present(y)?'cue_placement_removed':!present(x)?'cue_placement_added':'cue_placement_changed']);
  }
  const push=(map,key,c)=>{
    if(!map.has(key))map.set(key,[]);
    map.get(key).push(c);
  };
  for(let i=b.track.length-1;i>=0;i--){
    const c=b.track[i];
    push(exact,exactKey(c),c);
    if(c.id!==null&&b.counts.get(c.id)===1)unique.set(c.id,c);
  }
  let matched=0;
  for(const c of a.track){
    const partner=exact.get(exactKey(c))?.pop();
    if(partner){used.add(partner);matched++;reviewPlacement(c,partner);}
    else pending.push(c);
  }
  // Match unchanged text first so reordered identical-time captions don't produce false positives.
  const sameTiming=new Map();
  if(compare)for(let i=b.track.length-1;i>=0;i--){
    const c=b.track[i];
    if(!used.has(c))push(sameTiming,signature(c),c);
  }
  const unmatched=[];
  for(const c of pending){
    const partner=sameTiming.get(signature(c))?.pop();
    if(partner){
      used.add(partner);
      matched++;
      findings.push([c.line,partner.line,'cue_payload_changed']);
      reviewPlacement(c,partner);
    }else unmatched.push(c);
  }
  for(const c of unmatched){
    const partner=c.id!==null&&a.counts.get(c.id)===1?unique.get(c.id):null;
    if(partner&&!used.has(partner)){
      used.add(partner);
      findings.push([c.line,partner.line,compare&&c.payload!==partner.payload?'unique_id_retimed_payload_changed':'unique_id_retimed']);
      reviewPlacement(c,partner,true);
    }else findings.push([c.line,'','original_not_matched']);
  }
  findings.sort((x,y)=>x[0]-y[0]);
  for(const c of b.track)if(!used.has(c))findings.push(['',c.line,'export_not_matched']);
  return {matched,compare,compareLayout,original:a.track.length,exported:b.track.length,findings,originalArrows:a.rawArrowBlocks,exportArrows:b.rawArrowBlocks};
}
const ptsModulus=1n<<33n,ptsHalf=ptsModulus/2n,withinSixHours=6n*3600n*90000n;
const elapsedStamp=ms=>{
  const s=ms/1000n,pad=(n,w=2)=>String(n).padStart(w,'0');
  return pad(s/3600n)+':'+pad(s/60n%60n)+':'+pad(s%60n)+'.'+pad(ms%1000n,3);
};
function timedSegment(raw){
  const cues=[];
  scanCues(raw,c=>{
    if(c.end<=c.start)throw Error('Cue end must be later at timing line '+c.line+'.');
    cues.push(c);
  },{allowEmpty:true});
  const lines=raw.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/);
  const indexes=[];
  for(let i=1;i<lines.length&&lines[i]!=='';i++)if(/^\s*X-TIMESTAMP-MAP\b/i.test(lines[i]))indexes.push(i);
  if(indexes.length!==1)throw Error('Supply exactly one explicit X-TIMESTAMP-MAP line in the header.');
  const at=indexes[0];
  const parts=/^X-TIMESTAMP-MAP=(?:LOCAL:([^,]+),MPEGTS:(\d+)|MPEGTS:(\d+),LOCAL:([^,]+))$/.exec(lines[at]);
  if(!parts)throw Error('Use one X-TIMESTAMP-MAP with LOCAL and MPEGTS values.');
  return {lines,at,cues,local:cue(parts[1]||parts[4],'LOCAL anchor'),pts:int(parts[2]||parts[3],'MPEGTS map',ptsModulus-1n)};
}
function alignedWebVtt({source,reference,elapsed}){
  const {lines,at,cues,local,pts}=timedSegment(source);
  if(cues.length){
    const first=inlineTrackReview(source).findings[0];
    if(first)throw Error('Invalid inline timestamp at line '+first[1]+', column '+first[2]+': '+inlineTrackMessages[first[3]]+'.');
  }
  const ref=int(reference,'Reference MPEGTS',ptsModulus-1n),origin=cue(elapsed,'Reference presentation time');
  const forward=(pts-ref+ptsModulus)%ptsModulus;
  const offset=forward>=ptsHalf?forward-ptsModulus:forward;
  const absolute=x=>x<0n?-x:x;
  if(absolute(offset)>withinSixHours)throw Error('The map anchor is more than 6 hours from the reference on its nearest wrap. Use a nearby reference in the same continuous section.');
  if(offset%90n)throw Error('The anchor offset falls between WebVTT milliseconds ('+offset+' ticks; 90 ticks per ms). This tool does not round timestamps.');
  const convert=(ts,label)=>{
    const ticks=offset+(ts-local)*90n;
    if(absolute(ticks)>withinSixHours)throw Error(label+' is more than 6 hours from the reference.');
    const mapped=origin+ticks/90n;
    if(mapped<0n||mapped>=3600000000000n)throw Error(label+' is outside the supported nonnegative WebVTT range.');
    return elapsedStamp(mapped);
  };
  for(const c of cues){
    lines[c.line-1]=lines[c.line-1].replace(/^\S+([ \t]+-->[ \t]+)\S+/,(_,separator)=>convert(c.start,'Cue start at line '+c.line)+separator+convert(c.end,'Cue end at line '+c.line));
    let previous=c.start;
    for(let i=c.line;i<c.blockEnd;i++){
      lines[i]=lines[i].replace(/<((?:\d{2,6}:)?\d{2}:\d{2}\.\d{3})>/g,(_,value)=>{
        const ts=cue(value,'Inline timestamp at line '+(i+1));
        if(ts<=previous||ts>=c.end)throw Error('Invalid inline timestamp order or position at line '+(i+1)+'.');
        previous=ts;return '<'+convert(ts,'Inline timestamp at line '+(i+1))+'>';
      });
    }
  }
  lines.splice(at,1);
  return lines.join('\n').replace(/\n+$/,'');
}
function coverageCues(raw,label){
  const list=[];
  try{
    scanCues(raw,c=>{
      if(c.end<=c.start)throw Error('End must be later than start at line '+c.line+'.');
      list.push(c);
    },{allowEmpty:true,inspectPayload:true,normalizedOnly:true});
  }catch(error){throw Error(label+': '+error.message);}
  return list;
}
const cueKey=c=>JSON.stringify([String(c.start),String(c.end),c.payload]);
function adjacentCueReview({boundary,left,right}){
  const t=cue(boundary,'Shared segment boundary');
  const a=coverageCues(left,'Earlier segment'),b=coverageCues(right,'Later segment');
  const groups=new Map(),ending=new Map(),starting=new Map(),findings=[];
  const add=(map,key,c)=>{
    if(!map.has(key))map.set(key,[]);
    map.get(key).push(c);
  };
  for(const [side,list] of [['left',a],['right',b]])for(const c of list){
    const key=cueKey(c);
    if(!groups.has(key))groups.set(key,{left:[],right:[]});
    groups.get(key)[side].push(c);
    if(side==='left'){
      if(c.start>=t)findings.push([c.line,'','left_starts_on_or_after_boundary']);
      if(c.end===t)add(ending,c.payload,c);
    }else{
      if(c.end<=t)findings.push(['',c.line,'right_ends_on_or_before_boundary']);
      if(c.start===t)add(starting,c.payload,c);
    }
  }
  let crossing=0,both=0;
  for(const {left,right} of groups.values()){
    const {start,end}=left[0]||right[0];
    if(start<t&&end>t){
      crossing++;
      if(left.length&&right.length)both++;
      else findings.push([left[0]?.line||'',right[0]?.line||'',left.length?'crossing_not_seen_on_right':'crossing_not_seen_on_left']);
    }
    for(const c of left.slice(1))findings.push([c.line,'','repeated_timing_and_text_left']);
    for(const c of right.slice(1))findings.push(['',c.line,'repeated_timing_and_text_right']);
  }
  for(const [payload,items] of ending){
    const other=starting.get(payload);
    if(items.length===1&&other?.length===1)findings.push([items[0].line,other[0].line,'possible_split_at_boundary']);
  }
  return {crossing,both,findings};
}
function segmentCoverage({start,end,source,segment}){
  const a=cue(start,'Segment start'),b=cue(end,'Segment end');
  if(b<=a)throw Error('Segment end must be later than start.');
  const expected=coverageCues(source,'Source').filter(c=>c.start<b&&c.end>a);
  const observed=coverageCues(segment,'Segment');
  const byKey=new Map(),segmentUsed=new Set();
  for(const c of observed.slice().reverse()){
    const k=cueKey(c);
    if(!byKey.has(k))byKey.set(k,[]);
    byKey.get(k).push(c);
  }
  const missing=[];
  for(const c of expected){
    const entry=byKey.get(cueKey(c))?.pop();
    if(entry)segmentUsed.add(entry);else missing.push(c);
  }
  const extras=observed.filter(c=>!segmentUsed.has(c));
  const byText=list=>{
    const map=new Map();
    for(const c of list){
      if(!map.has(c.payload))map.set(c.payload,[]);
      map.get(c.payload).push(c);
    }
    return map;
  };
  // A repeated payload remains ambiguous even if an exact match consumed another copy.
  const left=byText(expected),right=byText(observed),clipped=new Set(),findings=[];
  for(const c of missing){
    const candidates=right.get(c.payload),other=candidates?.[0];
    if(c.payload.trim()&&left.get(c.payload).length===1&&candidates?.length===1&&!segmentUsed.has(other)){
      const cutStart=c.start<a&&other.start===a,cutEnd=c.end>b&&other.end===b;
      if((cutStart||cutEnd)&&(cutStart||other.start===c.start)&&(cutEnd||other.end===c.end)){
        clipped.add(other);
        const spansBoth=c.start<a&&c.end>b;
        const code=spansBoth&&cutStart!==cutEnd?(cutStart?'clipped_start_only':'clipped_end_only'):'clipped_at_boundary';
        findings.push([c.line,other.line,code]);
        continue;
      }
    }
    findings.push([c.line,'','missing_full_cue']);
  }
  for(const c of extras)if(!clipped.has(c))findings.push(['',c.line,'extra_or_changed_cue']);
  return {expected:expected.length,matched:segmentUsed.size,findings};
}
function identifierFindings(source){
  const first=new Map(),duplicates=[];let ids=0;
  const cues=scanCues(source,({id,blockLine})=>{
    if(id===null)return;
    ids++;
    if(first.has(id))duplicates.push([blockLine,first.get(id)]);
    else first.set(id,blockLine);
  });
  return {cues,ids,duplicates};
}
function identifierText({cues,ids,duplicates}){
  return ['Cues: '+cues+'. With identifiers: '+ids+'. Repeated occurrences: '+duplicates.length+'.',
    ...duplicates.slice(0,60).map(([line,first])=>'Line '+line+' repeats the identifier first used at line '+first+'.'),
    ...(duplicates.length>60?['Only the first 60 repeats are shown. Download the CSV for all line pairs.']:[])].join('\n');
}
function identifierReview(source){return identifierText(identifierFindings(source));}
function identifierPositions({source}){
  const report=identifierFindings(source),positions=[];
  if(report.duplicates.length){
    // Offsets refer to the original JS string, including any BOM and CRLF.
    const starts=[0],ends=[];
    for(const match of source.matchAll(/\r\n?|\n/g)){
      ends.push(match.index);
      starts.push(match.index+match[0].length);
    }
    for(const [line,first] of report.duplicates.slice(0,60)){
      for(const n of [line,first]){
        const label=n===line?'Repeat at line '+line+' (first: '+first+')':'First at line '+first+' (repeat: '+line+')';
        positions.push({field:'source',label,line:n,from:starts[n-1],to:ends[n-1]});
      }
    }
  }
  return {text:identifierText(report),summary:positions.length?'Select either occurrence to inspect it in the original track.':'',positions};
}
const cueOrderExample='WEBVTT\n\n00:05.000 --> 00:07.000\nFirst export\n\n00:02.000 --> 00:03.000\nAppended earlier cue\n\nlast\n00:07.000 --> 00:07.000\nZero duration';
const cueCollisionExample='WEBVTT\n\nshort\n00:00.000 --> 00:00.001\nOne millisecond\n\ncollapsed\n00:00.001 --> 00:00.001\nZero milliseconds\n\nfollowing\n00:00.001 --> 00:00.003\nNext fictional cue';
function cueOrderFindings(source){
  let greatest=null,anchor=0;const findings=[];
  const cues=scanCues(source,({line,start,end})=>{
    if(end<=start)findings.push([line,'',end===start?'zero_duration':'end_before_start']);
    if(greatest!==null&&start<greatest)findings.push([line,anchor,'start_before_prior_maximum']);
    else if(greatest===null||start>greatest){greatest=start;anchor=line;}
  });
  return {cues,findings};
}
function cueOrderReview(source){
  const {cues,findings}=cueOrderFindings(source);
  return ['Cues: '+cues+'. Timing findings: '+findings.length+'.',
    ...findings.slice(0,60).map(([line,anchor,issue])=>'Line '+line+': '+(issue==='start_before_prior_maximum'?
      'start time is earlier than the preceding maximum at line '+anchor+'.':'end time must be later than start time.')),
    ...(findings.length>60?['Only the first 60 findings are shown.']:[])].join('\n');
}
function percent(v){
  const m=/^([0-9]+)(?:\.([0-9]+))?%$/.exec(v);
  if(!m)return false;
  const n=m[1].replace(/^0+(?=\d)/,'');
  return n.length<3||n==='100'&&!/[1-9]/.test(m[2]||'');
}
function positioned(v,offset,alignment){
  const a=v.split(',');
  return a.length<=2&&offset(a[0])&&(a.length===1||alignment.includes(a[1]));
}
function cueSettings(raw,line,rows){
  if(typeof raw!=='string'||!raw.trim()||raw.length>4000||/[\r\n]/.test(raw)||raw.includes('-->'))throw Error('Paste only the cue settings after the end timestamp, on one line.');
  const rules={
    vertical:v=>['rl','lr'].includes(v),
    line:v=>positioned(v,x=>percent(x)||/^-?[0-9]+$/.test(x),['start','center','end']),
    position:v=>positioned(v,percent,['line-left','center','line-right']),
    size:percent,
    align:v=>['start','center','end','left','right'].includes(v),
    region:v=>Boolean(v)&&!/[\t\n\f\r ]/.test(v)
  };
  const parts=raw.replace(/^[ \t]+|[ \t]+$/g,'').split(/[ \t]+/),seen=new Set(),valid=new Set(),issues=[];
  function flag(index,code,message){
    rows.push([line,index,code]);
    issues.push((line?'Line '+line+': ':'')+(index?'Setting '+index+': ':'')+message);
  }
  for(const [i,part] of parts.entries()){
    const m=/^([^:]+):(.+)$/u.exec(part);
    if(!m){flag(i+1,'missing_pair','expected a name:value pair.');continue;}
    const [,name,v]=m;
    if(!Object.hasOwn(rules,name)){flag(i+1,'unknown_name','unknown cue setting name.');continue;}
    if(seen.has(name))flag(i+1,'duplicate_'+name,'duplicate '+name+' setting.');
    seen.add(name);
    if(!rules[name](v))flag(i+1,'invalid_'+name,'invalid '+name+' value.');
    else valid.add(name);
  }
  const override=['vertical','line','size'].filter(k=>valid.has(k));
  if(valid.has('region')&&override.length)
    flag('','region_suppressed','Region association is suppressed by valid '+override.join(', ')+' setting(s).');
  return {count:parts.length,issues};
}
const suppressedRegion=regionRefFixed.replace('region:lower','region:lower line:75%');
const layoutSamples=[regionRefFixture,regionRefFixed,suppressedRegion];
function layoutReport(raw,file=false){
  const rows=[],messages=[];
  let count=0,cues=0;
  function inspect(text,line){
    const result=cueSettings(text,line,rows);
    count+=result.count;
    if(messages.length<60)messages.push(...result.issues.slice(0,60-messages.length));
  }
  if(file||/^\uFEFF?WEBVTT(?:[ \t\r\n]|$)/.test(raw)){
    cues=scanCues(raw,record=>{
      if(!record.settings.length)return;
      const text=record.settings.join(' ');
      if(text.length>4000||text.includes('-->'))throw Error('Check timing line '+record.line+': use up to 4,000 setting characters and one timing arrow.');
      inspect(text,record.line);
    },{inspectSettings:true});
  }else inspect(raw,'');
  const summary=(cues?'Cues: '+cues+'. ':'')+'Settings: '+count+'. Findings: '+rows.length+'.';
  if(rows.length>60)messages.push('Only the first 60 findings are shown.');
  return {rows,text:[summary,...messages].join('\n')};
}
const mappedClip='WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:05.000,MPEGTS:900000\n\n00:06.000 --> 00:08.000\nCount <00:07.000>two';
const syncExamples={
  fullProgramme:{reference:'900000',elapsed:'00:10.000',source:mappedClip},
  trimmedClip:{reference:'900000',elapsed:'00:00.000',source:mappedClip}
};
const wrapExample={
  reference:'8589934502',elapsed:'00:10.000',
  source:'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00.000,MPEGTS:0\n\n00:00.500 --> 00:01.500\nA <00:01.000>line'
};
const crossingTrack='WEBVTT\n\n00:09.000 --> 00:16.000\nFictional crossing';
const crossingExamples=Object.fromEntries([
  ['cutStart',crossingTrack.replace('00:09.000','00:10.000')],
  ['cutEnd',crossingTrack.replace('00:16.000','00:15.000')],
  ['intact',crossingTrack]
].map(([key,segment])=>[key,{start:'00:10.000',end:'00:15.000',source:crossingTrack,segment}]));
globalThis.KitPack=[
  {id:'hls-webvtt-adjacent-segment-duplicate-review',title:'HLS WebVTT adjacent segment duplicate review',zh:'HLS WebVTT 相邻分片重复字幕复核',
   desc:'Compare two normalized WebVTT segments from one rendition. Separate expected cross-boundary copies from repeated timing and text inside a file, and flag crossings missing from one side and possible split cues.',
   zhDesc:'对照同一字幕轨、已对齐的两个 WebVTT 相邻分片，区分正常跨界副本与单文件的文字和时间重复，并定位单侧漏字幕及疑似切断。',
   evidence:[hls+'#section-3.5',vtt+'#webvtt-cue-timings','https://github.com/vidstack/player/issues/1688'],
   fields:[f('boundary','Shared segment boundary on the aligned timeline','00:10.000'),
    f('left','Earlier WebVTT segment','WEBVTT\n\n00:09.000 --> 00:11.000\nCrossing cue\n\n00:09.300 --> 00:10.100\nMissing on later side\n\n00:09.500 --> 00:10.000\nSplit text','area'),
    f('right','Later WebVTT segment','WEBVTT\n\n00:09.000 --> 00:11.000\nCrossing cue\n\n00:09.000 --> 00:11.000\nCrossing cue\n\n00:10.000 --> 00:10.500\nSplit text','area')],
   offlineInvalid:{key:'right',value:'NOT WEBVTT'},
   validateVttFile(raw,key){coverageCues(raw,key==='right'?'Later segment':'Earlier segment');},
   run(input){
     const {crossing,both,findings}=adjacentCueReview(input);
     const labels={
       left_starts_on_or_after_boundary:'cue starts on or after the boundary in the earlier file',
       right_ends_on_or_before_boundary:'cue ends on or before the boundary in the later file',
       crossing_not_seen_on_right:'crossing cue not seen in the later file',
       crossing_not_seen_on_left:'crossing cue not seen in the earlier file',
       repeated_timing_and_text_left:'repeated timing and text inside the earlier file',
       repeated_timing_and_text_right:'repeated timing and text inside the later file',
       possible_split_at_boundary:'same text ends and starts at the boundary; possibly split or intentional'
     };
     return ['Distinct crossing cues seen: '+crossing+'. Seen in both files: '+both+'. Review notes: '+findings.length+'.',
       ...findings.slice(0,80).map(([a,b,s])=>[a?'earlier line '+a:'',b?'later line '+b:''].filter(Boolean).join(' / ')+': '+labels[s]+'.'),
       ...(findings.length>80?['Showing the first 80 notes; download the CSV for the rest.']:[])].join('\n');
   },
   reviewCsv(input){return ['earlier_timing_line,later_timing_line,issue',...adjacentCueReview(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Distinct crossing cues seen: 2. Seen in both files: 1. Review notes: 3.\nlater line 6: repeated timing and text inside the later file.\nearlier line 6: crossing cue not seen in the later file.\nearlier line 9 / later line 9: same text ends and starts at the boundary; possibly split or intentional.'},
  {id:'hls-webvtt-align-to-presentation-anchor',title:'HLS WebVTT align to presentation anchor',zh:'HLS WebVTT 分片对齐到参考时间轴',
   desc:'Convert one segment with an explicit X-TIMESTAMP-MAP using a known nearby pair of presentation time and 33-bit MPEGTS ticks. Keep complete cue intervals and valid inline timestamps. Download a local review copy, not a replacement HLS segment.',
   zhDesc:'输入一组已知的播放时刻与 33 位 MPEGTS 参考值，把带显式时间映射的分片对齐为本地复核副本。保留完整区间并平移有效行内时间；不用于替换原分片。',
   evidence:[hls+'#section-3.5',vtt+'#webvtt-cue-timings',vtt+'#webvtt-cue-timestamp'],
   fields:[f('reference','Known MPEGTS reference (90 kHz ticks)','900000'),f('elapsed','Presentation time of that reference','00:10.000'),
    f('source','Segment WebVTT with explicit X-TIMESTAMP-MAP','WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00.000,MPEGTS:900000\n\nintro\n00:00.500 --> 00:01.500 align:start\nA <00:01.000>line','area')],
   offlineInvalid:{key:'source',value:'WEBVTT'},
   quickDemos:{wrapExample,...syncExamples},
   isFictionalRun({source}){return [wrapExample.source,mappedClip].includes(String(source).replace(/\r\n?/g,'\n').trim());},
   validateVttFile:timedSegment,
   run:alignedWebVtt,
   expected:'WEBVTT\n\nintro\n00:00:10.500 --> 00:00:11.500 align:start\nA <00:00:11.000>line'},
  {id:'hls-webvtt-segment-cue-coverage',title:'HLS WebVTT segment cue coverage',zh:'HLS WebVTT 分片跨界字幕核对',
   desc:'Check that one HLS subtitle segment includes the original full cues that overlap its playback window. Find missing, boundary-clipped and extra cues without exporting captions or timestamps. Uses one already-aligned timeline.',
   zhDesc:'对照同一已对齐时间轴上的源字幕，检查一个 HLS 分片是否保留所有重叠字幕的完整区间。定位漏字幕、截断和多余记录；不导出正文或时刻。',
   evidence:[hls+'#section-3.5',vtt+'#webvtt-cue-timings','https://github.com/vidstack/player/issues/1688'],
   fields:[f('start','Segment start on the shared timeline','00:10.000'),f('end','Segment end on the shared timeline','00:15.000'),
    f('source','Normalized source WebVTT','WEBVTT\n\n00:09.000 --> 00:11.000\nAcross the start\n\n00:12.000 --> 00:14.000\nInside the segment\n\n00:15.000 --> 00:16.000\nNext segment','area'),
    f('segment','Normalized delivered segment WebVTT','WEBVTT\n\n00:10.000 --> 00:11.000\nAcross the start\n\n00:12.000 --> 00:14.000\nInside the segment','area')],
   quickDemos:crossingExamples,
   isFictionalRun({source}){return String(source).replace(/\r\n?/g,'\n').trim()===crossingTrack;},
   offlineInvalid:{key:'segment',value:'NOT WEBVTT'},
   validateVttFile(raw,key){coverageCues(raw,key==='segment'?'Segment':'Source');},
   run(input){
     const {expected,matched,findings}=segmentCoverage(input);
     const msg={clipped_at_boundary:'source line $a: clipped at the segment boundary (segment line $b).',
       clipped_start_only:'source line $a: start clipped at the segment boundary; end retained (segment line $b).',
       clipped_end_only:'source line $a: end clipped at the segment boundary; start retained (segment line $b).',
       missing_full_cue:'source line $a: full cue is missing.',extra_or_changed_cue:'segment line $b: unexpected or altered cue.'};
     return ['Expected overlapping cues: '+expected+'. Exact matches: '+matched+'. Findings: '+findings.length+'.',
       ...findings.slice(0,80).map(([a,b,issue])=>msg[issue].replace('$a',a).replace('$b',b)),
       ...(findings.length>80?['Showing the first 80 findings; download the CSV for the rest.']:[])].join('\n');
   },
   reviewCsv(input){
     return ['source_timing_line,segment_timing_line,issue',...segmentCoverage(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   expected:'Expected overlapping cues: 2. Exact matches: 1. Findings: 1.\nsource line 3: clipped at the segment boundary (segment line 3).'},
  {id:'webvtt-cue-time-order-review',title:'WebVTT cue time order review',zh:'WebVTT 字幕时间顺序核对',
   desc:'Find out-of-order WebVTT cue starts and ends that are not later than their starts. Accepts equal starts and overlapping cues; reports original timing-line numbers without quoting captions. Does not rewrite the file or test playback.',
   zhDesc:'按原始时间行定位开始顺序倒退及结束不晚于开始的 WebVTT 字幕。允许相同起点和时间重叠，不引用正文、不改写文件、不验证播放。',
   evidence:[vtt+'#webvtt-cue-timings','https://github.com/vjeux/mediabunny/pull/753','https://github.com/fossasia/voxbento/issues/1466',
     'https://github.com/bigbluebutton/bigbluebutton/issues/26894'],
   validateVttFile:cueOrderReview,
   fields:[f('source','Complete WebVTT document',cueOrderExample,'area')],
   isFictionalRun:({source})=>[cueOrderExample,cueCollisionExample].includes(String(source??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'')),
   reviewCsv({source}){return ['timing_line,related_timing_line,issue',...cueOrderFindings(source).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   run({source}){return cueOrderReview(source);},expected:'Cues: 3. Timing findings: 2.\nLine 6: start time is earlier than the preceding maximum at line 3.\nLine 10: end time must be later than start time.'},
  {id:'webvtt-export-cue-preservation-review',title:'WebVTT before/after export cue check',zh:'WebVTT 导出前后字幕保留核对',
   desc:'Compare two local WebVTT tracks by cue ID and timing. Optionally check for changed dialogue, markup or missing cue placement and alignment settings.',
   zhDesc:'本地按字幕标识符和时间对比两份 WebVTT，可另查正文、标记及字幕位置和对齐参数是否在导出时丢失。',
   evidence:[vtt+'#webvtt-cue-identifier',vtt+'#webvtt-cue-timings',vtt+'#webvtt-cue-settings-list','https://github.com/moritzbrantner/subtitle-merger/issues/100','https://github.com/smyhlin/Mikai-Ja-Nai/issues/378'],
   fields:[f('before','Original WebVTT',roundTripOriginal,'area'),f('after','Exported WebVTT',roundTripExport,'area'),f('payload','Compare cue text and inline markup','no'),f('layout','Compare literal cue placement and alignment settings','no')],
   quickDemos:{settingsRemoved:{before:layoutOriginal,after:layoutExport,layout:'yes',payload:'no'},settingsRetained:{before:layoutOriginal,after:layoutOriginal,layout:'yes',payload:'no'},
     sharedTimingPlacement:{before:sharedLayoutOriginal,after:sharedLayoutExport,layout:'yes',payload:'yes'},
     edgeWhitespaceTrimmed:{before:edgeOriginal,after:edgeTrimmed,layout:'no',payload:'yes'},
     edgeWhitespaceRetained:{before:edgeOriginal,after:edgeOriginal,layout:'no',payload:'yes'}},
   isFictionalRun({before,after}){
     const normal=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
     const presets=[roundTripOriginal,roundTripExport,layoutOriginal,layoutExport,sharedLayoutOriginal,sharedLayoutExport,edgeOriginal,edgeTrimmed].map(normal);
     return presets.includes(normal(before))&&presets.includes(normal(after));
   },
   validateVttFile:roundTripTrack,discardPriorOnFile:true,offlineInvalid:{key:'after',value:'not a VTT'},
   run(input){
     const r=roundTripCues(input);
     if(!r.original&&!r.exported)return 'Both tracks contain no supported cues. Nothing to compare.';
     const msg={unique_id_retimed:(a,b)=>'Original line '+a+' → export line '+b+': unique ID retained with changed timing.',
       cue_payload_changed:(a,b)=>'Original line '+a+' → export line '+b+': matching ID and timing, but cue text or markup differs.',
       unique_id_retimed_payload_changed:(a,b)=>'Original line '+a+' → export line '+b+': unique ID retained with changed timing and cue text or markup.',
       cue_placement_removed:(a,b)=>'Original line '+a+' → export line '+b+': cue placement settings removed.',
       cue_placement_added:(a,b)=>'Original line '+a+' → export line '+b+': cue placement settings added.',
       cue_placement_changed:(a,b)=>'Original line '+a+' → export line '+b+': cue placement settings changed.',
       cue_placement_pair_ambiguous:a=>'Original line '+a+': unresolved placement pairing in a repeated ID and timing or shared anonymous timing group.',
       original_not_matched:a=>'Original timing line '+a+': no matching cue in the export.',
       export_not_matched:(a,b)=>'Export timing line '+b+': no matching cue in the original.'};
     return ['Original cues: '+r.original+'. Export cues: '+r.exported+'. Exact ID-and-timing matches: '+r.matched+'. Findings: '+r.findings.length+'.',
       ...(r.originalArrows||r.exportArrows?['Separate playback warning: raw timing arrows inside cue blocks (original: '+r.originalArrows+'; export: '+r.exportArrows+'). Matching cue counts do not rule out missing text. Locate these lines with the raw-arrow check.']:[]),
       ...(r.compare?['Text and inline markup comparison is on; review any expected edits.']:[]),
       ...(r.compareLayout?['Literal cue placement comparison is on; this does not test playback or regional definitions.']:[]),
       ...r.findings.slice(0,80).map(([a,b,k])=>msg[k](a,b)),
       ...(r.findings.length>80?['Showing the first 80 findings; download the CSV for the rest.']:[])].join('\n');
   },
   reviewCsv(input){return ['original_timing_line,export_timing_line,issue',...roundTripCues(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Original cues: 2. Export cues: 2. Exact ID-and-timing matches: 1. Findings: 2.\nOriginal timing line 4: no matching cue in the export.\nExport timing line 8: no matching cue in the original.'},
  {id:'webvtt-cue-identifier-uniqueness-review',title:'WebVTT cue identifier uniqueness review',zh:'WebVTT 字幕标识符重复检查',
   desc:'Review exact, case-sensitive cue identifiers in a local or pasted WebVTT document. Report original line numbers for repeats; skips NOTE, STYLE and REGION blocks and does not include identifiers or cue text in the result. Not a complete WebVTT validator.',
   zhDesc:'打开本地或粘贴 WebVTT，按字面及大小写检查字幕标识符重复行；跳过 NOTE、STYLE、REGION，不输出标识符或字幕正文，不做完整校验。',
   evidence:[vtt+'#webvtt-cue-identifier'],
   validateVttFile:identifierReview,
   runWithLocalPositions:identifierPositions,
   reviewCsv({source}){
     return 'repeat_line,first_line\r\n'+identifierFindings(source).duplicates.map(row=>row.join(',')+'\r\n').join('');
   },
   isFictionalRun({source}){
     const text=String(source??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
     return /^WEBVTT\n\n1\n00:00\.000 --> 00:01\.000\nPart A caption\n\n[12]\n00:01\.000 --> 00:02\.000\nPart B caption$/.test(text);
   },
   fields:[f('source','Complete WebVTT document','WEBVTT\n\nintro\n00:00.000 --> 00:01.000\nFirst caption\n\nintro\n00:01.000 --> 00:02.000\nSecond caption','area')],
   run({source}){return identifierReview(source);},expected:'Cues: 2. With identifiers: 2. Repeated occurrences: 1.\nLine 7 repeats the identifier first used at line 3.'},
  {id:'webvtt-cue-written-line-budget',title:'WebVTT written lines and characters-per-line check',zh:'WebVTT 行数与每行字符预算核对',
   desc:'Check one local WebVTT export against separate written-line and characters-per-line limits. Reports original positions only; no caption rendering or rewriting.',
   zhDesc:'本地打开 WebVTT，分别核对每条字幕的书写行数和每行字符上限。只报告原始位置，不模拟播放器换行或改写字幕。',
   evidence:[vtt+'#cue-payload','https://github.com/NapkinStack/kitokey/issues/1029','https://github.com/bfidelin/subtitle-fusion/issues/13'],
   fields:[f('source','Complete WebVTT document',lineBudgetSample,'area'),f('maxLines','Maximum written lines per cue','2','number'),f('maxChars','Maximum code points per written line','42','number')],
   quickDemos:{
     mixedWidth:{source:partialBudget,maxLines:'2',maxChars:'5'},
     withinWidth:{source:partialBudget,maxLines:'2',maxChars:'10'},
     reflowed:{source:lineBudgetRepaired,maxLines:'2',maxChars:'42'}
   },
   repairedFixture:lineBudgetRepaired,validateVttFile(source){scanCues(source,()=>{});},discardPriorOnFile:true,offlineInvalid:{key:'source',value:'not a VTT'},
   isFictionalRun({source}){return [lineBudgetSample,lineBudgetRepaired,partialBudget].includes(String(source??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd());},
   run:lineBudgetReport,
   reviewCsv(input){return 'timing_line,payload_line,issue\r\n'+lineBudgetReview(input).hits.map(row=>row.slice(0,3).join(',')+'\r\n').join('');},
   expected:'Cue blocks: 2; line counts checked: 2; widths checked: 2. Findings: 2.\nTiming line 3: written line count exceeds the selected limit (3).\nTiming line 8 / text line 9: text code points exceed the selected line limit (50).\nCounts written lines and code points, not player wrapping, pixel width or reading speed.'},
  {id:'webvtt-cue-payload-arrow-review',title:'WebVTT raw arrow in cue text check',zh:'WebVTT 字幕正文时间箭头误用检查',
   desc:'Find raw timing arrows inside WebVTT cue bodies before a player can drop the text. Open one local file or paste it; report only original line numbers, not caption text. Does not rewrite the file.',
   zhDesc:'找出 WebVTT 字幕正文中未转义的时间分隔符，避免播放器吞掉字幕。从本地打开或粘贴，只报告原始行号，不输出正文或改写文件。',
   evidence:[vtt+'#cue-payload','https://github.com/GetSteno/Steno/issues/214'],
   fields:[f('source','Complete WebVTT document',rawArrowExample,'area')],
   validateVttFile:payloadArrows,discardPriorOnFile:true,offlineInvalid:{key:'source',value:'not a VTT'},
   run({source}){
     const {blocks,hits}=payloadArrows(source);
     return ['Cue blocks scanned: '+blocks+'. Payload lines with a raw arrow: '+hits.length+'.',
       ...hits.slice(0,80).map(([timing,line,issue])=>'Line '+line+' (preceding block timing line '+timing+'): '+(issue==='possible_missing_cue_separator'?'looks like another timing line; check for a missing blank separator before changing it.':'raw arrow inside the block; confirm it belongs to cue text before escaping it.')),
       ...(hits.length>80?['Showing the first 80 lines; the CSV includes all findings.']:[])].join('\n');
   },
   reviewCsv({source}){return ['timing_line,payload_line,issue',...payloadArrows(source).hits.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Cue blocks scanned: 2. Payload lines with a raw arrow: 1.\nLine 4 (preceding block timing line 3): raw arrow inside the block; confirm it belongs to cue text before escaping it.'},
  {id:'webvtt-cue-layout-setting-review',title:'WebVTT cue layout setting review',zh:'WebVTT 字幕位置和区域设置核对',
   desc:'Check a WebVTT file or one set of cue settings for duplicates, invalid percentages or alignments, and settings that override a region. This is an authoring check, not a rendering preview or a region definition lookup.',
   zhDesc:'核对整份 WebVTT 文件或单条字幕的布局设置：重复字段、无效百分比或对齐，以及阻止使用区域的参数。不模拟渲染或查找区域定义。',
   evidence:[vtt+'#webvtt-cue-settings-list',vtt+'#webvtt-cue-setting'],
   fields:[f('settings','Complete WebVTT track or settings after one end timestamp','region:lower line:75% position:110%,center line:80%','area')],
   suppressedRegion,regionControl:regionRefFixed,discardPriorOnFile:true,
   validateVttFile(text){layoutReport(text,true);},
   isFictionalRun({settings}){return layoutSamples.includes(String(settings??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd());},
   run({settings}){return layoutReport(settings).text;},
   reviewCsv({settings}){
     return ['timing_line,setting_index,issue',...layoutReport(settings).rows.map(r=>r.join(','))].join('\r\n')+'\r\n';
   },
   expected:'Settings: 4. Findings: 3.\nSetting 3: invalid position value.\nSetting 4: duplicate line setting.\nRegion association is suppressed by valid line setting(s).'},
  {id:'webvtt-region-reference-review',title:'WebVTT REGION reference check',zh:'WebVTT 字幕区域引用核对',
   desc:'Check one WebVTT track for missing, ambiguous or late REGION definitions. Match exact IDs across blocks and cue timing lines. Does not validate other layout settings or show player placement.',
   zhDesc:'本地核对整份 WebVTT 的区域 ID，找出未定义、重复或放在首条字幕之后的 REGION。区分大小写，不验证其他布局参数或播放器定位。',
   evidence:[vtt+'#collect-webvtt-region-settings',vtt+'#webvtt-region-identifier-setting','https://github.com/yama6a/subtitle-toolbox-php/issues/452','https://github.com/asticode/go-astisub/issues/165'],
   fields:[f('source','Complete WebVTT document',regionRefFixture,'area')],
   repairedFixture:regionRefFixed,validateVttFile:regionRefs,discardPriorOnFile:true,offlineInvalid:{key:'source',value:'not a VTT'},
   isFictionalRun({source}){return layoutSamples.includes(String(source??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd());},
   run({source}){
     const {cues,refs,hits}=regionRefs(source);
     return ['Cue blocks: '+cues+'. With region settings: '+refs+'. Findings: '+hits.length+'.',
       ...hits.slice(0,80).map(([line,related,key])=>'Line '+line+': '+regionProblems[key]+(related?' First definition: line '+related+'.':'')),
       ...(hits.length>80?['Showing 80 findings; download the CSV for all positions.']:[])].join('\n');
   },
   reviewCsv({source}){return 'source_line,first_region_line,issue\r\n'+regionRefs(source).hits.map(row=>row.join(',')+'\r\n').join('');},
   expected:'Cue blocks: 1. With region settings: 1. Findings: 1.\nLine 6: Cue region has no matching earlier REGION id (case-sensitive).'},
  {id:'hls-live-media-sequence-advance',title:'HLS live media-sequence advance review',zh:'HLS 直播媒体序号推进复核',
   desc:'Check that an HLS Media Playlist’s first media sequence advances by the number of segments removed from the head. Use adjacent snapshots of the same variant. Does not identify segments across renditions or fetch the playlist.',
   zhDesc:'用同一码流相邻快照核对首媒体序号，应按头部移除的段数递增。不跨码流匹配分段，也不联网读列表。',
   evidence:[hls+'#section-6.2.2'],
   fields:[f('before','Previous EXT-X-MEDIA-SEQUENCE','941'),f('removed','Segments removed from the head','3'),f('after','Readback EXT-X-MEDIA-SEQUENCE','943')],
   run({before,removed,after}){
     const old=int(before,'Previous sequence'),count=int(removed,'Removed segments'),next=int(after,'Readback sequence'),expected=old+count;
     if(expected>u64)throw Error('Advance exceeds the unsigned 64-bit range. Sequence values must not wrap.');
     return 'Expected first sequence: '+expected+'.\n'+(next===expected?'Readback matches.':next<old?'Readback decreases instead of advancing.':'Readback differs by '+(next>expected?'+':'')+(next-expected)+'.');
   },
   expected:'Expected first sequence: 944.\nReadback differs by -1.'},
  {id:'hls-discontinuity-anchor-readback',title:'HLS discontinuity anchor readback',zh:'HLS 不连续锚点序号核对',
   desc:'Compare one already matched segment across two playlists using each discontinuity sequence base plus preceding discontinuity tags. Segment time or content must be paired independently; equal counters do not prove synchronization.',
   zhDesc:'对已经独立匹配的同一分段，比较两路不连续序号基值加前置标签数。序号相同不能证明音画同步。',
   evidence:[hls+'#section-6.2.1'],
   fields:[f('baseA','Playlist A discontinuity base (0 if absent)','2'),f('tagsA','A tags before segment URI','3'),
     f('baseB','Playlist B discontinuity base (0 if absent)','4'),f('tagsB','B tags before segment URI','0')],
   run({baseA,tagsA,baseB,tagsB}){
     const a=int(baseA,'A base')+int(tagsA,'A preceding tags'),b=int(baseB,'B base')+int(tagsB,'B preceding tags');
     if(a>u64||b>u64)throw Error('Discontinuity number exceeds the supported integer range.');
     return 'A discontinuity sequence: '+a+'.\nB discontinuity sequence: '+b+'.\n'+(a===b?'Sequence numbers match.':'Sequence numbers differ for the supplied anchor.');
   },
   expected:'A discontinuity sequence: 5.\nB discontinuity sequence: 4.\nSequence numbers differ for the supplied anchor.'},
  {id:'hls-live-window-removal-budget',title:'HLS live window removal budget',zh:'HLS 直播窗口删段余量',
   desc:'Check how many leading segments can be removed from a live playlist with no ENDLIST while retaining at least three target durations. Paste current EXTINF durations oldest first. This only checks duration and does not authorize removal.',
   zhDesc:'填未结束直播列表的目标时长与从旧到新的 EXTINF 时长，核对在保留至少 3 倍目标时长下最多可从头删几段。仅检时长。',
   evidence:[hls+'#section-6.2.2'],
   fields:[f('target','EXT-X-TARGETDURATION in seconds','6'),f('durations','Current EXTINF values, oldest first','5.980\n6.000\n6.000\n6.000\n6.000','area')],
   run({target,durations}){
     const t=int(target,'Target duration',100000n);
     if(!t)throw Error('Target duration must be positive.');
     const a=rows(durations).map(([v,i])=>seconds(v,'Line '+i)),floor=t*3000000n;
     if(a.some(v=>!v))throw Error('All supplied EXTINF durations must be positive.');
     let remaining=a.reduce((x,y)=>x+y,0n),removed=0;
     if(remaining<floor)return 'Current window is already below '+fmt(floor)+' s. No leading removal fits.';
     while(removed<a.length&&remaining-a[removed]>=floor)remaining-=a[removed++];
     return 'Duration-only removal budget: '+removed+' leading segment(s).\nRemaining duration after removal: '+fmt(remaining)+' s (minimum '+fmt(floor)+' s).';
   },
   expected:'Duration-only removal budget: 2 leading segment(s).\nRemaining duration after removal: 18.000 s (minimum 18.000 s).'},
  {id:'hls-variant-bandwidth-aggregate',title:'HLS variant bandwidth aggregate readback',zh:'HLS 主列表带宽总量复核',
   desc:'For a fully encoded variant, compare a declared aggregate bandwidth value with the largest sum across all supplied playable combinations. Each line is a comma-separated set of measured stream rates in bps. Use either peak consistently or average consistently, never both.',
   zhDesc:'对全部编码完成的变体，从各可播放组合的测量码率和中取最大值，与主列表声明值比对。逗号分隔各流 bps；峰值和平均值不要混用。',
   evidence:[hls+'#section-4.3.4.2'],
   fields:[f('declared','Declared BANDWIDTH or AVERAGE-BANDWIDTH (bps)','2150000'),f('groups','Separate playable combinations, bps per stream','2000000,96000\n2000000,192000','area')],
   run({declared,groups}){
     const actual=int(declared,'Declared bandwidth');
     if(!actual)throw Error('Declared bandwidth must be positive.');
     let peak=0n,line=0;
     for(const [r,i] of rows(groups)){
       const a=r.split(',');
       if(a.length>64)throw Error('Line '+i+' has more than 64 streams.');
       const s=a.reduce((n,x)=>n+int(x,'Line '+i+' stream rate'),0n);
       if(!s||s>u64)throw Error('Invalid sum for line '+i+'.');
       if(s>peak){peak=s;line=i;}
     }
     return 'Largest supplied aggregate: '+peak+' bps (line '+line+').\nDeclared minus aggregate: '+(actual>peak?'+':'')+(actual-peak)+' bps.';
   },
   expected:'Largest supplied aggregate: 2192000 bps (line 2).\nDeclared minus aggregate: -42000 bps.'},
  {id:'hls-program-date-time-anchor-drift',title:'HLS program-date-time anchor drift',zh:'HLS 节目日期时间锚点差值',
   desc:'Compare the wall-clock difference between two explicit program-date-time anchors against elapsed media seconds from an independent timeline. Use the same continuous section; no inferred tags, no media timecode rounding or sync verdict.',
   zhDesc:'比较两个显式节目时间锚的时钟差与独立时间线记录的经过秒数。限同一连续段，不推算缺失标签或直接作同步判定。',
   evidence:[hls+'#section-4.3.2.6',hls+'#section-6.2.1'],
   fields:[f('first','First EXT-X-PROGRAM-DATE-TIME value','2026-12-04T10:00:00.000+0200'),
     f('second','Later EXT-X-PROGRAM-DATE-TIME value','2026-12-04T08:00:12.040Z'),f('elapsed','Independent elapsed media seconds','12.000')],
   run({first,second,elapsed}){
     const a=wall(first,'First anchor'),b=wall(second,'Later anchor'),m=seconds(elapsed,'Elapsed time');
     if(b<a)throw Error('Later anchor is earlier on the wall clock.');
     return 'Wall-clock elapsed: '+fmt(b-a)+' s.\nWall-clock minus media elapsed: '+((b-a)>m?'+':'')+fmt(b-a-m)+' s.';
   },
   expected:'Wall-clock elapsed: 12.040 s.\nWall-clock minus media elapsed: +0.040 s.'},
  {id:'webvtt-track-inline-timestamp-review',title:'WebVTT full-track inline timestamp review',zh:'WebVTT 整轨行内时间标签核对',
   desc:'Locate karaoke timestamp tags that match or cross cue boundaries, fail to increase, or are malformed in a complete local WebVTT track. Download original positions only. Does not apply HLS offsets, validate other markup or test playback.',
   zhDesc:'本地检查完整 WebVTT 文件，定位等于或越出字幕边界、非严格递增或格式异常的卡拉 OK 行内时间标签。报告只含位置，不应用 HLS 偏移、不校验其他标记、不测试播放。',
   evidence:[vtt+'#webvtt-cue-timestamp','https://github.com/Zelenov/capt-rust/issues/3','https://github.com/afterlab/bloom/issues/776'],
   fields:[f('source','Complete WebVTT track (up to 120,000 characters)',inlineTrackDemo,'area')],
   quickDemos:trackTrials,repairedFixture:inlineTrackControl,
   angleFixtures:{raw:inlineAngleRaw,escaped:inlineAngleEscaped},
   isFictionalRun({source}){return [inlineTrackDemo,inlineTrackControl,...Object.values(trackTrials).map(x=>x.source)].includes(String(source??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,''));},
   validateVttFile(source){inlineTrackReview(source);},discardPriorOnFile:true,offlineInvalid:{key:'source',value:'not a VTT'},
   run({source}){
     const r=inlineTrackReview(source);
     return ['Cues: '+r.cues+'. Timestamp candidates: '+r.tags+'. Findings: '+r.findings.length+'.',
       ...r.crowded.slice(0,20),...(r.crowded.length>20?['Showing capacity hints for the first 20 affected cues.']:[]),
       ...r.findings.slice(0,80).map(([timing,line,col,key])=>'Line '+line+', column '+col+' (cue timing line '+timing+'): '+inlineTrackMessages[key]+'.'),
       ...(r.findings.length>80?['Showing the first 80; download the CSV for all positions.']:[])].join('\n');
   },
   reviewCsv({source}){return ['cue_timing_line,payload_line,utf16_column,issue',...inlineTrackReview(source).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Cues: 2. Timestamp candidates: 4. Findings: 2.\nLine 4, column 1 (cue timing line 3): timestamp must be strictly inside the cue.\nLine 8, column 6 (cue timing line 6): timestamp must exceed all earlier timestamps in this cue.'},
  {id:'webvtt-inline-timestamp-window',title:'WebVTT inline cue timestamp window',zh:'WebVTT 行内时间标签边界核对',
   desc:'Check karaoke timestamps before handing off or remuxing a WebVTT cue. Paste one cue block (timing line and text, with optional cue ID), not a whole track. Leave it blank to enter times manually. Timestamps must increase strictly inside the cue; this does not validate other markup or test playback.',
   zhDesc:'交付或重新封装前，粘贴一段 WebVTT 字幕（可带编号、时间行及正文，不含整轨），或手填时间值。行内时间必须在字幕起止之间严格递增；不校验其他标记或播放效果。',
   evidence:[vtt+'#webvtt-cue-timestamp'],
   fields:[f('block','Paste one cue block (optional; overrides manual fields)','','area'),
     f('start','Manual cue start','00:10.000'),f('end','Manual cue end','00:13.000'),
     f('inline','Manual inline timestamps in appearance order','<00:10.000>\n<00:12.000>\n<00:11.900>','area')],
   quickDemos:cueTrials,
   isFictionalRun({block}){return [inlineCueDemo,...Object.values(inlineTrials)].includes(String(block??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd());},
   run({start,end,inline,block}){
     const raw=String(block??'');
     if(raw.length>50000)throw Error('Paste at most 50,000 characters for one cue.');
     const pasted=!!raw.trim(), entries=[];
     if(pasted){
       const lines=raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
       while(lines.length&&!lines.at(-1).trim())lines.pop();
       const direct=cueTimingLine.exec(lines[0]||'');
       const timing=direct||
         (!/^(?:WEBVTT|NOTE|STYLE|REGION)(?:[ \t]|$)/.test(lines[0])&&lines[0].trim()&&!lines[0].includes('-->')&&cueTimingLine.exec(lines[1]||''));
       if(!timing)throw Error('Paste one cue beginning with its timing line or optional ID, without a WEBVTT header.');
       const offset=direct?1:2;
       if(lines.length<=offset||lines.slice(offset).some(line=>!line.trim()||line.includes('-->')))
         throw Error('Paste one cue with text and no internal blank lines or additional timing lines.');
       [,start,end]=timing;
       for(const {i,col,value,close,nested} of inlineCandidates(lines.slice(offset))){
         const label='Line '+(offset+i+1)+', column '+col;
         if(nested){entries.push([null,label]);}
         else{
           if(!close||value!==value.trim())throw Error(label+' needs a complete WebVTT timestamp tag.');
           entries.push([value,label]);
         }
         if(entries.length>1000)throw Error('Check at most 1,000 inline timestamps in one cue.');
       }
     }else{
       for(const [line,i] of rows(inline))entries.push([/^<[^>]+>$/.test(line)?line.slice(1,-1):line,'Line '+i]);
     }
     const a=cue(start,'Cue start'),b=cue(end,'Cue end');
     if(b<=a)throw Error('Cue end must be later than start.');
     const issues=[];
     let last=null,parsed=0;
     for(const [value,label] of entries){
       if(value===null){issues.push(label+': '+inlineTrackMessages.timestamp_after_unclosed_angle+'.');continue;}
       parsed++;
       const t=cue(value,label);
       if(t<=a||t>=b)issues.push(label+': timestamp is not strictly inside the cue.');
       if(last!==null&&t<=last)issues.push(label+': timestamp does not increase.');
       if(last===null||t>last)last=t;
     }
     const hint=capacityIssue(parsed,a,b);
     if(hint)issues.unshift(hint);
     if(!entries.length)return 'No inline timestamp tags found in the pasted cue.';
     return issues.join('\n')||'All '+entries.length+' supplied inline timestamps increase within the cue.';
   },
   expected:'Line 1: timestamp is not strictly inside the cue.\nLine 3: timestamp does not increase.'}
];
})();
