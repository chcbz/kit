'use strict';
(() => {
  const run = document.getElementById('literal-check');
  const output = document.getElementById('literal-output');
  const status = document.getElementById('literal-status');
  if (!run || !output || !status || !('HTMLTrackElement' in window)) return;

  const plan = 'Plan <b>beta</b> & review --> approve.';
  const speaker = 'A & B <sales>: Type &amp; literally.';
  const examples = [
    ['Punctuation: raw', 'literal-punctuation-raw.vtt', plan],
    ['Punctuation: escaped once', 'literal-punctuation-escaped.vtt', plan],
    ['Punctuation: escaped twice', 'literal-punctuation-double-escaped.vtt', plan],
    ['Speaker: raw', 'literal-speaker-entity-raw.vtt', speaker],
    ['Speaker: escaped once', 'literal-speaker-entity-escaped.vtt', speaker]
  ];
  function inspect([label, file, expected]) {
    return new Promise(resolve => {
      const video = document.createElement('video');
      video.hidden = true;
      const track = document.createElement('track');
      track.kind = 'captions';
      track.srclang = 'en';
      const timer = setTimeout(() => finish('Timed out.'), 8000);
      function finish(note, match = false, text) {
        clearTimeout(timer);
        track.onload = track.onerror = null;
        video.remove();
        resolve({label, note, match, text});
      }
      track.onerror = () => finish('Track could not be loaded.');
      track.onload = () => {
        try {
          const cues = track.track.cues;
          if (!cues || cues.length !== 1) return finish(cues ? cues.length+' cues; expected one.' : 'Cue list unavailable.');
          const cue = cues[0];
          const text = cue.getCueAsHTML().textContent;
          const timing = cue.startTime === 1 && cue.endTime === 3;
          const note = '1 cue, '+cue.startTime+'–'+cue.endTime+' s. '+(timing ? '' : 'Unexpected timing. ')+
            (text === expected ? 'Text matches.' : 'Text differs.');
          finish(note, timing && text === expected, text);
        } catch { finish('Decoded cue text unavailable.'); }
      };
      track.src = file;
      video.append(track);
      document.body.append(video);
      track.track.mode = 'hidden';
    });
  }
  run.hidden = false;
  run.onclick = async () => {
    if (run.hasAttribute('aria-disabled')) return;
    run.setAttribute('aria-disabled','true');
    output.replaceChildren();
    status.textContent = 'Reading the five sample tracks…';
    try {
      const rows = await Promise.all(examples.map(inspect));
      for (const {label,note,text} of rows) {
        const item = document.createElement('li');
        const title = document.createElement('strong');
        title.textContent = label;
        item.append(title, ': '+note);
        if (text !== undefined) {
          const decoded = document.createElement('code');
          decoded.textContent = text || '[empty text]';
          item.append(document.createElement('br'), decoded);
        }
        output.append(item);
      }
      const read = rows.filter(row => row.text !== undefined).length;
      status.textContent = read+' of 5 tracks returned one cue with a text result (including empty text). '+rows.filter(row => row.match).length+
        ' matched both the intended text and timing.'+(read<5 ? ' Check unavailable results separately.' : '');
    } catch { status.textContent = 'Could not compare the tracks. Try the downloadable files instead.'; }
    finally { run.removeAttribute('aria-disabled'); }
  };
})();
