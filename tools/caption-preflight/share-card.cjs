'use strict';
// Reproduce the social card from the live converter with a built-in fictional cue.
const assert = require('node:assert/strict');
const path = require('node:path');
const origin = 'https://kit.chcbz.net';
const {chromium} = require(process.argv[2] || 'playwright');
const file = path.resolve(__dirname, '../../public/caption-preflight/utf8/share.png');

(async () => {
  const browser = await chromium.launch({executablePath:process.argv[3], timeout:10000});
  try {
    const page = await browser.newPage({viewport:{width:1200,height:630}, deviceScaleFactor:1});
    await page.addInitScript(() => Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin===origin && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
    });
    await page.goto(origin+'/caption-preflight/utf8/?example=windows-1252');
    await page.getByText('Café — €5.',{exact:false}).first().waitFor();
    assert.match(await page.locator('#preview-text').innerText(),/Café — €5\./);
    assert.equal(await page.locator('#download').isDisabled(),true);
    assert.equal(await page.locator('#source').inputValue(),'');
    await page.addStyleTag({content:`
      :root,body{background:#1c3b32}
      p:has(#example-link){display:none}
      main{box-sizing:border-box;max-width:none;width:1088px;margin:40px auto;
        padding:30px 48px 32px;background:#f5f6f0;border-radius:18px}
      nav,footer,#why-utf8,#source,#example,#legacy-example,#download,
      #copy-example,#example-link,#share-status,#own-srt,#preview-note,
      #legacy-preview label,section[aria-labelledby="convert-title"] > p.muted{display:none}
      header{border:0;margin:0;padding:0}
      .kicker{margin:0;color:#34654f}
      h1{font-size:52px;margin:6px 0 8px}
      header>p:last-child{margin:0;font-size:19px;max-width:850px}
      section[aria-labelledby="convert-title"]{margin-top:16px;padding-top:10px}
      #convert-title{display:none}
      section[aria-labelledby="convert-title"]>p{margin:6px 0}
      #preview-text{font-size:23px;padding:14px 20px;margin:9px 0 0;border-radius:8px;
        min-height:98px;background:#e7ede1;border:1px solid #c3d4bf}
    `});
    const preview = await page.locator('#preview-text').boundingBox();
    assert.ok(preview && preview.y + preview.height < 610);
    await page.screenshot({path:file,animations:'disabled'});
    console.log(file);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
