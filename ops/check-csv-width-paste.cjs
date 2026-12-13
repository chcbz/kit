// Usage: node ops/check-csv-width-paste.cjs PLAYWRIGHT_MODULE CHROMIUM_PATH
const [, , playwright, executablePath] = process.argv;
const assert=require('node:assert/strict');
(async()=>{
 const b=await require(playwright).chromium.launch({executablePath});
 try{
 const p=await b.newPage({viewport:{width:360,height:700}});
 await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
 await p.route('**/*',r=>r.request().method()==='GET'&&/^https:\/\/kit.chcbz.net\/(?!api\/)/.test(r.request().url())?r.continue():r.abort());
 await p.goto('https://kit.chcbz.net/tools/csv-logical-record-width-review/');
 await p.waitForSelector('#width-file:enabled');
 const exact='a,b\n1,'+'x'.repeat(139994);
 for(const text of [exact,exact+',extra']){
 await p.fill('#f-data','');await p.keyboard.insertText(text);await p.click('#tool-run');
 const len=(await p.inputValue('#f-data')).length,out=await p.inputValue('#tool-output');
 // Browser input, unlike setting .value, exercises native maxlength truncation.
 assert.equal(len,text.length);
 if(len===140000) assert.match(out,/different width: 0/);
 else {assert.match(await p.innerText('body')+out,/at most 140,000/);assert.equal(await p.isVisible('#tool-review-csv'),false)}
 }
 }finally{await b.close()}
})()
