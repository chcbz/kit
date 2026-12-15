'use strict';
const SrtUtf8 = (() => {
  const qa = typeof module !== 'undefined' && module.exports ? require('../checker.js') : CaptionPreflight;
  const legacy = new Map([['windows-1252','Windows-1252'],['windows-1256','Windows-1256'],['windows-874','Windows-874'],['gb18030','GB18030']]);
  const gbCaption = '中文字幕：你好。😀';
  const gbBytes = [0xd6,0xd0,0xce,0xc4,0xd7,0xd6,0xc4,0xbb,0xa3,0xba,0xc4,0xe3,0xba,0xc3,0xa1,0xa3,0x94,0x39,0xfc,0x36];
  const gbPrefix = '1\r\n00:00:00,000 --> 00:00:02,000\r\n';
  function read(input, mode) {
    if (mode === 'unicode') {
      try { return qa.readFileBytes(input); }
      catch (error) {
        if (error.code==='INVALID_UTF8') throw Error('Cannot decode as UTF-8. '+(error.byteLocation?error.byteLocation+' ':'')+'If you know the original encoding, choose it in Source encoding. Otherwise, re-export the file as UTF-8.');
        throw error;
      }
    }
    if (!legacy.has(mode)) throw Error('Unsupported source encoding.');
    const b = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (b.length > qa.MAX_BYTES) throw Error('Choose an SRT no larger than 512 KiB.');
    if ((b[0]===0xef && b[1]===0xbb && b[2]===0xbf) ||
        (b[0]===0xff && b[1]===0xfe) || (b[0]===0xfe && b[1]===0xff))
      throw Error('The file starts with a Unicode BOM. Select UTF-8 / UTF-16 instead of a legacy encoding.');
    if (b.includes(0)) throw Error('Unexpected NUL bytes. This may be a Unicode or binary file, not a legacy-encoded SRT.');
    let utf8 = false;
    try { new TextDecoder('utf-8',{fatal:true}).decode(b); utf8 = true; } catch {}
    let text;
    try { text = new TextDecoder(mode,{fatal:true}).decode(b); }
    catch { throw Error('Cannot decode as '+legacy.get(mode)+'. Confirm the source encoding or re-export as UTF-8; no copy was created.'); }
    return {text, encoding:legacy.get(mode), review:true, utf8};
  }
  function convert(input, mode = 'unicode') {
    const {text, encoding, review, utf8} = read(input, mode);
    if (text.startsWith('\uFEFF')) throw Error('Unexpected extra leading BOM. Re-export a clean copy from the source editor.');
    if (/^WEBVTT(?:[ \t][^\r\n]*)?(?:\r\n|\r|\n|$)/.test(text))
      throw Error('Decoded as '+encoding+', but the file starts with a WEBVTT header. Renaming it .srt does not change its format. Export as SubRip (.srt) in your subtitle editor. No copy was created.');
    // ASS/SSA headers and Events sections are structure, not an encoding. Diagnose only
    // after parsing failed: valid numbered SRT can quote subtitle syntax as dialogue.
    // Verify basic numbered SubRip, but preserve the untouched decoded text in the output.
    let count, rows;
    try { ({count, rows} = qa.check(text, 42, 20, encoding)); }
    catch (error) {
      if (/^\[Script Info\][ \t]*(?:\r\n|\r|\n)/i.test(text) && /^\[Events\][ \t]*$/im.test(text) && /^Dialogue[ \t]*:/im.test(text))
        throw Error('Decoded as '+encoding+', but the file has ASS/SSA subtitle sections, not numbered SRT cues. Open the original in a subtitle editor and export as SubRip (.srt). Check the plain-text result: styled positioning and effects may not carry over. Changing the encoding or filename will not convert the format. No copy was created.');
      throw Error('Decoded as '+encoding+', but the input did not pass the basic SRT format check. '+error.message);
    }
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > qa.MAX_BYTES) throw Error('The UTF-8 copy would exceed 512 KiB. Split the SRT into smaller batches.');
    const replacement = text.includes('\uFFFD');
    let preview = '', previewKind = '', laterPreview = '';
    if (replacement || review) {
      const points = Array.from(text);
      const first = replacement ? points.indexOf('\uFFFD') : points.findIndex(c => c.codePointAt(0) > 127);
      const focus = replacement || first >= 160;
      const start = focus ? Math.max(0, first - 100) : 0;
      const end = Math.min(points.length, focus ? first + 160 : 320);
      const excerpt = (from, to) => (from ? '…' : '') + points.slice(from, to).join('') + (to < points.length ? '…' : '');
      preview = excerpt(start, end);
      previewKind = replacement ? 'replacement' : first === -1 ? 'ascii' : 'non-ascii';
      if (review && previewKind === 'non-ascii') {
        for (let i = points.length - 1; i >= end; i--) {
          if (points[i].codePointAt(0) <= 127) continue;
          laterPreview = excerpt(Math.max(end, i - 100), Math.min(points.length, i + 160));
          break;
        }
      }
    }
    const gbExample=text.length<128&&text.replace(/\r\n?/g,'\n').replace(/\n+$/,'')===
      (gbPrefix+gbCaption).replace(/\r\n/g,'\n');
    // Report timing defects without changing the transcoded subtitle or requiring a new parse.
    const invalid = rows.filter(row=>row.rule==='Nonpositive duration');
    const first = invalid[0];
    const timingWarning = first
      ? 'Timing unchanged: '+invalid.length+(invalid.length===1?' cue ends':' cues end')+
        ' at or before the start. First: block '+first.block+' (cue '+first.id+'). '+first.note
      : '';
    return {bytes, encoding, count, timingWarning, review:!!review || replacement, utf8, replacement,
      synthetic:qa.isExample(text)||gbExample, preview, previewKind, laterPreview};
  }
  function example(format = 'utf16') {
    // Windows-874 encoding of the same two cues as fictional-glyph-probe.srt.
    if (format === 'windows-874') return Uint8Array.from([
      ...new TextEncoder().encode('1\n00:00:01,000 --> 00:00:03,000\nASCII TEST 123\n\n2\n00:00:04,000 --> 00:00:06,000\n'),
      183,180,202,205,186,192,210,201,210,228,183,194,10
    ]);
    if (format === 'gb18030') return Uint8Array.from([...new TextEncoder().encode(gbPrefix),...gbBytes,13,10]);
    if (format === 'utf8-bom') return new TextEncoder().encode('\uFEFF' + qa.encodingSample);
    if (format === 'renamed-ass') return new TextEncoder().encode([
      '[Script Info]','Title: Fictional observatory lesson','ScriptType: v4.00+','',
      '[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
      'Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,The fictional observatory opens at dusk.',''
    ].join('\r\n'));
    if (format === 'renamed-vtt') return new TextEncoder().encode('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nFictional caption.\n');
    if (format === 'bad-timecode') return new TextEncoder().encode('1\n00:00:00.000 --> 00:00:02.000\nFictional caption.\n');
    if (format === 'replacement') return new TextEncoder().encode(qa.replacementSample);
    if (format === 'late-accent') return Uint8Array.from([
      ...new TextEncoder().encode(qa.lateAccentSample.split('é')[0]),
      0xe9, 0x20, 0x97, 0x20, 0x80, 0x35, 0x2e, 0x0d, 0x0a
    ]);
    if (format === 'windows-1252') return Uint8Array.from([
      ...new TextEncoder().encode('1\r\n00:00:00,000 --> 00:00:02,000\r\nCaf'),
      0xe9, 0x20, 0x97, 0x20, 0x80, 0x35, 0x2e, 0x0d, 0x0a
    ]);
    if (format === 'windows-1256') return Uint8Array.from([
      ...new TextEncoder().encode('1\r\n00:00:00,000 --> 00:00:02,000\r\n'),
      0xe3, 0xd1, 0xcd, 0xc8, 0xf0, 0xc7, 0x20, 0xc8, 0xc7, 0xe1, 0xda, 0xc7, 0xe1, 0xe3, 0x2e, 0x0d, 0x0a
    ]);
    const text = qa.encodingSample, bytes = new Uint8Array(2 + 2 * text.length);
    bytes.set([0xff, 0xfe]);
    const view = new DataView(bytes.buffer);
    for (let i = 0; i < text.length; i++) view.setUint16(2 + 2*i, text.charCodeAt(i), true);
    return bytes;
  }
  function downloadName(name) {
    const leaf=String(name??'').split(/[\\/]/).at(-1);
    let stem=leaf.replace(/\.srt$/i,'').replace(/[<>:"|?*\p{Cc}\p{Bidi_Control}]/gu,'_').replace(/^[. ]+|[. ]+$/g,'');
    stem=Array.from(stem).slice(0,54).join('').replace(/[. ]+$/g,'');
    if(/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(stem))stem='captions-'+stem;
    return (stem||'captions')+(/-utf8$/i.test(stem)?'-copy':'-utf8')+'.srt';
  }
  return {convert, example, downloadName, maxBytes:qa.MAX_BYTES};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SrtUtf8;
if (typeof document !== 'undefined') {
  const el = id => document.getElementById(id);
  let output = null, selectedFile = null, turn = 0, downloaded = false, showingExample = null, outputIsExample = false;
  function reset(message) {
    output = null;
    outputIsExample = false;
    downloaded = false;
    el('download').hidden = true;
    el('legacy-preview').hidden = true;
    el('preview-text').textContent = '';
    el('later-preview').hidden = true;
    el('later-preview-text').textContent = '';
    el('reviewed').checked = false;
    el('download').disabled = false;
    el('download').textContent = showingExample ? 'Download sample SRT' : 'Download UTF-8 SRT';
    el('status').textContent = message;
  }
  function prepare(input) {
    const result = SrtUtf8.convert(input, el('source-encoding').value);
    output = result.bytes;
    outputIsExample = result.synthetic;
    if(outputIsExample)el('download').textContent = 'Download sample SRT';
    el('status').textContent = (outputIsExample && !showingExample ? 'Fictional example file. ' : '') + result.encoding + ' → UTF-8 (no BOM). ' + result.count + (result.count === 1 ? ' cue. ' : ' cues. ') +
      (result.review ? 'Check the preview before downloading.' : 'Your copy is ready.') +
      (result.timingWarning ? ' '+result.timingWarning : '');
    if(result.review) {
      el('legacy-preview').hidden = false;
      el('preview-text').textContent = result.preview;
      el('later-preview').hidden = !result.laterPreview;
      el('later-preview-text').textContent = result.laterPreview;
      el('preview-location').textContent = result.previewKind === 'non-ascii'
        ? 'This excerpt includes the first character outside ASCII. Check familiar names and punctuation.'
        : result.previewKind === 'ascii'
        ? 'This file contains only ASCII characters; this excerpt cannot distinguish these encodings.'
        : 'This excerpt includes the first replacement character.';
      el('preview-note').textContent = result.replacement
        ? 'The source already contains � (U+FFFD). Conversion will keep it and cannot recover the original text. If it was not intentional, open an earlier copy and re-export from the original editor.'
        : result.utf8
        ? 'These bytes also decode as UTF-8. Prefer UTF-8 / UTF-16 unless you know the file uses the selected legacy encoding.'
        : 'A legacy encoding can produce readable but incorrect text when selected incorrectly. Check known words and punctuation.';
      el('review-label').textContent = result.replacement
        ? 'I want a copy that preserves the replacement character.'
        : 'I checked the preview and want to use this encoding.';
      el('download').disabled = true;
    }
    el('download').hidden = false;
    return result.review;
  }
  async function readSelection() {
    const seq = ++turn, file = selectedFile;
    reset(file ? 'Reading the file locally…' : '');
    if (!file) return;
    try {
      if (file.size > SrtUtf8.maxBytes) throw Error('Choose an SRT no larger than 512 KiB.');
      const bytes = await file.arrayBuffer();
      if (seq === turn) {
        prepare(bytes);
      }
    } catch (error) {
      if (seq === turn) reset(error.message);
    }
  }
  function leaveExample(resetEncoding) {
    if (!showingExample) return;
    showingExample = null;
    el('example-handoff').hidden = true;
    el('download').textContent = 'Download UTF-8 SRT';
    if (resetEncoding) el('source-encoding').value = 'unicode';
  }
  el('source').addEventListener('change', () => {
    const file = el('source').files[0];
    if (!file && showingExample) return;
    leaveExample(true);
    selectedFile = file || null;
    readSelection();
  });
  const dropZone=el('local-file-drop');
  const hasFiles=event=>Array.from(event.dataTransfer?.types||[]).includes('Files');
  dropZone.addEventListener('dragover',event=>{
    if(hasFiles(event)){event.preventDefault();event.dataTransfer.dropEffect='copy';}
  });
  dropZone.addEventListener('drop',event=>{
    if(!hasFiles(event))return;
    event.preventDefault();
    const files=event.dataTransfer.files;
    if(!files.length)return;
    leaveExample(true);
    el('source').value='';
    selectedFile=files.length===1?files[0]:null;
    if(selectedFile)readSelection();
    else {turn++;reset('Drop one SRT file at a time. No copy was created.');}
  });
  el('source-encoding').addEventListener('change', () => {
    if (showingExample) runExample(showingExample, el('source-encoding').value);
    else readSelection();
  });
  el('own-srt').addEventListener('click', () => {
    leaveExample(true);
    readSelection();
    el('source').focus();
  });
  el('reviewed').addEventListener('change', () => { el('download').disabled = !el('reviewed').checked; });
  function runExample(format, mode = format === 'late-accent' ? 'windows-1252' : ['windows-1252','windows-1256','windows-874','gb18030'].includes(format) ? format : 'unicode') {
    turn++;
    selectedFile = null;
    showingExample = format;
    el('example-handoff').hidden = false;
    el('download').textContent = 'Download sample SRT';
    el('source').value = '';
    el('source-encoding').value = mode;
    reset('');
    el('example-link').href = '?example=' + format;
    try { prepare(SrtUtf8.example(format)); } catch (error) { reset(error.message); }
  }
  el('example').addEventListener('click', () => runExample('utf16'));
  el('legacy-example').addEventListener('click', () => runExample('windows-1252'));
  el('copy-example').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(el('example-link').href);
      el('share-status').textContent = 'Example link copied. It does not include your file.';
    } catch (_) {
      el('share-status').textContent = 'Copy unavailable. You can open the example and copy the address instead.';
    }
  });
  for (const example of ['utf16','utf8-bom','renamed-vtt','renamed-ass','bad-timecode','replacement','windows-1252','windows-1256','windows-874','gb18030','late-accent']){
    if (location.search === '?example='+example) runExample(example);
  }
  if(location.search==='?example=windows-1252&via=subtle') runExample('windows-1252');
  el('download').addEventListener('click', event => {
    if (!output || el('download').disabled) return;
    const url = URL.createObjectURL(new Blob([output], {type:'application/x-subrip;charset=utf-8'}));
    const link = document.createElement('a');
    link.download = outputIsExample || showingExample ? 'sample-captions-utf8.srt' : SrtUtf8.downloadName(selectedFile?.name);
    link.href = url;
    link.click();
    if (event.isTrusted && selectedFile && !showingExample && !outputIsExample && !downloaded) {
      downloaded = true;
      document.querySelector('main[data-kit-id="srt-utf8"]')?.dispatchEvent(new Event('kit:real-tool-run'));
    }
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
