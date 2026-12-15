(() => {
'use strict';
const id='mkv-font-attachment-media-type-review';
const official=new Set(['font/sfnt','font/ttf','font/otf','font/collection','font/woff','font/woff2']);
const legacy=new Set(['application/x-truetype-font','application/x-font-ttf','application/vnd.ms-opentype','application/font-sfnt','application/font-woff']);
const suffix=new Map([['ttf','font/ttf'],['otf','font/otf'],['ttc','font/collection'],['otc','font/collection'],['woff','font/woff'],['woff2','font/woff2']]);
const fallback=new Set(['ttf','otf','ttc']);
const labels={
  official_suffix_disagrees:'specific official media type and recognized filename suffix disagree',
  rfc_legacy_type:'legacy font type listed by RFC 9559; verify the receiving player',
  octet_stream_optional_suffix_guess:'generic octet-stream; RFC 9559 permits (does not require) guessing from this suffix',
  octet_stream_no_listed_suffix_guess:'generic octet-stream; this font suffix is not among the RFC 9559 examples for guessing',
  missing_content_type:'font-like filename without a declared content type',
  non_rfc_fontlike_declaration:'font-like attachment with a declaration outside the listed RFC 9559 types'
};
const base=[
  ['demo-display.TTC','application/octet-stream'],
  ['demo-sign.OTF','application/vnd.ms-opentype'],
  ['demo-text.ttf','font/otf'],
  ['cover.jpg','image/jpeg']
];
const repaired=['font/collection','font/otf','font/ttf','image/jpeg'];
const asJson=rows=>JSON.stringify({attachments:rows.map(([file_name,content_type],id)=>({id,file_name,content_type,size:1000+id,properties:{}}))},null,2);
const fixture=asJson(base), control=asJson(base.map(([file],i)=>[file,repaired[i]]));
const normalize=x=>String(x??'').replace(/^\uFEFF/,'').trim();
const probe=JSON.stringify({streams:[
  {index:0,codec_type:'video'},
  {index:4,codec_type:'attachment',tags:{filename:'demo.ttf',mimetype:'font/ttf'}},
  {index:5,codec_type:'video',tags:{filename:'cover.jpg',mimetype:'image/jpeg'}},
  {index:7,codec_type:'attachment',tags:{filename:'display.ttc',mimetype:'application/octet-stream'}}
]},null,2);
function probeAttachments(streams){
  if(!Array.isArray(streams)||!streams.length||streams.length>2000)
    throw Error('Expected a mkvmerge attachments array or a nonempty ffprobe streams array (up to 2,000 entries).');
  const rows=[];
  for(const [i,stream] of streams.entries()){
    if(!['attachment','audio','video','subtitle','data','unknown'].includes(stream?.codec_type))
      throw Error('Missing or unsupported ffprobe codec_type at stream position '+(i+1)+'.');
    if(stream.codec_type!=='attachment')continue;
    const tags=stream.tags;
    if(!tags||Array.isArray(tags)||typeof tags!=='object')
      throw Error('Missing ffprobe tags at stream position '+(i+1)+'. Include filename and mimetype.');
    const read=key=>{
      const matches=Object.keys(tags).filter(k=>k.toLowerCase()===key);
      if(matches.length>1)throw Error('Ambiguous ffprobe tag at stream position '+(i+1)+'.');
      return matches.length?tags[matches[0]]:undefined;
    };
    rows.push({file_name:read('filename'),content_type:read('mimetype')});
  }
  if(!rows.length)throw Error('No attachment streams to check. A filtered report cannot establish that the MKV contains no fonts.');
  return rows;
}
function inspect(raw){
  const text=normalize(raw);
  if(text.length>160000)throw Error('Use a report of at most 160,000 characters.');
  let data;
  try{data=JSON.parse(text);}catch{throw Error('Use valid UTF-8 mkvmerge or ffprobe JSON.');}
  const isProbe=data?.streams!==undefined;
  if(data?.error!==undefined||isProbe&&data.attachments!==undefined)
    throw Error('Use one successful report, not mixed JSON or an error response.');
  const attachments=isProbe?probeAttachments(data.streams):data?.attachments;
  if(!Array.isArray(attachments)||attachments.length>2000)
    throw Error('Expected a mkvmerge JSON attachments array (up to 2,000 entries) or ffprobe streams.');
  if((data.errors!==undefined&&(!Array.isArray(data.errors)||data.errors.length))||
      data.container?.recognized===false||data.container?.supported===false)
    throw Error('Identification did not finish successfully. Run mkvmerge -J again on the intended file.');
  const counts={official:0,legacy:0,other:0,ignored:0},findings=[];
  for(const [i,a] of attachments.entries()){
    const row=i+1;
    if(!a||typeof a.file_name!=='string'||!a.file_name.trim()||
      (a.content_type!==undefined&&typeof a.content_type!=='string'))
      throw Error('Invalid attachment record at position '+row+'.');
    const ext=/\.([a-z0-9]+)$/i.exec(a.file_name)?.[1].toLowerCase();
    const suggested=suffix.get(ext);
    const type=(a.content_type??'').trim().toLowerCase();
    const add=issue=>findings.push([row,issue]);
    if(official.has(type)){
      counts.official++;
      if(type!=='font/sfnt'&&suggested&&suggested!==type)add('official_suffix_disagrees');
    }else if(legacy.has(type)){
      counts.legacy++;add('rfc_legacy_type');
    }else if(suggested||type.startsWith('font/')||['application/x-font-otf','application/x-font-ttc'].includes(type)){
      counts.other++;
      if(!type)add('missing_content_type');
      else if(type==='application/octet-stream')add(fallback.has(ext)?'octet_stream_optional_suffix_guess':'octet_stream_no_listed_suffix_guess');
      else add('non_rfc_fontlike_declaration');
    }else counts.ignored++;
  }
  return {counts,findings,isProbe};
}
const boundary='Metadata only. Not an assessment of font bytes, family coverage, tracks, or playback; the player may still reject an official declaration or support an unlisted one.';
function run({capture}){
  const {counts,findings,isProbe}=inspect(capture);
  return ['Official declarations: '+counts.official+'. RFC-listed legacy: '+counts.legacy+'. Other font-like attachments: '+counts.other+'. Non-font entries skipped: '+counts.ignored+'.',
    'Review flags: '+findings.length+'.',
    ...(isProbe?['ffprobe: positions count attachment streams only, starting at 1. Not stream indexes. Missing tags may reflect export settings.']:[]),
    ...findings.slice(0,80).map(([row,issue])=>'Attachment position '+row+': '+labels[issue]+'.'),
    ...(findings.length>80?['First 80 flags shown; CSV includes all.']:[]),boundary].join('\n');
}
globalThis.KitPack=[{
  id,title:'MKV font attachment media type check',zh:'MKV 字体附件媒体类型核对',
  desc:'Triage font declarations in mkvmerge identification JSON: separate official types, RFC-listed legacy labels, generic octet-stream and filename/type conflicts. No MKV upload.',
  zhDesc:'读取 mkvmerge 识别 JSON，区分 MKV 字体附件的正式、旧版和通用媒体类型，定位后缀与声明不一致；不上传 MKV。',
  evidence:['https://www.rfc-editor.org/rfc/rfc9559.html#section-21.2','https://mkvtoolnix.download/doc/mkvmerge-identification-output-schema-v20.json','https://github.com/MediaArea/MediaInfoLib/issues/2506','https://github.com/mpv-player/mpv/issues/4992','https://github.com/altqx/hikari/issues/1660','https://ffmpeg.org/ffprobe.html#Main-options'],
  fields:[['capture','mkvmerge or ffprobe attachment inventory',fixture,'area']],
  quickDemos:{probe:{capture:probe},mixed:{capture:fixture},control:{capture:control}},
  validateJsonFile(_key,text){inspect(text);},
  isFictionalRun({capture}){return [fixture,control,probe].includes(normalize(capture));},
  run,
  reviewCsv({capture}){
    return ['attachment_position,issue',...inspect(capture).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';
  },
  expected:'Official declarations: 1. RFC-listed legacy: 1. Other font-like attachments: 1. Non-font entries skipped: 1.\nReview flags: 3.\nAttachment position 1: '+labels.octet_stream_optional_suffix_guess+'.\nAttachment position 2: '+labels.rfc_legacy_type+'.\nAttachment position 3: '+labels.official_suffix_disagrees+'.\n'+boundary
}];
})();
