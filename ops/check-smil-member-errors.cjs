// After building the site: node ops/check-smil-member-errors.cjs [playwright path] [chromium path]
// No analytics, account or external network.
'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const base='/tools/epub-smil-audio-clip-continuity-review/';
const original='public'+base+'fictional-overlay-selection.epub';
const buffer=execFileSync('python3',['-c',`
import io,sys,zipfile
b=io.BytesIO()
with zipfile.ZipFile(sys.argv[1]) as sample,zipfile.ZipFile(b,'w') as out:
 for name in sample.namelist():
  out.writestr(name,b'<smil><bad>' if name.endswith('chapter-a.smil') else sample.read(name))
sys.stdout.buffer.write(b.getvalue())
`,original]);
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:320,height:720}});
 p.setDefaultTimeout(5000);
 const site='https://kit.invalid';
 await p.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin!==site||u.pathname.includes('analytics'))return route.abort();
  return route.fulfill({path:'public'+u.pathname});
 });
 await p.goto(site+base+'index.html');
 await p.waitForSelector('#epub-smil-continuity-file:enabled');
 await p.context().setOffline(true);
 const upload=async name=>{await p.setInputFiles('#epub-smil-continuity-file',name);await p.waitForSelector('#epub-smil-member:enabled')};
 const choice='#epub-smil-member',next='#smil-next',summary='#smil-summary';
 await upload({name:'broken.epub',mimeType:'application/epub+zip',buffer});
 await p.selectOption(choice,'0');
 await p.waitForFunction(()=>!document.getElementById('epub-smil-continuity-status').textContent.startsWith('Reading'));
 console.log(await p.innerText('#epub-smil-continuity-status'),await p.innerText('#smil-progress'));
 assert(await p.isEnabled(next));assert(await p.isDisabled('#tool-run'));
 async function csv(){
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click(summary)]);
  const s=fs.readFileSync(await dl.path(),'utf8');
  assert(!/chapter|broken|\.smil/.test(s));
  return s;
 }
 const initial=await csv();assert.match(initial,/1,read_error,,,,,,,\r\n2,unchecked,,,,,,,/);
 await p.click(next);await p.waitForSelector('#tool-run:enabled');assert.equal(await p.inputValue(choice),'1');
 await p.click('#tool-run');assert(await p.isDisabled(next));assert.match(await csv(),/1,read_error,,,,,,,\r\n2,checked,/);
 await p.selectOption(choice,'0');await p.waitForFunction(()=>!document.getElementById('epub-smil-continuity-status').textContent.startsWith('Reading'));
 assert(await p.isDisabled(next));
 await upload('public'+base+'fictional-overlay-selection.epub');
 assert(await p.isDisabled(summary));await p.selectOption(choice,'0');await p.waitForSelector('#tool-run:enabled');await p.click('#tool-run');
 await p.click(next);await p.waitForSelector('#tool-run:enabled');await p.click('#tool-run');
 assert.doesNotMatch(await csv(),/read_error|unchecked/);await p.click('#smil-revisit');assert.equal(await p.inputValue(choice),'0');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('passed');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
