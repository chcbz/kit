/* Browser/Node, dependency-free. Reports omit all subtitle text. */
'use strict';
const CaptionPreflight = (() => {
  const MAX_BYTES = 512 * 1024, MAX_BLOCKS = 5000;
  const sample = '1\n00:00:01,000 --> 00:00:03,000\nA quiet street.\n\n2\n00:00:02,750 --> 00:00:04,000\nThe camera pans across the empty square as morning breaks.\n\n3\n00:00:04,000 --> 00:00:06,500\nThe market opens.\n';
  // A byte-order mark is unambiguous; legacy code pages are not. Never silently
  // replace undecodable bytes: doing so can change the measured character count.
  const encodingSample = '1\r\n00:00:00,000 --> 00:00:02,000\r\nCafé — 東京.\r\n\r\n2\r\n00:00:02,000 --> 00:00:04,000\r\nRésumé: £12.\r\n';
  function readFileBytes(input) {
    const b=input instanceof Uint8Array?input:new Uint8Array(input);
    if (b.byteLength>MAX_BYTES) throw Error('File is too large. Split it into batches of up to 512 KiB.');
    if ((b[0]===0xff && b[1]===0xfe && b[2]===0 && b[3]===0) || (b[0]===0 && b[1]===0 && b[2]===0xfe && b[3]===0xff)) throw Error('UTF-32 is not supported. Re-export a copy as UTF-8.');
    const label=b[0]===0xff && b[1]===0xfe?'UTF-16LE':b[0]===0xfe && b[1]===0xff?'UTF-16BE':'UTF-8';
    const bom=label!=='UTF-8'||(b[0]===0xef && b[1]===0xbb && b[2]===0xbf);
    let text;
    try {text=new TextDecoder(label,{fatal:true}).decode(b);}
    catch {throw Error(label==='UTF-8' ? 'Cannot decode as UTF-8. Legacy encodings such as Windows-1252 are not guessed. Reopen using the original encoding and export a UTF-8 copy.' : 'Invalid '+label+' data. Re-export a UTF-8 copy from the source editor.');}
    if (text.includes('\u0000')) throw Error('Unexpected NUL bytes: this may be UTF-16 without a BOM or a binary file. Re-export a UTF-8 copy from the source editor.');
    return {text, encoding:label+(bom?' (BOM)':'')};
  }
  const timeRE = /^(\d{2,3}):([0-5]\d):([0-5]\d),(\d{3})$/;
  function ms(v) {
    const m = timeRE.exec(v);
    return m ? ((Number(m[1])*60+Number(m[2]))*60+Number(m[3]))*1000+Number(m[4]) : NaN;
  }
  const limits = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  function check(raw, chars=42, speed=20, fileEncoding='') {
    if (!limits(chars,1,200) || !limits(speed,1,100)) throw Error('Enter whole-number limits: 1–200 characters per line and 1–100 characters per second.');
    if (typeof raw !== 'string' || raw.length>MAX_BYTES || (!fileEncoding && new TextEncoder().encode(raw).length>MAX_BYTES)) throw Error('Use an SRT up to 512 KiB.');
    let text = raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
    if (!text) throw Error('Choose a non-empty SRT or try the example.');
    const blocks = text.split(/\n[ \t]*\n(?:[ \t]*\n)*/);
    if(blocks.length>MAX_BLOCKS) throw Error('Please split the file into batches of at most 5,000 cues.');
    const rows = [], cues = [], seen = new Set();
    let prior = -1;
    for (let b=0;b<blocks.length;b++) {
      const lines=blocks[b].split('\n'), id=lines.shift().trim(), time=lines.shift() || '';
      const times=/^\s*(\S+)\s+-->\s+(\S+)\s*$/.exec(time);
      if (!/^\d{1,10}$/.test(id) || !times || !Number.isFinite(ms(times[1])) || !Number.isFinite(ms(times[2])) || lines.some(t=>/^\s*\d{2,3}:\d{2}:\d{2},\d{3}\s+-->/.test(t))) throw Error('Cannot parse block '+(b+1)+'. Use numbered SRT blocks, HH:MM:SS,mmm timecodes, a blank line between cues, and no position settings.');
      const start=ms(times[1]), end=ms(times[2]);
      const cue = {block:b+1, id, at:times[1], start, end};
      const flag=(rule,note)=>rows.push({block:b+1,id,at:cue.at,rule,note});
      if (seen.has(Number(id))) flag('Repeated cue number','Use block number to identify this occurrence.');
      seen.add(Number(id));
      if (start < prior) flag('Out-of-order start','This cue starts before the preceding file block.');
      prior=start;
      if(end<=start) flag('Nonpositive duration','End must be later than start; CPS and overlap not evaluated for this cue.');
      else cues.push(cue);
      const lengths=lines.map(l=> Array.from(l.replace(/<\/?(?:i|b|u)>/gi,'').trim()).length);
      const total=lengths.reduce((a,n)=>a+n,0);
      if(!total) flag('Empty cue','No countable subtitle text.');
      const longest=lengths.reduce((a,n)=>Math.max(a,n),0);
      if(longest>chars) flag('Long line','Line '+(lengths.indexOf(longest)+1)+': '+longest+' characters (max '+chars+').');
      if(end>start && total*1000>speed*(end-start)) flag('Fast reading',total+' characters / '+((end-start)/1000).toFixed(3)+' s exceeds '+speed+' CPS.');
    }
    cues.sort((a,b)=>a.start-b.start||a.block-b.block);
    let latest;
    for(const cue of cues){
      if(latest && cue.start<latest.end) rows.push({block:cue.block,id:cue.id,at:cue.at,rule:'Time overlap',note:'Overlaps block '+latest.block+' (cue '+latest.id+') by '+Math.min(latest.end-cue.start,cue.end-cue.start)+' ms.'});
      if(!latest || cue.end>latest.end) latest=cue;
    }
    rows.sort((a,b)=>a.block-b.block);
    return {count:blocks.length,rows,chars,speed,sourceEncoding:fileEncoding||'Not inspected (text input)'};
  }
  function report(r){
    const fields = [['block','cue','start','finding','detail','max_chars_per_line','max_chars_per_second','cues_checked','source_encoding']];
    const lines=r.rows.length?r.rows:[{block:'',id:'',at:'',rule:'No findings',note:'No findings within these checks.'}];
    for(const v of lines) fields.push([v.block,v.id,v.at,v.rule,v.note,r.chars,r.speed,r.count,r.sourceEncoding]);
    return '\uFEFF'+fields.map(c=>c.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n')+'\r\n';
  }
  return {MAX_BYTES,sample,encodingSample,readFileBytes,check,report};
})();
if(typeof module!=='undefined' && module.exports) module.exports=CaptionPreflight;
