/* Browser/Node, dependency-free. Reports omit all subtitle text. */
'use strict';
const CaptionPreflight = (() => {
  const MAX_BYTES = 512 * 1024, MAX_BLOCKS = 5000;
  const sample = '1\n00:00:01,000 --> 00:00:03,000\nA quiet street.\n\n2\n00:00:02,750 --> 00:00:04,000\nThe camera pans across the empty square as morning breaks.\n\n3\n00:00:04,000 --> 00:00:06,500\nThe market opens.\n';
  // A byte-order mark is unambiguous; legacy code pages are not. Never silently
  // replace undecodable bytes: doing so can change the measured character count.
  const encodingSample = '1\r\n00:00:00,000 --> 00:00:02,000\r\nCafé — 東京.\r\n\r\n2\r\n00:00:02,000 --> 00:00:04,000\r\nRésumé: £12.\r\n';
  const replacementSample = '1\r\n00:00:00,000 --> 00:00:02,000\r\nCaf\uFFFD is the fictional example.\r\n';
  const lateAccentSample = [
    'Welcome to the fictional practice session.',
    'Open the project and check the title.',
    'Leave a moment for the opening card.',
    'Move on when the next slide appears.',
    'Check the spelling in the final caption.',
    'The example ends with a menu price.',
    'Café — €5.'
  ].map((line,i)=>{
    const time = seconds => '00:00:'+String(seconds).padStart(2,'0')+',000';
    return [i+1,time(i*2)+' --> '+time(i*2+2),line].join('\r\n');
  }).join('\r\n\r\n')+'\r\n';
  const ceilingSample='1\n00:00:01,000 --> 00:00:08,000\nAt the limit.\n\n2\n00:00:09,000 --> 00:00:16,001\nOne millisecond over.';
  const checklistSample = '1\n00:00:08,000 --> 00:00:11,200\nThe Beacon Gate indicator is green.\n\n2\n00:00:11,320 --> 00:00:11,920\nCheck Bay 4.';
  const checklistRevised = '1\n00:00:08,000 --> 00:00:11,200\nThe Beacon Gate indicator\nis green.\n\n2\n00:00:11,350 --> 00:00:12,100\nCheck Bay 4.';
  const lineCountSample = '1\n00:00:01,000 --> 00:00:04,000\nBring the blue\ncase to\nBay 4.';
  const lineCountRevised = '1\n00:00:01,000 --> 00:00:04,000\nBring the blue\ncase to Bay 4.';
  const repeatedBlockSample = '7\n00:00:01,000 --> 00:00:03,000\nThe first gate is open.\n\n7\n00:00:04,000 --> 00:00:06,000\nThe second gate is shut.';
  const separatorExample = '1\n00:00:01,000 --> 00:00:02,500\nBonjour.\n\n2\n00:00:03,000 --> 00:00:04,000\nÀ bientôt.';
  const japaneseLine = '1\n00:00:01,000 --> 00:00:03,000\n展示の準備が終わったら、入口の案内を交換し、来場者用の照明を点けてください。';
  const japaneseWrapped = japaneseLine.replace('交換し、来場者','交換し、\n来場者');
  const collapsedDurationSample = '1\n00:00:01,000 --> 00:00:02,000\nStart.\n\n2\n00:00:03,000 --> 00:00:03,000\nCheck.';
  const sameStartReversed = "1\n00:00:02,000 --> 00:00:01,999\nFirst voice.\n\n2\n00:00:02,000 --> 00:00:05,000\nSecond voice.\n\n3\n00:00:07,000 --> 00:00:08,000\nLater.";
  const mixedDurationSample = collapsedDurationSample+'\n\n3\n00:00:05,000 --> 00:00:04,900\nReview.';
  const positiveDurationSample = collapsedDurationSample.replace('--> 00:00:03,000','--> 00:00:04,000');
  const readingGapSample = '1\n00:00:00,000 --> 00:00:00,250\nYes.\n\n2\n00:00:01,250 --> 00:00:01,800\nThe Beacon Gate indicator is green.\n\n3\n00:00:01,900 --> 00:00:03,000\nStand by.';
  const readingGapRevised = readingGapSample.replace('00:00:00,250','00:00:00,700').replace('indicator is green.','indicator\nis green.');
  const overlapSample = '1\n00:00:01,000 --> 00:00:03,000\nBring the chart.\n\n2\n00:00:02,750 --> 00:00:05,000\nSet it here.';
  const touchingSample = overlapSample.replace('00:00:02,750', '00:00:03,000');
  const blinkGapSample = overlapSample.replace('00:00:02,750', '00:00:03,040');
  const nestedOverlapSample = '1\n00:00:01,000 --> 00:00:05,000\nKeep watching.\n\n2\n00:00:02,000 --> 00:00:02,500\nWait.\n\n3\n00:00:03,000 --> 00:00:06,000\nGo now.';
  const frameGapRoundingSample = '1\n00:00:00,000 --> 00:00:01,000\nOpen.\n\n2\n00:00:01,083 --> 00:00:02,083\nPause.\n\n3\n00:00:02,167 --> 00:00:03,167\nClose.';
  const stackedSample = nestedOverlapSample.replace('00:00:02,500','00:00:04,000');
  const sampleText = text => text.replace(/^\uFEFF/u,'').replace(/\r\n?/gu,'\n').replace(/\n+$/u,'');
  const emojiSplit='1\n00:00:01,000 --> 00:00:04,000\nLin: 新品 Kit「👩\u200d\n💻」です。';
  const emojiJoined='1\n00:00:01,000 --> 00:00:04,000\nLin: 新品 Kit\n「👩\u200d💻」です。';
  const knownSamples = new Set([
    emojiSplit,
    emojiJoined,
    '1\n00:00:01,000 --> 00:00:03,000\nASCII TEST 123\n\n2\n00:00:04,000 --> 00:00:06,000\nทดสอบภาษาไทย',
    ceilingSample, sample, encodingSample, replacementSample, lateAccentSample, checklistSample, checklistRevised, lineCountSample, lineCountRevised, repeatedBlockSample, japaneseLine, japaneseWrapped,
    separatorExample,separatorExample.replace('Bonjour.\n\n','Bonjour.\n'),collapsedDurationSample,positiveDurationSample,mixedDurationSample,sameStartReversed,readingGapSample,readingGapRevised,frameGapRoundingSample,overlapSample,touchingSample,blinkGapSample,nestedOverlapSample,stackedSample,
    '1\n00:00:00,000 --> 00:00:02,000\nCafé — €5.',
    '1\n00:00:00,000 --> 00:00:02,000\nمرحبًا بالعالم.'
  ].map(sampleText));
  const isExample = text => text.length <= 2048 && knownSamples.has(sampleText(text));
  const newlines=text=>text.match(/\n/g)?.length||0;
  function blockSpans(raw){
    const normalized=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'),startTrimmed=normalized.trimStart(),body=startTrimmed.trimEnd();
    if(!body)return [];
    const blocks=[];
    let cursor=0,line=1+newlines(normalized.slice(0,normalized.length-startTrimmed.length));
    for(const gap of body.matchAll(/\n[ \t]*\n(?:[ \t]*\n)*/g)){
      const text=body.slice(cursor,gap.index),end=line+newlines(text);
      blocks.push({text,start:line,end});
      if(blocks.length>MAX_BLOCKS)return blocks;
      line=end+newlines(gap[0]);
      cursor=gap.index+gap[0].length;
    }
    blocks.push({text:body.slice(cursor),start:line,end:line+newlines(body.slice(cursor))});
    return blocks;
  }
  function inspectBlockSpan(raw,position){
    if(typeof raw!=='string'||raw.length>MAX_BYTES||!Number.isInteger(position)||position<1||position>MAX_BLOCKS)return null;
    return blockSpans(raw)[position-1]||null;
  }
  const inspectBlock=(raw,position)=>inspectBlockSpan(raw,position)?.text||'';
  const lineRange=({start,end})=>start===end?'line '+start:'lines '+start+'–'+end;
  // Only on a failed strict decode. In streaming mode an incomplete suffix
  // is legal until EOF, so the first rejected prefix identifies the bad byte.
  function utf8FailureLocation(bytes) {
    let good=0, bad=bytes.length+1;
    while(bad-good>1) {
      const end=Math.floor((good+bad)/2);
      try {
        new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,end),{stream:true});
        good=end;
      } catch { bad=end; }
    }
    let line=1;
    for(let i=0;i<good;i++) {
      if(bytes[i]===13 || (bytes[i]===10 && bytes[i-1]!==13)) line++;
    }
    return (good===bytes.length?'Incomplete sequence at end of file':'First invalid byte')+
      ' on line '+line+' (zero-based byte offset '+good+').';
  }
  function readFileBytes(input) {
    const b=input instanceof Uint8Array?input:new Uint8Array(input);
    if (b.byteLength>MAX_BYTES) throw Error('File is too large. Split it into batches of up to 512 KiB.');
    if ((b[0]===0xff && b[1]===0xfe && b[2]===0 && b[3]===0) || (b[0]===0 && b[1]===0 && b[2]===0xfe && b[3]===0xff)) throw Error('UTF-32 is not supported. Re-export a copy as UTF-8.');
    const label=b[0]===0xff && b[1]===0xfe?'UTF-16LE':b[0]===0xfe && b[1]===0xff?'UTF-16BE':'UTF-8';
    const bom=label!=='UTF-8'||(b[0]===0xef && b[1]===0xbb && b[2]===0xbf);
    let text;
    try {text=new TextDecoder(label,{fatal:true}).decode(b);}
    catch {
      if(label==='UTF-8') {
        const location=utf8FailureLocation(b);
        const error=Error('Cannot decode as UTF-8. '+location+' Legacy encodings such as Windows-1252 are not guessed. Reopen using the original encoding and export a UTF-8 copy.');
        error.code='INVALID_UTF8';
        error.byteLocation=location;
        throw error;
      }
      throw Error('Invalid '+label+' data. Re-export a UTF-8 copy from the source editor.');
    }
    if (text.includes('\u0000')) throw Error('Unexpected NUL bytes: this may be UTF-16 without a BOM or a binary file. Re-export a UTF-8 copy from the source editor.');
    return {text, encoding:label+(bom?' (BOM)':'')};
  }
  const timeRE = /^(\d{2,3}):([0-5]\d):([0-5]\d),(\d{3})$/;
  function ms(v) {
    const m = timeRE.exec(v);
    return m ? ((Number(m[1])*60+Number(m[2]))*60+Number(m[3]))*1000+Number(m[4]) : NaN;
  }
  // Check adjacent written lines only, never combine separate timed cues.
  const graphemes=typeof Intl!=='undefined' && typeof Intl.Segmenter==='function'
    ?new Intl.Segmenter('en',{granularity:'grapheme'}):null;
  function splitCluster(left,right){
    if(!graphemes||!left||!right||/\s$/u.test(left)||/^\s/u.test(right))return false;
    if(!/\u200d$/u.test(left)&&!/^([\u200d\u{1F1E6}-\u{1F1FF}]|\p{Mark}|\p{Emoji_Modifier})/u.test(right))return false;
    const parts=graphemes.segment(left+right);
    return typeof parts.containing==='function' && parts.containing(left.length)?.index<left.length;
  }
  const limits = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  function validateRuleNumbers(chars,speed,minGap,maxLines,minDuration,maxDuration) {
    if (!limits(chars,1,200) || !limits(speed,1,100)) throw Error('Enter whole-number limits: 1–200 characters per line and 1–100 characters per second.');
    if (!limits(minGap,0,10000)) throw Error('Enter a whole-number minimum gap from 0 to 10,000 ms. Use 0 to turn off this check.');
    if (!limits(maxLines,0,20)) throw Error('Enter a whole-number maximum of 0–20 lines per cue. Use 0 to turn off this check.');
    if (!limits(minDuration,0,60000)) throw Error('Enter a whole-number minimum cue duration from 0 to 60,000 ms. Use 0 to turn off this check.');
    if (!limits(maxDuration,0,60000)) throw Error('Enter a whole-number maximum cue duration from 0 to 60,000 ms. Use 0 to turn off this check.');
    if (maxDuration && maxDuration<minDuration) throw Error('Maximum cue duration must be at least the minimum, or 0 to disable it.');
  }
  const PROFILE_MAX_BYTES=2048;
  const PROFILE_FORMAT='kit-caption-preflight-limits-v1';
  const PROFILE_V2='kit-caption-preflight-limits-v2';
  const profileKeys=['format','chars','speed','minGap','maxLines','minDuration','requirePlainUtf8'];
  function decodeProfile(text) {
    if(typeof text!=='string'||new TextEncoder().encode(text).length>PROFILE_MAX_BYTES)throw Error('Choose a limits JSON file up to 2 KiB.');
    let data;
    try{data=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('Choose a valid Caption Preflight limits JSON file.');}
    const extended=data?.format===PROFILE_V2;
    const keys=extended?[...profileKeys,'maxDuration']:profileKeys;
    if(!data||typeof data!=='object'||Array.isArray(data)||(!extended&&data.format!==PROFILE_FORMAT)||
      Object.keys(data).length!==keys.length||!keys.every(key=>Object.hasOwn(data,key))||
      typeof data.requirePlainUtf8!=='boolean')throw Error('Expected only the reusable Caption Preflight limits for format v1 or v2.');
    const {chars,speed,minGap,maxLines,minDuration}=data;
    validateRuleNumbers(chars,speed,minGap,maxLines,minDuration,extended?data.maxDuration:0);
    // The validated profile is flat and scalar. JSON.parse collapses duplicate
    // members (including escaped names), so count separators outside strings.
    const members=text.replace(/"(?:[^"\\]|\\.)*"/g,'').split(':').length-1;
    if(members!==keys.length)throw Error('Repeated setting in limits JSON. Use each rule name only once.');
    return Object.fromEntries(keys.map(key=>[key,data[key]]));
  }
  function encodeProfile({chars,speed,minGap,maxLines,minDuration,requirePlainUtf8,maxDuration=0}) {
    const data=decodeProfile(JSON.stringify({format:maxDuration===0?PROFILE_FORMAT:PROFILE_V2,chars,speed,minGap,maxLines,minDuration,requirePlainUtf8,...(maxDuration===0?{}:{maxDuration})}));
    return JSON.stringify(data,null,2)+'\n';
  }
  function check(raw, chars=42, speed=20, fileEncoding='', minGap=0, maxLines=0, requirePlainUtf8=false, videoEnd='', minDuration=0, maxDuration=0) {
    validateRuleNumbers(chars,speed,minGap,maxLines,minDuration,maxDuration);
    videoEnd=String(videoEnd).trim();
    // Normalize the optional export duration only. SRT cues still require commas.
    // Split the integer seconds from the fraction: do not round a sub-ms end.
    const seconds=/^(\d{1,7})\.(\d{3})0{0,3}$/.exec(videoEnd);
    if(seconds && Number(seconds[1])<3600000){
      const whole=Number(seconds[1]);
      const pad=n=>String(n).padStart(2,'0');
      videoEnd=pad(Math.floor(whole/3600))+':'+pad(Math.floor(whole/60)%60)+':'+pad(whole%60)+','+seconds[2];
    }else{
      videoEnd=videoEnd.replace(/^(\d{2,3}:\d{2}:\d{2})\.(\d{3})0{0,3}$/,'$1,$2');
    }
    const videoEndMs=videoEnd?ms(videoEnd):0;
    if (videoEnd && !(videoEndMs>0)) throw Error('Enter a positive duration as HH:MM:SS,mmm or decimal seconds (11.900000). Use exact milliseconds without rounding, or leave it blank.');
    if (typeof raw !== 'string' || raw.length>MAX_BYTES || (!fileEncoding && new TextEncoder().encode(raw).length>MAX_BYTES)) throw Error('Use an SRT up to 512 KiB.');
    const nul=raw.indexOf('\u0000');
    if(nul!==-1){
      const line=raw.slice(0,nul).split(/\r\n|\r|\n/).length;
      throw Error('Unexpected NUL character on physical line '+line+'. Re-export the original subtitles as UTF-8 text, then check that copy.');
    }
    // Identify the response body, never a filename or an isolated word in dialogue.
    if(/^\uFEFF?WEBVTT(?=[ \t\r\n]|$)/.test(raw)){
      const error=Error('Cannot parse as SRT: the first line starts with a WEBVTT header. Check the delivered track, not just its filename. If SRT is required, export as SubRip; renaming or re-encoding the file is not a conversion.');
      error.code='WEBVTT_HEADER';
      throw error;
    }
    const blocks = blockSpans(raw);
    if (!blocks.length) throw Error('Choose a non-empty SRT or try the example.');
    if(blocks.length>MAX_BLOCKS) throw Error('Please split the file into batches of at most 5,000 cues.');
    const rows = [], cues = [], seen = new Set();
    let prior = -1, priorShortfall;
    for (let b=0;b<blocks.length;b++) {
      const block=blocks[b],lines=block.text.split('\n'), id=lines.shift().trim(), time=lines.shift() || '';
      const times=/^\s*(\S+)\s+-->\s+(\S+)\s*$/.exec(time);
      const timingInPayload=lines.findIndex(t=>/^\s*\d{2,3}:\d{2}:\d{2},\d{3}\s+-->/.test(t));
      if (!/^\d{1,10}$/.test(id) || !times || !Number.isFinite(ms(times[1])) || !Number.isFinite(ms(times[2])) || timingInPayload!==-1){
        const message='Cannot parse block '+(b+1)+' (physical '+lineRange(block)+').';
        if(timingInPayload!==-1){
          const error=Error(message+' Another timecode appears on line '+(block.start+2+timingInPayload)+'. Check whether a blank cue separator is missing.');
          error.code='TIMECODE_IN_BLOCK';
          throw error;
        }
        if(b>0 && !/^\d+$/.test(id) && !id.includes('-->') && !time.includes('-->')){
          const gap={start:blocks[b-1].end+1,end:block.start-1};
          throw Error(message+' Text follows blank-looking '+lineRange(gap)+'. If it belongs to the preceding cue, remove the blank line inside that cue in your editor. Otherwise check the new cue number and time range. Re-export and check the whole track.');
        }
        if(times && /^\d{1,10}$/.test(id)){
          const problems=[];
          for(const [side,value] of [['Start',times[1]],['End',times[2]]]){
            const parts=/^\d{2,3}:(\d{2}):(\d{2})([,.])\d{3}$/.exec(value);
            if(!parts)continue;
            if(+parts[1]>59)problems.push(side+' minutes must be 00–59.');
            if(+parts[2]>59)problems.push(side+' seconds must be 00–59.');
            if(parts[3]==='.')problems.push(side+' milliseconds need a comma, not a period.');
          }
          if(problems.length)throw Error(message+' Timing line '+(block.start+1)+': '+problems.join(' ')+' Verify HH:MM:SS,mmm against the editor timeline.');
        }
        throw Error(message+' Use numbered SRT blocks, HH:MM:SS,mmm timecodes, a blank line between cues, and no position settings.');
      }
      const start=ms(times[1]), end=ms(times[2]);
      const cue = {block:b+1, id, at:times[1], until:times[2], start, end};
      const flag=(rule,note)=>rows.push({block:b+1,id,at:cue.at,rule,note});
      if (seen.has(Number(id))) flag('Repeated cue number','Use block number to identify this occurrence.');
      seen.add(Number(id));
      if (start < prior) flag('Out-of-order start','This cue starts before the preceding file block.');
      if(priorShortfall && start===prior){
        priorShortfall.note+=' Block '+(b+1)+' (timing line '+(block.start+1)+') starts at the same time. Check whether the exporter cut the first cue to 1 ms before the next start. Compare both source end times.';
      }
      priorShortfall=undefined;
      prior=start;
      if(end<=start){
        flag('Nonpositive duration','Timing line '+(block.start+1)+': '+(end===start?'start and end are equal':'end is earlier than start by '+(start-end)+' ms')+'. CPS and overlap not evaluated for this cue.');
        rows[rows.length-1].durationMs=end-start;
        if(start-end===1)priorShortfall=rows[rows.length-1];
      }
      else cues.push(cue);
      if(end>start && end-start<minDuration) flag('Cue duration too short',(end-start)+' ms on screen; minimum '+minDuration+' ms.');
      if(maxDuration && end-start>maxDuration) flag('Cue duration too long',(end-start)+' ms on screen; maximum '+maxDuration+' ms. Over by '+(end-start-maxDuration)+' ms.');
      if(videoEndMs && end>videoEndMs) flag('Cue ends after video','Cue ends at '+times[2]+', '+(end-videoEndMs)+' ms after the entered video end.');
      const visible=lines.map(l=>l.replace(/<\/?(?:i|b|u)>/gi,''));
      const lengths=visible.map(l=>Array.from(l.trim()).length);
      const breaks=[];
      for(let i=1;i<visible.length;i++)if(splitCluster(visible[i-1],visible[i]))breaks.push(i);
      if(breaks.length)flag('Split character','Check the break after cue text '+(breaks.length===1?'line ':'lines ')+
        breaks.slice(0,5).join(', ')+(breaks.length>5?' and '+(breaks.length-5)+' more':'')+
        '. Joining adjacent lines forms a single grapheme across the break. Move the break outside it.');
      const total=lengths.reduce((a,n)=>a+n,0);
      if(!total) flag('Empty cue','No countable subtitle text.');
      const over=[];let overCount=0;
      for(const [i,n] of lengths.entries())if(n>chars){
        overCount++;
        if(over.length<5)over.push('Line '+(i+1)+': '+n+' characters');
      }
      if(overCount)flag('Long line',over.join('; ')+' (max '+chars+').'+
        (overCount>over.length?' '+(overCount-over.length)+' more '+(overCount-over.length===1?'line exceeds':'lines exceed')+' the limit.':''));
      if(maxLines && lines.length>maxLines) flag('Too many lines',lines.length+' written lines in this cue (max '+maxLines+').');
      if(end>start && total*1000>speed*(end-start)){
        const duration=end-start, required=Math.ceil(total*1000/speed);
        flag('Fast reading',total+' characters / '+(duration/1000).toFixed(3)+' s exceeds '+speed+' CPS.');
        // Keep the exported note stable. Only the local preview uses these numbers.
        cue.reading=rows[rows.length-1].reading={
          characters:total, durationMs:duration, capacity:Math.floor(speed*duration/1000),
          requiredMs:required, extraMs:required-duration
        };
      }
    }
    cues.sort((a,b)=>a.start-b.start||a.block-b.block);
    // Project only the CPS change. Never change the timestamps used for QA.
    cues.forEach((cue,i)=>{
      if(!cue.reading)return;
      const projectedEnd=cue.start+cue.reading.requiredMs;
      const next=cues[i+1];
      if(next){
        cue.reading.nextBlock=next.block;
        cue.reading.gapAfterMs=next.start-projectedEnd;
      }
      if(videoEndMs)cue.reading.videoRoomMs=videoEndMs-projectedEnd;
    });
    // A min-heap of active end times. A later, shorter cue must not
    // shorten the interval shared by the cues already on screen.
    const ends=[];
    let latest;
    for(const cue of cues){
      while(ends.length && ends[0]<=cue.start){
        const last=ends.pop();
        if(!ends.length)break;
        let i=0;
        while(i*2+1<ends.length){
          let child=i*2+1;
          if(child+1<ends.length && ends[child+1]<ends[child])child++;
          if(ends[child]>=last)break;
          ends[i]=ends[child];i=child;
        }
        ends[i]=last;
      }
      const priorActive=ends.length;
      let slot=ends.length;
      while(slot>0){
        const parent=(slot-1)>>1;
        if(ends[parent]<=cue.end)break;
        ends[slot]=ends[parent];slot=parent;
      }
      ends[slot]=cue.end;
      if(latest){
        const gap=cue.start-latest.end;
        if(gap<0){
          const sharedMs=ends[0]-cue.start;
          const note='Overlaps block '+latest.block+' (cue '+latest.id+') by '+Math.min(-gap,cue.end-cue.start)+' ms.';
          rows.push({block:cue.block,id:cue.id,at:cue.at,rule:'Time overlap',priorActive,sharedMs,
            partnerBlock:latest.block,pairUntil:latest.end<cue.end?latest.until:cue.until,
            pairMs:Math.min(latest.end,cue.end)-cue.start,
            note:priorActive>1?note+' '+priorActive+' prior cues still active at this start. These '+(priorActive+1)+' cues overlap for '+sharedMs+' ms.':note});
        }
        else if(gap<minGap) rows.push({block:cue.block,id:cue.id,at:cue.at,rule:'Short cue gap',gapMs:gap,note:gap+' ms after block '+latest.block+' (cue '+latest.id+'); minimum '+minGap+' ms.'});
      }
      if(!latest || cue.end>latest.end) latest=cue;
    }
    rows.sort((a,b)=>a.block-b.block);
    const utf8Gate=!requirePlainUtf8?'':!fileEncoding?'Not checked — select the original file':
      fileEncoding==='UTF-8'?'Pass — UTF-8 without BOM':'Fail — '+fileEncoding+' is not UTF-8 without BOM';
    return {count:blocks.length,rows,chars,speed,minGap,maxLines,sourceEncoding:fileEncoding||'Not inspected (text input)',utf8Gate,videoEnd,minDuration,maxDuration};
  }
  function report(r){
    const fields = [['block','cue','start','finding','detail','max_chars_per_line','max_chars_per_second','cues_checked','source_encoding','min_gap_ms','max_lines_per_cue']];
    if(r.utf8Gate)fields[0].push('utf8_without_bom_gate');
    if(r.videoEnd)fields[0].push('entered_video_end');
    if(r.minDuration)fields[0].push('min_cue_duration_ms');
    if(r.maxDuration)fields[0].push('max_cue_duration_ms');
    const lines=r.rows.length?r.rows:[{block:'',id:'',at:'',rule:r.utf8Gate?'No cue findings':'No findings',note:r.utf8Gate?'See the separate file-encoding requirement column.':'No findings within these checks.'}];
    for(const v of lines) fields.push([v.block,v.id,v.at,v.rule,v.note,r.chars,r.speed,r.count,r.sourceEncoding,r.minGap,r.maxLines,...(r.utf8Gate?[r.utf8Gate]:[]),...(r.videoEnd?[r.videoEnd]:[]),...(r.minDuration?[r.minDuration]:[]),...(r.maxDuration?[r.maxDuration]:[])]);
    return '\uFEFF'+fields.map(c=>c.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n')+'\r\n';
  }
  function handoff(r){
    const grouped=new Map();
    for(const row of r.rows){
      if(!grouped.has(row.block))grouped.set(row.block,[]);
      grouped.get(row.block).push(row);
    }
    const count=(n,label)=>n+' '+label+(n===1?'':'s');
    const lines=['SRT delivery check: '+count(r.count,'cue')+' checked; '+count(r.rows.length,'finding')+' in '+count(grouped.size,'block')+'.',
      'Limits used: '+r.chars+' characters per line, '+r.speed+' CPS. '+(r.minGap?'Minimum gap: '+r.minGap+' ms.':'Minimum gap check off.')];
    lines.push(r.maxLines?'Maximum lines per cue: '+r.maxLines+'.':'Lines-per-cue check off.');
    if(r.utf8Gate)lines.push('Required UTF-8 without BOM: '+r.utf8Gate+'.');
    if(r.videoEnd)lines.push('Entered video end: '+r.videoEnd+' (not read from media).');
    if(r.maxDuration)lines.push('Maximum cue duration: '+r.maxDuration+' ms.');
    if(r.minDuration)lines.push('Minimum cue duration: '+r.minDuration+' ms.');
    for(const rows of Array.from(grouped.values()).slice(0,20)){
      const {block,id,at}=rows[0];
      lines.push('Block '+block+' (cue '+id+', '+at+'): '+rows.map(x=>x.rule).join('; ')+'.');
    }
    if(grouped.size>20)lines.push('Showing the first 20 flagged blocks. See the QA CSV for the rest.');
    lines.push('Content, video sync and platform acceptance were not checked.');
    return lines.join('\n');
  }
  return {MAX_BYTES,PROFILE_MAX_BYTES,mixedDurationSample,ceilingSample,emojiSplit,emojiJoined,canCheckClusters:!!graphemes&&typeof graphemes.segment("").containing==="function",sample,encodingSample,replacementSample,lateAccentSample,checklistSample,checklistRevised,lineCountSample,lineCountRevised,repeatedBlockSample,japaneseLine,japaneseWrapped,overlapSample,touchingSample,blinkGapSample,nestedOverlapSample,stackedSample,isExample,readFileBytes,check,report,handoff,decodeProfile,encodeProfile,inspectBlock,inspectBlockSpan,lineRange};
})();
if(typeof module!=='undefined' && module.exports) module.exports=CaptionPreflight;
