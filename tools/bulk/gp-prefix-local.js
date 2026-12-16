(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const picker = el('gp-file'), note = el('gp-read'), field = el('f-bytes'), run = el('tool-run');
  if (!picker || !field || !note || !run || run.disabled) return;
  let revision = 0;
  function cancel() {
    revision++;
    note.textContent = '';
    run.disabled = false;
  }
  field.addEventListener('input', cancel);
  document.querySelectorAll('[data-kit-demo],#tool-example,#tool-clear-example,#tool-quick-example')
    .forEach(button => button.addEventListener('click', cancel, true));
  picker.addEventListener('change', async () => {
    const file = picker.files[0];
    if (!file) return;
    picker.value = '';
    field.value = '';
    field.dispatchEvent(new Event('input', {bubbles:true}));
    const ticket = ++revision;
    run.disabled = true;
    note.textContent = 'Reading a local prefix…';
    try {
      const bytes = new Uint8Array(await file.slice(0, 77).arrayBuffer());
      if (ticket !== revision) return;
      if (String.fromCharCode(...bytes.slice(0, 16)) === 'SQLite format 3\0') {
        note.textContent = 'This is a SQLite database. Use the SQLite query below and paste the hex result instead.';
      } else if (bytes.length < 8 || bytes[0] !== 71 || bytes[1] !== 80) {
        note.textContent = 'Choose a binary geometry starting with GP (at least 8 bytes). For hex text, paste it in the field below.';
      } else {
        field.value = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        field.dispatchEvent(new Event('input', {bubbles:true}));
        note.textContent = 'Loaded ' + bytes.length + ' of ' + file.size + ' bytes locally. Select Run to check the header.';
      }
    } catch {
      if (ticket === revision) note.textContent = 'Could not read the file. Paste the hex prefix instead.';
    } finally {
      if (ticket === revision) run.disabled = false;
    }
  });
  picker.disabled = false;
})();
