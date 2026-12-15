const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = process.env.KIT_TEST_CAPTION_ROOT || path.resolve(__dirname,'../../public/caption-preflight');
const convert = require(path.join(root,'utf8/convert.js'));
const qa = require(path.join(root,'checker.js'));

test('local download names distinguish sources safely and never reuse the original name',()=>{
  assert.equal(convert.downloadName('镜头 01.SRT'),'镜头 01-utf8.srt');
  assert.equal(convert.downloadName('episode-utf8.srt'),'episode-utf8-copy.srt');
  assert.equal(convert.downloadName('C:\\bad<file>.srt'),'bad_file_-utf8.srt');
  assert.equal(convert.downloadName('CON.draft.srt'),'captions-CON.draft-utf8.srt');
  assert.equal(convert.downloadName(' .srt'),'captions-utf8.srt');
  assert.equal(convert.downloadName('x\u202Ey.srt'),'x_y-utf8.srt');
  assert.ok(Buffer.byteLength(convert.downloadName('😀'.repeat(100)+'.srt'))<255);
});

test('the public fixture and built-in sample convert to identical exact UTF-8 bytes', () => {
  const sample = fs.readFileSync(__dirname+'/../../public/caption-preflight/example-utf16le.srt');
  for (const data of [sample,convert.example()]) {
    const out = convert.convert(data);
    assert.equal(out.encoding,'UTF-16LE (BOM)');
    assert.equal(out.count,2);
    assert.deepEqual(Buffer.from(out.bytes), Buffer.from(qa.encodingSample,'utf8'));
  }
});
test('UTF-16BE and UTF-8 BOM preserve Unicode, emoji, and mixed line endings', () => {
  const content = '1\r\n00:00:00,000 --> 00:00:02,000\r\nCafé 東京 😀\n';
  const be = Buffer.concat([Buffer.from([0xfe,0xff]),Buffer.from(content,'utf16le').swap16()]);
  const u8 = Buffer.from('\uFEFF'+content);
  for (const data of [be,u8,Buffer.from(content)]) {
    assert.deepEqual(Buffer.from(convert.convert(data).bytes),Buffer.from(content));
  }
});
test('shareable BOM example changes exactly the leading three bytes', () => {
  const sample = Buffer.from(convert.example('utf8-bom'));
  assert.deepEqual(sample.subarray(0,3),Buffer.from([0xef,0xbb,0xbf]));
  const out=convert.convert(sample);
  assert.equal(out.encoding,'UTF-8 (BOM)');
  assert.deepEqual(Buffer.from(out.bytes),sample.subarray(3));
});
test('Windows-1252 and Windows-1256 require explicit selection and produce exact UTF-8 bytes', () => {
  const prefix = '1\r\n00:00:00,000 --> 00:00:02,000\r\n';
  for (const [mode,sample,expected] of [
    ['windows-1252',convert.example('windows-1252'),'Café — €5.'],
    ['windows-1256',convert.example('windows-1256'),'مرحبًا بالعالم.']
  ]) {
    assert.throws(() => convert.convert(sample), /Cannot decode as UTF-8/);
    const converted = convert.convert(sample,mode);
    assert.equal(converted.review,true);
    assert.equal(converted.utf8,false);
    assert.ok(converted.preview.includes(expected));
    assert.deepEqual(Buffer.from(converted.bytes),Buffer.from(prefix+expected+'\r\n'));
  }
});
test('GB18030 is explicit, previews Chinese and four-byte emoji, and rejects incomplete bytes',()=>{
  const sample=convert.example('gb18030');
  const text='1\r\n00:00:00,000 --> 00:00:02,000\r\n中文字幕：你好。😀\r\n';
  assert.throws(()=>convert.convert(sample),/Cannot decode as UTF-8/);
  const result=convert.convert(sample,'gb18030');
  assert.equal(result.encoding,'GB18030');
  assert.equal(result.review,true);
  assert.equal(result.synthetic,true);
  assert.match(result.preview,/中文字幕：你好。😀/u);
  assert.deepEqual(Buffer.from(result.bytes),Buffer.from(text));
  assert.equal(convert.convert(Buffer.from(text.replace(/\r/g,''))).synthetic,true);
  assert.throws(()=>convert.convert(sample.slice(0,-3),'gb18030'),/Cannot decode as GB18030.*no copy/);
  assert.throws(()=>convert.convert(convert.example('utf8-bom'),'gb18030'),/Unicode BOM/);
});
test('legacy mode warns for valid UTF-8 and rejects BOM, NUL, unsupported mode and oversized input', () => {
  assert.equal(convert.convert(Buffer.from(qa.encodingSample),'windows-1252').utf8,true);
  assert.throws(() => convert.convert(convert.example('utf8-bom'),'windows-1252'), /Unicode BOM/);
  assert.throws(() => convert.convert(convert.example(),'windows-1256'), /Unicode BOM/);
  assert.throws(() => convert.convert(Buffer.from(qa.sample,'utf16le'),'windows-1256'), /NUL/);
  assert.throws(() => convert.convert(Buffer.from(qa.sample),'iso-8859-1'), /Unsupported/);
  assert.throws(() => convert.convert(Buffer.alloc(convert.maxBytes+1),'windows-1252'), /512 KiB/);
});
test('legacy preview shows late non-ASCII text and distinguishes an ASCII-only input',()=>{
  const sample=convert.example('late-accent');
  const result=convert.convert(sample,'windows-1252');
  assert.equal(result.count,7);
  assert.equal(result.synthetic,true);
  assert.equal(result.previewKind,'non-ascii');
  assert.match(result.preview,/^…[\s\S]*Café — €5/);
  assert.equal(Buffer.from(result.bytes).toString('utf8'),qa.lateAccentSample);
  assert.equal(convert.convert(Buffer.from(qa.lateAccentSample.replace(/\r/g,''))).synthetic,true);
  const ascii=convert.convert(Buffer.from(qa.sample),'windows-1252');
  assert.equal(ascii.previewKind,'ascii');
  assert.match(ascii.preview,/A quiet street/);
  assert.equal(ascii.utf8,true);
  assert.equal(ascii.laterPreview,'');
  assert.equal(result.laterPreview,'');
});
test('distant GB18030 excerpts preserve code points and never change bilingual cue bytes',()=>{
  const first='7\r\n00:00:00,000 --> 00:00:01,000\r\nFirst cue\r\n';
  const middle='\r\n\n12\n00:00:02,000 --> 00:00:03,000\n'+'a'.repeat(410)+'\n';
  const chinese=Buffer.from(convert.example('gb18030')).subarray(34,-2);
  const input=Buffer.concat([Buffer.from(first),Buffer.from([0xc4,0xe3]),Buffer.from(middle),chinese,Buffer.from('\n')]);
  const result=convert.convert(input,'gb18030');
  assert.equal(result.count,2);
  assert.match(result.preview,/First cue\r\n你/u);
  assert.doesNotMatch(result.preview,/😀/u);
  assert.match(result.laterPreview,/^…a+\n中文字幕：你好。😀\n$/u);
  assert.ok([...result.laterPreview].length<=262);
  assert.deepEqual(Buffer.from(result.bytes),Buffer.from(first+'你'+middle+'中文字幕：你好。😀\n'));
});
test('decodable WebVTT and malformed SRT give separate, actionable errors',()=>{
  const sample=convert.example('renamed-vtt');
  assert.throws(()=>convert.convert(sample),/Decoded as UTF-8, but the file starts with a WEBVTT header.*Export as SubRip/);
  assert.throws(()=>convert.convert(Buffer.from('\uFEFFWEBVTT - example\r\n\r\n')),
    /Decoded as UTF-8 \(BOM\).*WEBVTT header/);
  assert.throws(()=>convert.convert(Buffer.from('1\n00:00:01.000 --> 00:00:02.000\nExample\n')),
    /Decoded as UTF-8.*basic SRT format check.*Cannot parse block 1/);
  assert.equal(convert.convert(Buffer.from('1\n00:00:01,000 --> 00:00:02,000\nWEBVTT\n')).count,1);
});
test('troubleshooting timecode sample is valid UTF-8 but must be re-exported as SubRip',()=>{
  const fixture=convert.example('bad-timecode');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(fixture);
  assert.match(text,/^1\n00:00:00\.000 --> 00:00:02\.000/);
  assert.throws(()=>convert.convert(fixture),/Decoded as UTF-8.*Cannot parse block 1/);
  const fixed=text.replace('00:00:00.000','00:00:00,000').replace('00:00:02.000','00:00:02,000');
  assert.deepEqual(Buffer.from(convert.convert(Buffer.from(fixed)).bytes),Buffer.from(fixed));
});
test('valid Unicode with a saved replacement character shows a bounded excerpt without changing bytes',()=>{
  for(const [text, synthetic] of [[qa.replacementSample,true],
    ['1\r\n00:00:00,000 --> 00:00:02,000\r\n'+'😀'.repeat(400)+'Caf\uFFFD'+'x'.repeat(800)+'\r\n',false]]){
    for(const input of [Buffer.from(text),Buffer.from('\uFEFF'+text,'utf16le')]){
      const result=convert.convert(input);
      assert.equal(result.review,true);
      assert.equal(result.replacement,true);
      assert.equal(result.synthetic,synthetic);
      assert.match(result.preview,/Caf\uFFFD/);
      assert.ok([...result.preview].length<=262);
      assert.ok(!/[\uD800-\uDFFF]/u.test(result.preview));
      assert.deepEqual(Buffer.from(result.bytes),Buffer.from(text));
    }
  }
  assert.equal(convert.convert(Buffer.from(qa.encodingSample)).review,false);
});
test('rejects malformed data, excessive size and hidden extra BOMs', () => {
  for (const data of [Buffer.alloc(0), Buffer.from('Not an SRT'), Buffer.from([0x80]),
    Buffer.from([0xff,0xfe,0x40]), Buffer.from(qa.sample,'utf16le'), Buffer.alloc(convert.maxBytes+1)]) {
    assert.throws(() => convert.convert(data));
  }
  assert.throws(() => convert.convert(Buffer.from('\uFEFF\uFEFF'+qa.sample)), /extra leading BOM/);
  const dense = '1\n00:00:00,000 --> 00:00:02,000\n' + '界'.repeat(180000);
  assert.throws(() => convert.convert(Buffer.from('\uFEFF'+dense,'utf16le')), /copy would exceed/);
});
test('misnamed ASS/SSA gets a format-specific export instruction without converting or guessing',()=>{
  const lines=['[Script Info]','Title: Practice','ScriptType: v4.00+','','[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text','Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Welcome'];
  for (const br of ['\r\n','\n','\r']) {
    const src=lines.join(br);
    for (const bytes of [Buffer.from(src),Buffer.from('\uFEFF'+src,'utf16le')])
      assert.throws(()=>convert.convert(bytes),/Decoded as UTF-.*ASS\/SSA.*export as SubRip.*positioning.*No copy was created/);
  }
  assert.throws(()=>convert.convert(Buffer.from('[Script Info]\nThis alone is not a format signature')),/basic SRT format check/);
  const quoted='1\n00:00:00,000 --> 00:00:02,000\n[Script Info]\n[Events]\nDialogue: hello\n';
  assert.deepEqual(Buffer.from(convert.convert(Buffer.from(quoted)).bytes),Buffer.from(quoted));
});
test('public ASS demo is valid UTF-8 but never yields downloadable SRT',()=>{
  const bytes=convert.example('renamed-ass');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  assert.match(text,/^\[Script Info\][\s\S]+\[Events\][\s\S]+Dialogue: .*fictional observatory/);
  assert.throws(()=>convert.convert(bytes),/Decoded as UTF-8.*ASS\/SSA.*export as SubRip.*No copy was created/);
});

test('strict SRT errors locate the first impossible byte or EOF without leaking content',()=>{
  const prefix=Buffer.from('\uFEFFsecret\r\n中文\n😀\r');
  for(const [tail,n,kind] of [
    [[0x80],0,'First invalid byte'],[[0xed,0xa0,0x80],1,'First invalid byte'],
    [[0xe2,0x82,10],2,'First invalid byte'],[[0xf0,0x90,0x80],3,'Incomplete sequence at end of file']
  ]){
    const data=Buffer.concat([prefix,Buffer.from(tail)]);
    for(const read of [qa.readFileBytes,convert.convert]){
      assert.throws(()=>read(data),e=>!e.message.includes('secret') &&
        e.message.includes(kind+' on line 4 (zero-based byte offset '+(prefix.length+n)+').'));
    }
  }
  assert.throws(()=>qa.readFileBytes(Uint8Array.of(255,254,1)),/Invalid UTF-16LE/);
});

test('timing notice identifies the first file block despite repeated IDs and preserves all bytes',()=>{
  const text='7\r\n00:00:00,000 --> 00:00:01,000\r\nOne\r\n\r\n'+
    '7\r\n00:00:02,000 --> 00:00:02,000\r\nTwo\r\n\r\n'+
    '8\r\n00:00:04,000 --> 00:00:03,500\r\nThree\r\n';
  const result=convert.convert(Buffer.from(text));
  assert.match(result.timingWarning,/2 cues end.*block 2 \(cue 7\).*Timing line 6: start and end are equal/);
  assert.deepEqual(Buffer.from(result.bytes),Buffer.from(text));
  assert.equal(result.review,false);
});
test('reversed cue preserves the legacy preview gate and a positive control clears the warning',()=>{
  const text='1\n00:00:02,000 --> 00:00:01,900\nCafé\n';
  const result=convert.convert(Buffer.from(text,'latin1'),'windows-1252');
  assert.equal(result.review,true);
  assert.match(result.timingWarning,/1 cue ends.*Timing line 2: end is earlier than start by 100 ms/);
  assert.equal(Buffer.from(result.bytes).toString(),text);
  assert.equal(convert.convert(Buffer.from(text.replace('01,900','03,000'))).timingWarning,'');
});
