'use strict';
(() => {
  const button = document.querySelector('#cue-lookup-check');
  const output = document.querySelector('#cue-lookup-result');
  if (!button || !output || !window.HTMLTrackElement) return;

  function compare(version) {
    return new Promise(resolve => {
      const video = document.createElement('video');
      const sample = document.createElement('track');
      const error = 'Could not read this track. Retry or download the sample above.';
      const timer = setTimeout(() => finish(error), 8000);
      function finish(message) {
        clearTimeout(timer);
        sample.onload = sample.onerror = null;
        video.remove();
        resolve(message);
      }
      sample.onload = () => {
        const cues = sample.track.cues;
        if (!cues || typeof cues.getCueById !== 'function') return finish(error);
        const lookup = id => {
          const cue = cues.getCueById(id);
          return cue ? cue.text + ' at ' + cue.startTime + ' s' : 'no match';
        };
        finish(cues.length + ' cues loaded. ID 1: ' + lookup('1') + '. ID 2: ' + lookup('2') + '.');
      };
      sample.onerror = () => finish(error);
      video.hidden = true;
      document.body.append(video);
      sample.kind = 'captions';
      sample.srclang = 'en';
      sample.src = 'joined-webvtt-' + version + '-cue-ids.vtt';
      video.append(sample);
      sample.track.mode = 'hidden';
    });
  }

  button.hidden = false;
  button.addEventListener('click', async () => {
    if (button.hasAttribute('aria-disabled')) return;
    button.setAttribute('aria-disabled', 'true');
    output.textContent = 'Loading the two sample tracks…';
    try {
      const results = await Promise.all(['repeated', 'renumbered'].map(compare));
      output.replaceChildren(...results.map((result, index) => {
        const row = document.createElement('p');
        row.textContent = (index ? 'Renumbered: ' : 'Repeated: ') + result;
        return row;
      }));
    } finally {
      button.removeAttribute('aria-disabled');
    }
  });
})();
