'use strict';
const assert = require('node:assert/strict');
const {chromium} = require(process.argv[2] || 'playwright');
const base = 'https://kit.chcbz.net/caption-preflight/';
(async () => {
  const browser = await chromium.launch({executablePath: process.argv[3]});
  try {
    const page = await browser.newPage({viewport:{width:320,height:640}});
    let media = 0;
    await page.route('**/*', r => {
      const url = r.request().url();
      if (!url.startsWith(base)) return r.abort();
      if (url.endsWith('.webm')) media++;
      return r.continue();
    });
    await page.goto(base+'worked-example.html#srt-overlap-video');
    assert.equal(media,0);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const section=page.locator('#srt-overlap-video'), video=section.locator('video');
    assert.equal(await video.getAttribute('preload'),'none');
    assert.equal(await section.locator('a[href*="?example="]').count(),2);
    await video.evaluate(async v=>{await v.play();v.pause();v.currentTime=17;});
    await page.waitForFunction(()=>{
      const v=document.querySelector('video');
      return !v.seeking && v.readyState>=2 && v.currentTime>=17;
    },null,{timeout:8000});
    assert(media>0);
    assert(await video.evaluate(v=>v.videoWidth===720 && v.videoHeight===1280 && v.duration>=20 && v.duration<21));
    console.log('PASS: 320px, no early media request, live playback and seek to final comparison');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
