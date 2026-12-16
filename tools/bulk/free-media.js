(() => {
'use strict';
const requireThat=(value,message)=>{if(!value)throw new Error(message)};
const field=(id,label,sample,type='text')=>[id,label,sample,type];
const modulus=8589934592n;
const rfc='https://www.rfc-editor.org/rfc/rfc8216.html';
function whole(value,label,max){
  const s=String(value??'').trim();
  requireThat(/^\d{1,12}$/.test(s)&&BigInt(s)<=max,label+' must be a non-negative integer ≤ '+max+'.');
  return BigInt(s);
}
function clock(value){
  const m=/^(?:(\d{2,6}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(value);
  requireThat(m,'Use a WebVTT timestamp: mm:ss.mmm or hh:mm:ss.mmm.');
  return ((BigInt(m[1]||'0')*60n+BigInt(m[2]))*60n+BigInt(m[3]))*1000n+BigInt(m[4]);
}
function attributes(s,n,keepQuotes=false){
  const out=new Map();
  while(s.length){
    const m=/^([A-Z0-9-]+)=("[^"\r\n]*"|[^,"\s]+)(,|$)/.exec(s);
    requireThat(m&&!out.has(m[1])&&!(m[3]&&m[0].length===s.length),'Invalid or repeated rendition attribute on line '+n+'.');
    const quoted=m[2][0]==='"';
    requireThat(!['GROUP-ID','NAME'].includes(m[1])||quoted,'GROUP-ID and NAME need quoted strings on line '+n+'.');
    out.set(m[1],quoted&&!keepQuotes?m[2].slice(1,-1):m[2]);
    s=s.slice(m[0].length);
  }
  return out;
}
const renditionTypes=['AUDIO','VIDEO','SUBTITLES','CLOSED-CAPTIONS'];
const groupDemo=[
  '#EXTM3U',
  '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio,main",NAME="English",URI="audio.m3u8"',
  '#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="captions",NAME="English",URI="captions.m3u8"',
  '#EXT-X-STREAM-INF:BANDWIDTH=450000,AUDIO="audio,main",SUBTITLES="captions",CLOSED-CAPTIONS=NONE',
  'video-low.m3u8',
  '#EXT-X-STREAM-INF:BANDWIDTH=900000,AUDIO="captions",SUBTITLES="missing"',
  'video-high.m3u8',
].join('\n');
function variantGroups(playlist){
  const text=String(playlist??'').replace(/^\uFEFF/,'');
  requireThat(text.length<=100000,'Limit the playlist to 100,000 characters.');
  const lines=text.split(/\r\n?|\n/);
  requireThat(lines[0]==='#EXTM3U','The first line must be #EXTM3U.');
  const groups=new Map(), variants=[];
  const quote=(s,label,line)=>{
    requireThat(s?.startsWith('"')&&s.length>2,label+' needs a non-empty quoted string on line '+line+'.');
    const value=s.slice(1,-1);
    requireThat(!value.includes('{$'),label+' uses a variable on line '+line+'; supply a resolved playlist.');
    return value;
  };
  for(const [index,row] of lines.entries()){
    const n=index+1;
    if(row.startsWith('#EXTINF:')||row.startsWith('#EXT-X-TARGETDURATION:'))
      throw Error('Line '+n+': use only the multivariant playlist, not a media playlist or a mix of both.');
    if(row.startsWith('#EXT-X-MEDIA:')){
      const a=attributes(row.slice(13),n,true),type=a.get('TYPE'), group=quote(a.get('GROUP-ID'),'GROUP-ID',n);
      requireThat(renditionTypes.includes(type),'Missing or invalid rendition TYPE on line '+n+'.');
      if(!groups.has(group))groups.set(group,new Set());
      groups.get(group).add(type);
    }else if(row.startsWith('#EXT-X-STREAM-INF:')){
      const a=attributes(row.slice(18),n,true),refs=new Map();
      const none=a.get('CLOSED-CAPTIONS')==='NONE';
      for(const type of renditionTypes){
        if(a.has(type)&&(type!=='CLOSED-CAPTIONS'||!none))refs.set(type,quote(a.get(type),type,n));
      }
      variants.push({n,refs,none});
    }
  }
  requireThat(variants.length,'No EXT-X-STREAM-INF variant tags found. Open the multivariant playlist.');
  const anyNone=variants.some(v=>v.none), findings=[];
  let checked=0;
  for(const {n,refs,none} of variants){
    for(const [type,id] of refs){
      checked++;
      const found=groups.get(id);
      if(!found)findings.push([n,type,'missing_group']);
      else if(!found.has(type))findings.push([n,type,'group_under_other_type']);
    }
    if(anyNone&&!none)findings.push([n,'CLOSED-CAPTIONS','inconsistent_none']);
  }
  return {variantCount:variants.length,checked,anyNone,findings};
}
const defaultDemo=[
  '#EXTM3U',
  '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="mix",NAME="English, stereo",LANGUAGE="en",DEFAULT=YES,AUTOSELECT=YES,URI="main.m3u8"',
  '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="mix",NAME="Alt",LANGUAGE="fr",DEFAULT=YES,AUTOSELECT=NO,URI="alt.m3u8"',
  '#EXT-X-STREAM-INF:BANDWIDTH=2150000,AVERAGE-BANDWIDTH=1850000,AUDIO="mix"',
  'video.m3u8',
].join('\n');
const correctedDefault=defaultDemo.replace('DEFAULT=YES,AUTOSELECT=NO','DEFAULT=NO,AUTOSELECT=NO');
const commentaryManual=correctedDefault.replace('NAME="Alt",LANGUAGE="fr"','NAME="Commentary",LANGUAGE="en"');
const commentaryAuto=commentaryManual.replace('AUTOSELECT=NO','AUTOSELECT=YES');
const isDefaultDemo=text=>[defaultDemo,correctedDefault,commentaryManual,commentaryAuto].includes(String(text).trim().replace(/\r\n?/g,'\n'));
function defaultReview(playlist){
      const text=String(playlist??'').replace(/^\uFEFF/,'');
      requireThat(text.length<=100000,'Limit the playlist to 100,000 characters.');
      const lines=text.split(/\r\n?|\n/),groups=new Map(),out=[],rows=[];
      requireThat(lines[0]==='#EXTM3U','The first line must be #EXTM3U.');
      let count=0;
      lines.forEach((line,index)=>{
        if(!line.startsWith('#EXT-X-MEDIA:'))return;
        const n=index+1,a=attributes(line.slice(13),n),type=a.get('TYPE'),group=a.get('GROUP-ID'),name=a.get('NAME');
        requireThat(['AUDIO','VIDEO','SUBTITLES','CLOSED-CAPTIONS'].includes(type)&&group&&name,'Missing or invalid TYPE, GROUP-ID or NAME on line '+n+'.');
        for(const key of ['DEFAULT','AUTOSELECT'])requireThat(!a.has(key)||['YES','NO'].includes(a.get(key)),'Invalid '+key+' on line '+n+'.');
        const key=JSON.stringify([type,group]);
        if(!groups.has(key))groups.set(key,{names:new Map(),profiles:new Map(),def:0});
        const g=groups.get(key);
        if(g.names.has(name)){rows.push([n,type,'duplicate_name',g.names.get(name)]);out.push('Line '+n+': NAME duplicates line '+g.names.get(name)+' in the same rendition group.');
        }else g.names.set(name,n);
        if(a.get('AUTOSELECT')==='YES'){
          // RFC 8216 §4.3.4.1.1: SHOULD, not MUST. NAME and CHANNELS
          // do not disambiguate this particular set of attributes.
          const language=k=>a.get(k)?.toLowerCase()??null;
          const traits=a.has('CHARACTERISTICS')?[...new Set(a.get('CHARACTERISTICS').split(','))].sort():null;
          const profile=JSON.stringify([language('LANGUAGE'),language('ASSOC-LANGUAGE'),a.get('FORCED')??'NO',traits]);
          if(g.profiles.has(profile)){
            const earlier=g.profiles.get(profile);
            rows.push([n,type,'autoselect_profile_advisory',earlier]);
            out.push('Line '+n+': advisory — AUTOSELECT=YES matches the selection attributes on line '+earlier+' in this group.');
          }else g.profiles.set(profile,n);
        }
        if(a.get('DEFAULT')==='YES'){
          if(g.def){rows.push([n,type,'duplicate_default',g.def]);out.push('Line '+n+': DEFAULT=YES also appears on line '+g.def+' in this rendition group.');
          }else g.def=n;
          if(a.get('AUTOSELECT')==='NO'){rows.push([n,type,'autoselect_conflict','']);out.push('Line '+n+': DEFAULT=YES conflicts with AUTOSELECT=NO.');}
        }
        count++;
      });
      requireThat(count>0,'No EXT-X-MEDIA rendition tags found.');
      return {rows,text:out.join('\n')||'No duplicate names, duplicate defaults, matching AUTOSELECT profiles or explicit default/autoselect conflicts in '+count+' rendition tags.'};
}

const cueExamples={
  beforeWrap:{map:'X-TIMESTAMP-MAP=LOCAL:00:00.000,MPEGTS:45000',cue:'00:00.000 --> 00:01.250'},
  acrossWrap:{map:'X-TIMESTAMP-MAP=LOCAL:00:00.000,MPEGTS:8589889592',cue:'00:00.000 --> 00:01.250'},
  beforeLocal:{map:'X-TIMESTAMP-MAP=MPEGTS:45000,LOCAL:00:01.000',cue:'00:00.000 --> 00:01.250'}
};
globalThis.KitPack=[
  {id:'hls-variant-rendition-group-check',title:'HLS variant audio and subtitle group reference check',zh:'HLS 变体音轨与字幕分组引用核对',
    desc:'Open or paste one HLS multivariant playlist. Find missing or wrong-type rendition group references on EXT-X-STREAM-INF lines, and inconsistent CLOSED-CAPTIONS=NONE. No URL requests or playback tests.',
    zhDesc:'打开或粘贴一份 HLS 主播放列表，定位变体引用的缺失或类型不符分组，以及不一致的无闭路字幕声明。不联网请求或试播。',
    evidence:[rfc+'#section-4.3.4.2','https://github.com/shaka-project/shaka-packager/issues/899','https://github.com/fluent-ffmpeg/node-fluent-ffmpeg/issues/835'],
    fields:[field('playlist','Complete HLS multivariant playlist text',groupDemo,'area')],
    correctedExample:groupDemo.replace('AUDIO="captions",SUBTITLES="missing"','AUDIO="audio,main",SUBTITLES="captions",CLOSED-CAPTIONS=NONE'),
    validateTextFile(value){variantGroups(value);},discardPriorOnFile:true,
    isFictionalRun({playlist}){
      const value=playlist.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
      return value===groupDemo||value===this.correctedExample||isDefaultDemo(value);
    },
    run({playlist}){
      const {variantCount,checked,anyNone,findings}=variantGroups(playlist);
      const labels={missing_group:'no matching GROUP-ID',group_under_other_type:'GROUP-ID exists only under a different TYPE',
        inconsistent_none:'must be NONE because another variant declares NONE'};
      return ['Variant tags checked: '+variantCount,'Group references checked: '+checked,
        'Findings: '+findings.length,...findings.slice(0,100).map(([n,type,code])=>'Line '+n+' '+type+': '+labels[code]+'.'),
        ...(findings.length>100?['Showing the first 100 findings. Download the CSV for all findings.']:[]),
        ...(checked===0&&!anyNone?['No explicit group references were supplied. This does not prove that tracks are available.']:[])].join('\n');
    },
    reviewCsv({playlist}){
      return ['playlist_line,rendition_type,issue',...variantGroups(playlist).findings.map(f=>f.join(','))].join('\r\n')+'\r\n';
    },
    expected:'Variant tags checked: 2\nGroup references checked: 4\nFindings: 3\nLine 6 AUDIO: GROUP-ID exists only under a different TYPE.\nLine 6 SUBTITLES: no matching GROUP-ID.\nLine 6 CLOSED-CAPTIONS: must be NONE because another variant declares NONE.'},
  {id:'hls-rendition-default-audit',title:'HLS rendition default audit',zh:'HLS 音轨及字幕默认项复核',
    desc:'Paste a master playlist to find duplicate DEFAULT=YES or rendition NAME inside the same TYPE and GROUP-ID, and DEFAULT=YES paired with AUTOSELECT=NO. Does not fetch playlists or test playback.',
    zhDesc:'粘贴 HLS 主播放列表，查同类型同分组多个默认项或重名，以及 DEFAULT=YES 与 AUTOSELECT=NO 的冲突。不联网或试播。',
    evidence:[rfc+'#section-4.3.4.1.1'],
    fields:[field('playlist','Master playlist or excerpt starting with #EXTM3U','#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="mix",NAME="English, stereo",DEFAULT=YES\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="mix",NAME="Alt",DEFAULT=YES,AUTOSELECT=NO','area')],
    defaultDemo,correctedDefault,discardPriorOnFile:true,
    quickDemos:{commentaryAuto:{playlist:commentaryAuto},commentaryManual:{playlist:commentaryManual}},
    validateTextFile(playlist){defaultReview(playlist);},
    isFictionalRun({playlist}){return isDefaultDemo(playlist);},
    run({playlist}){return defaultReview(playlist).text;},
    reviewCsv({playlist}){
      return ['playlist_line,rendition_type,issue,earlier_line',...defaultReview(playlist).rows.map(r=>r.join(','))].join('\r\n')+'\r\n';
    },
    expected:'Line 3: DEFAULT=YES also appears on line 2 in this rendition group.\nLine 3: DEFAULT=YES conflicts with AUTOSELECT=NO.'},
  {id:'hls-webvtt-timestamp-map-readback',title:'HLS WebVTT timestamp map readback',zh:'HLS WebVTT 时间映射复核',
    desc:'Translate one local subtitle cue time using an HLS X-TIMESTAMP-MAP anchor. Reports the mapped 90 kHz timestamp modulo 2³³; it cannot infer the wrap epoch or synchronization from media.',
    zhDesc:'按 HLS 的 X-TIMESTAMP-MAP 将单个字幕时刻转为 90 kHz 时间戳（模 2³³）。不推断回卷周期，也不检查媒体同步。',
    evidence:[rfc+'#section-3.5'],
    quickDemos:cueExamples,
    isFictionalRun({map,cue}){return Object.values(cueExamples).some(ex=>ex.map===map&&ex.cue===cue);},
    fields:[field('map','X-TIMESTAMP-MAP line','X-TIMESTAMP-MAP=LOCAL:00:00:01.000,MPEGTS:900000'),field('cue','Cue start or timing line from the same WebVTT segment','00:00:02.250')],
    run({map,cue}){
      const raw=String(map??'').trim();
      const m=/^X-TIMESTAMP-MAP=(?:LOCAL:([^,]+),MPEGTS:(\d+)|MPEGTS:(\d+),LOCAL:([^,]+))$/.exec(raw);
      requireThat(m,'Use one X-TIMESTAMP-MAP line with LOCAL and MPEGTS values.');
      const base=whole(m[2]||m[3],'MPEGTS anchor',modulus-1n);
      const line=String(cue??'').trim();
      const interval=/^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+[^\r\n]*)?$/.exec(line);
      requireThat(!line.includes('-->')||(interval&&line.indexOf('-->')===line.lastIndexOf('-->')),'Paste one cue timing line with spaces around -->.');
      const start=clock(interval?interval[1]:line);
      const delta=start-clock(m[1]||m[4]);
      const exact=base+delta*90n;
      const mapped=(exact%modulus+modulus)%modulus;
      const wraps=(exact-mapped)/modulus;
      if(interval){
        const duration=clock(interval[2])-start;
        requireThat(duration>0n,'Cue end must be later than cue start on the local clock.');
        const end=exact+duration*90n;
        const endValue=(end%modulus+modulus)%modulus;
        const crossed=(end-endValue)/modulus-wraps;
        return 'Mapped MPEGTS start: '+mapped+' ticks. End: '+endValue+' ticks.'+
          '\nLocal duration: '+duration+' ms ('+duration*90n+' ticks at 90 kHz).'+
          '\nBefore wrapping: '+exact+' to '+end+' ticks relative to the supplied anchor.'+
          '\n33-bit boundaries crossed from start to end: '+crossed+'.'+
          (crossed?' Use the local duration, not the difference of the wrapped values.':'')+
          '\nCue settings ignored. The absolute wrap epoch and media sync are not established.';
      }
      return 'Mapped MPEGTS (90 kHz, 33-bit): '+mapped+
        '\nCue minus LOCAL: '+delta+' ms ('+delta*90n+' ticks)'+
        '\nAnchor plus offset before wrapping: '+exact+
        (wraps===0n?'\nNo 33-bit boundary crossed relative to this anchor.':
          '\nThe calculation crosses the 33-bit boundary; verify the wrap epoch separately.'+
          '\nRelative wraps: '+(wraps>0n?'+':'')+wraps+' (modulo 8589934592).');
    },
    expected:'Mapped MPEGTS (90 kHz, 33-bit): 1012500\nCue minus LOCAL: 1250 ms (112500 ticks)\nAnchor plus offset before wrapping: 1012500\nNo 33-bit boundary crossed relative to this anchor.'},
  {id:'wav-pcm-header-consistency',title:'WAV PCM header consistency check',zh:'WAV PCM 头部字段一致性复核',
    desc:'Read a local classic PCM WAV or enter header readings manually. Check block alignment, average byte rate and optional data-chunk length for plain integer PCM (8, 16, 24 or 32 bits), not extensible or compressed formats.',
    zhDesc:'本地打开普通 PCM WAV 或手填头部字段，复核块对齐、平均字节率及可选数据块长度。支持 8、16、24、32 位，不验证扩展或压缩格式。',
    evidence:['https://learn.microsoft.com/en-us/windows/win32/api/mmreg/ns-mmreg-waveformatex'],
    fields:[field('channels','Channel count','2'),field('rate','Sample rate per channel (Hz)','48000'),field('bits','Bits per sample (8, 16, 24 or 32)','24'),
      field('align','Observed block align (bytes)','4'),field('byteRate','Observed average bytes per second','192000'),field('dataBytes','Optional data chunk size (bytes, excluding padding)','288001')],
    run({channels,rate,bits,align,byteRate,dataBytes}){
      const n=whole(channels,'Channels',65535n),hz=whole(rate,'Sample rate',4294967295n),depth=whole(bits,'Bits per sample',32n);
      requireThat(n>0n&&hz>0n&&[8n,16n,24n,32n].includes(depth),'Enter positive channels and rate, and 8, 16, 24 or 32 bits.');
      const want=n*depth/8n,avg=want*hz;
      requireThat(want<=65535n&&avg<=4294967295n,'Expected values cannot fit the plain WAV PCM header fields.');
      const block=whole(align,'Observed block align',65535n),bytes=whole(byteRate,'Observed byte rate',4294967295n);
      const out=['Expected block align: '+want+' bytes','Expected byte rate: '+avg+' bytes/sec'];
      let flagged=false;
      if(block!==want){out.push('Block align mismatch: observed '+block+'.');flagged=true;}
      if(bytes!==avg){out.push('Byte rate mismatch: observed '+bytes+'.');flagged=true;}
      if(String(dataBytes??'').trim()){
        const tail=whole(dataBytes,'Data chunk size',4294967295n)%want;
        if(tail){out.push('Data chunk leaves '+tail+' byte(s) beyond full expected frames.');flagged=true;}
      }
      if(!flagged)out.push('Supplied header values agree with plain PCM arithmetic.');
      return out.join('\n');
    },
    expected:'Expected block align: 6 bytes\nExpected byte rate: 288000 bytes/sec\nBlock align mismatch: observed 4.\nByte rate mismatch: observed 192000.\nData chunk leaves 1 byte(s) beyond full expected frames.'}
];
})();
