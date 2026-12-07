'use strict';
globalThis.KitPack=(()=>{
 const positions='FL FR FC LFE BL BR FLC FRC BC SL SR TC TFL TFC TFR TBL TBC TBR'.split(' ');
 const evidence=['https://github.com/JaumeAP/dcpomatic/pull/12','https://github.com/FreewareAdvancedAudio/faac/pull/129','https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/ksmedia/ns-ksmedia-waveformatextensible'];
 function review({channels,mask,plan}){
  const n=String(channels??'').trim(),raw=String(mask??'').trim();
  if(!/^\d{1,5}$/.test(n)||+n<1||+n>64||!/^0x[\da-f]{1,8}$/i.test(raw))
   throw Error('Provide a channel count from 1 to 64 and an explicit hexadecimal mask, or open a supported WAV.');
  const bits=Number(raw);
  const expected=String(plan??'').trim().toUpperCase().split(/[\s,]+/).filter(Boolean);
  if(expected.length&&(expected.length!==+n||new Set(expected).size!==expected.length||expected.some(x=>!positions.includes(x))))
   throw Error('Provide one unique standard speaker code per declared channel, in delivery order.');
  if(!bits)return {header:'Mask 0x00000000: speaker order is unspecified.',assigned:[],changes:[]};
  const unknown=bits>0x3ffff;
  const assigned=positions.filter((_,i)=>(bits&(1<<i))!==0);
  if(unknown)return {header:'The mask contains nonstandard speaker bits; no layout comparison.',assigned:[],changes:[]};
  if(assigned.length!==+n)return {header:'The mask names '+assigned.length+' speakers but the file declares '+n+' channels; no layout comparison.',assigned:[],changes:[]};
  const changes=expected.flatMap((speaker,i)=>speaker===assigned[i]?[]:[[i+1,speaker,assigned[i]]]);
  return {header:'Declared speaker order: '+assigned.join(' ')+'. '+(expected.length?'Plan differences: '+changes.length+'.':'No independent plan was supplied.'),assigned,changes};
 }
 return [{
  id:'wav-extensible-speaker-mask-readback',title:'WAV speaker mask versus delivery order',zh:'WAV 扬声器掩码与交付声道顺序核对',
  desc:'Read a WAVE_FORMAT_EXTENSIBLE PCM or float header locally and compare speaker labels with an independent delivery plan. Catches equal-count rear versus side differences without playing audio.',
  zhDesc:'本地读取扩展 PCM 或浮点 WAV 的声道掩码，与独立交付顺序比对，找出同声道数的后置与侧置差异。不播放音频。',
  evidence,fields:[['channels','Declared channel count','6','number'],['mask','Declared hexadecimal speaker mask','0x0000060f','text'],['plan','Optional independently approved order','FL FR FC LFE BL BR','area']],
  normalizeExample:(key,v)=>{const s=String(v).trim().toLowerCase();return key==='mask'&&/^0x[\da-f]{1,8}$/.test(s)?Number(s).toString(16):s.replace(/[\s,]+/g,' ');},
  isFictionalRun:({channels,mask,plan})=>String(channels).trim()==='6'&&
    /^0x[\da-f]{1,8}$/i.test(String(mask).trim())&&[0x3f,0x60f].includes(Number(mask))&&
    String(plan).trim().toUpperCase().replace(/[\s,]+/g,' ')==='FL FR FC LFE BL BR',
  run(inputs){
   const {header,changes}=review(inputs);
   return [header,...changes.map(([i,e,a])=>'Channel '+i+': plan '+e+'; header '+a+'.'),
    'Header labels do not prove the sound in each channel or the receiving application’s mapping.'].join('\n');
  },
  expected:'Declared speaker order: FL FR FC LFE SL SR. Plan differences: 2.\nChannel 5: plan BL; header SL.\nChannel 6: plan BR; header SR.\nHeader labels do not prove the sound in each channel or the receiving application’s mapping.'
 }];
})();
