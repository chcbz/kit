'use strict';
(() => {
  const field = document.getElementById('local-lookup');
  if (!field || !window.HTMLTrackElement || !window.TextDecoder || !URL.createObjectURL) return;
  const file = field.querySelector('input[type=file]');
  const key = field.querySelector('input[type=text]');
  const button = field.querySelector('button');
  const result = field.querySelector('[role=status]');
  let version = 0, cancel;
  function reset() {
    ++version;
    if (cancel) cancel();
    cancel = null;
    result.textContent = '';
    button.disabled = false;
  }
  key.addEventListener('input', reset);
  file.addEventListener('change', reset);
  field.hidden = false;
  button.addEventListener('click', async () => {
    reset();
    const token = version, source = file.files[0], id = key.value;
    if (!source || !id) {
      result.textContent = 'Choose a WebVTT file and enter a nonempty cue ID.';
      return;
    }
    if (source.size > 1048576) {
      result.textContent = 'Choose a track of 1 MiB or less.';
      return;
    }
    button.disabled = true;
    result.textContent = 'Reading the local track…';
    const video = document.createElement('video');
    const track = document.createElement('track');
    let timer, url, done = false;
    function finish(message) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      track.onload = track.onerror = null;
      video.remove();
      if (url) URL.revokeObjectURL(url);
      if (version !== token) return;
      cancel = null;
      result.textContent = message;
      button.disabled = false;
    }
    cancel = () => finish('');
    const failed = 'Could not read the track. Check the WEBVTT header and UTF-8 encoding.';
    try {
      const bytes = await source.arrayBuffer();
      if (done) return;
      const text = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
      if (!/^WEBVTT(?:[ \t]|\r?\n|\r|$)/.test(text)) return finish(failed);
      url = URL.createObjectURL(new Blob([bytes], {type:'text/vtt'}));
      timer = setTimeout(() => finish('Track loading timed out. Try a smaller excerpt.'), 8000);
      track.onerror = () => finish(failed);
      track.onload = () => {
        const cues = track.track.cues;
        if (!cues || typeof cues.getCueById !== 'function') return finish(failed);
        const first = cues.getCueById(id);
        let position = null, count = 0;
        const shown = [];
        for (let i = 0; i < cues.length; i++) {
          const cue = cues[i];
          if (cue === first) position = i + 1;
          if (cue.id !== id) continue;
          count++;
          if (count <= 20) shown.push(i + 1);
        }
        finish('Loaded cues: ' + cues.length + '. getCueById: ' +
          (position ? 'position ' + position : 'no match') + '. Exact matches: ' + count +
          (count ? '. Positions' + (count > 20 ? ' (first 20)' : '') + ': ' + shown.join(', ') : '') + '.');
      };
      video.hidden = true;
      document.body.append(video);
      track.kind = 'captions';
      track.src = url;
      video.append(track);
      track.track.mode = 'hidden';
    } catch { finish(failed); }
  });
})();
