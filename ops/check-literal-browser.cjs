'use strict';
const assert = require('node:assert/strict');
const base = 'https://kit.chcbz.net/caption-preflight/';
(async()=>{
  const b = await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
  try {
    const p = await b.newPage({viewport:{width:320,height:680}});
    const tracks = [];
    let fail = false;
    await p.route('**/*',r=>{
      const u = r.request().url();
      if(u!=='https://kit.chcbz.net/invitations/' && !u.startsWith(base) && !u.endsWith('/pilot.css'))return r.abort();
      if(u.endsWith('.vtt')){
        tracks.push(u);
        if(fail && u.endsWith('speaker-entity-escaped.vtt'))return r.abort();
      }
      return r.continue();
    });
    await p.goto('https://kit.chcbz.net/invitations/');
    await p.click('a[href$="#literal-browser-test"]');
    await p.waitForURL(base+'webvtt-for-html-video.html#literal-browser-test');
    assert.deepEqual(tracks,[]);
    const check=async()=>{
      await p.click('#literal-check');
      await p.waitForSelector('#literal-output li',{timeout:10000});
      assert.equal(await p.locator('#literal-output li').count(),5);
      assert.equal(await p.locator('video:has(track[src*="literal-"])').count(),0);
    };
    await check();
    assert.equal(new Set(tracks).size,5);
    assert.match(await p.innerText('#literal-status'),/^5 of 5.*2 matched/);
    assert.deepEqual(await p.locator('#literal-output code').allTextContents(),[
      '[empty text]', 'Plan <b>beta</b> & review --> approve.',
      'Plan &lt;b&gt;beta&lt;/b&gt; &amp; review --&gt; approve.',
      'A & B : Type & literally.', 'A & B <sales>: Type &amp; literally.'
    ]);
    assert.equal(await p.locator('#literal-output b,#literal-output sales').count(),0);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    fail=true;
    await check();
    assert.match(await p.innerText('#literal-status'),/^4 of 5.*1 matched/);
    assert.match(await p.innerText('#literal-output'),/could not be loaded/);
    console.log('PASS: 320px five native text controls, no eager VTT load, partial failure and cleanup');
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
