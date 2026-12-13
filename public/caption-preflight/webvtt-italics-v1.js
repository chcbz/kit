'use strict';
(() => {
  const el = id => document.getElementById('vtt-italic-' + id);
  if (!window.VTTCue?.prototype?.getCueAsHTML || !el('test')) return;
  const input = el('input'), output = el('result');
  function inspect(payload) {
    const fragment = new VTTCue(0, 2, payload).getCueAsHTML();
    const count = fragment.querySelectorAll('i').length;
    const literal = /<\/?i>/i.test(fragment.textContent);
    return 'Italic elements: ' + count + '. Literal <i> or </i> text: ' + (literal ? 'yes.' : 'no.');
  }
  function check(compare) {
    try {
      if (compare) {
        output.textContent = 'Markup — ' + inspect('<i>Quiet</i>') +
          '\nEscaped — ' + inspect('&lt;i&gt;Quiet&lt;/i&gt;');
      } else if (!input.value.trim() || input.value.length > 8000 ||
          /-->|[\r\n][ \t]*\n/.test(input.value)) {
        output.textContent = 'Paste only the text of one cue (up to 8,000 characters), without timestamps or blank lines.';
      } else {
        output.textContent = 'Your cue — ' + inspect(input.value);
      }
    } catch {
      output.textContent = 'Cue parsing unavailable. Compare the two downloadable tracks instead.';
    }
  }
  input.addEventListener('input', () => { output.textContent = ''; });
  el('run').addEventListener('click', () => check(false));
  el('compare').addEventListener('click', () => check(true));
  el('clear').addEventListener('click', () => {
    input.value = output.textContent = '';
    input.focus();
  });
  el('test').hidden = false;
})();
