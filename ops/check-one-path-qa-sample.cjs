'use strict';
// Repeat the two-viewport example on an isolated, purposely faulty mock.
const assert = require('node:assert/strict');
const { chromium } = require(process.argv[2] || 'playwright');
const size = { desktop: { width: 1280, height: 800 }, mobile: { width: 360, height: 640 } };
const fixture = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Questionnaire mock A</title><main>
<h1>Welcome</h1><button id="start">Start</button>
<section id="details" hidden><h2>Details</h2><label>Draft name <input id="draft" required></label>
<button id="next" type="button">Continue</button><p id="status" role="status"></p></section>
<section id="review" hidden><h2>Review</h2><p id="review-name"></p></section></main>
<script>
document.querySelector('#start').onclick = e => { e.target.hidden = true; document.querySelector('#details').hidden = false; };
document.querySelector('#next').onclick = () => {
  const name = document.querySelector('#draft');
  if (!name.reportValidity()) return;
  const status = document.querySelector('#status');
  status.textContent = 'Saving…';
  if (!matchMedia('(max-width: 480px)').matches) return;
  setTimeout(() => {
    status.textContent = '';
    document.querySelector('#details').hidden = true;
    document.querySelector('#review-name').textContent = name.value;
    document.querySelector('#review').hidden = false;
  }, 100);
};
</script></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: process.argv[3] });
  try {
    const result = {};
    for (const [key, viewport] of Object.entries(size)) {
      const ctx = await browser.newContext({ viewport, isMobile: key === 'mobile', hasTouch: key === 'mobile', offline: true });
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          const p = await ctx.newPage();
          await p.route('**/*', r => r.abort());
          await p.setContent(fixture);
          await p.getByRole('button', { name: 'Start' }).click({ timeout: 3000 });
          await p.getByRole('textbox', { name: 'Draft name' }).fill('Example 47');
          await p.getByRole('button', { name: 'Continue' }).click();
          const review = p.getByRole('heading', { name: 'Review' });
          let reached = true;
          try { await review.waitFor({ state: 'visible', timeout: 3000 }); }
          catch (err) { if (err.name !== 'TimeoutError') throw err; reached = false; }
          assert.equal(reached, key === 'mobile');
          if (reached) assert.equal(await p.locator('#review-name').innerText(), 'Example 47');
          else {
            assert.equal(await p.getByRole('status').innerText(), 'Saving…');
            if (attempt === 0 && process.argv[4])
              await p.screenshot({ path: process.argv[4], clip: { x: 0, y: 0, width: 520, height: 200 } });
          }
          assert.equal(await p.getByRole('button', { name: 'Submit' }).count(), 0);
          await p.close();
        }
        result[key] = key === 'mobile' ? '2/2 Review with expected draft' : '0/2 Review within 3 seconds; Saving remained visible';
      } finally { await ctx.close(); }
    }
    console.log(JSON.stringify({ chromium: browser.version(), start: '2/2 each viewport', ...result, submit: 'not run' }));
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
