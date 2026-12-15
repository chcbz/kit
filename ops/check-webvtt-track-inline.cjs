'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const path=require('node:path');
require('../tools/bulk/free-stream-delivery');
const id='webvtt-track-inline-timestamp-review',tool=KitPack.find(t=>t.id===id);
const source=tool.fields[0][2],control=tool.repairedFixture;
const csv=s=>tool.reviewCsv({source:s}),head='cue_timing_line,payload_line,utf16_column,issue\r\n';
const expected=head+'3,4,1,timestamp_not_inside\r\n6,8,6,timestamp_not_increasing\r\n';
assert.equal(csv(source),expected);
assert.equal(csv('\uFEFF'+source.replace(/\n/g,'\r\n')+'\r\n'),expected);
assert.equal(csv(control),head);
const body=s=>'WEBVTT\n\nNOTE <00:99.000>\n\n00:01.000 --> 00:05.000\n'+s;
assert.equal(csv(body('<00:04.000>up\n<00:02.000>back\n<00:03.000>still behind')),
  head+'5,7,1,timestamp_not_increasing\r\n5,8,1,timestamp_not_increasing\r\n');
assert.equal(csv(body('🎵<00:05.000> end <00:62.000> bad\n<00:04.000')),head+
  '5,6,3,timestamp_not_inside\r\n5,6,19,timestamp_malformed\r\n5,7,1,timestamp_malformed\r\n');
assert.equal(csv(body('&lt;00:00.000&gt; <b>literal</b>')),head);
const nested='🎵 <draft <00:04.000>one\n<00:03.000>two',
  escaped=nested.replace('<draft','&lt;draft');
assert.equal(csv(body(nested)),head+'5,6,11,timestamp_after_unclosed_angle\r\n');
assert.equal(csv(body(escaped)),head+'5,7,1,timestamp_not_increasing\r\n');
assert.equal(csv(body('<draft\n<00:06.000>')),head+'5,7,1,timestamp_after_unclosed_angle\r\n');
assert.equal(csv(body('<00:04.000><b>word</b> <00:05.000>')),head+'5,6,24,timestamp_not_inside\r\n');
const angle=tool.angleFixtures;
assert.equal(angle.raw.replace('<draft','&lt;draft'),angle.escaped);
assert.equal(csv(angle.raw),head+'3,4,8,timestamp_after_unclosed_angle\r\n');
assert.equal(csv(angle.escaped),head);
for(const value of Object.values(angle))
  assert.equal(tool.isFictionalRun({source:'\uFEFF'+value.replace(/\n/g,'\r\n')+'\r\n'}),true);
assert.throws(()=>csv(body('A\n00:02.000 --> 00:03.000\nB')),/hide a cue boundary/);
assert.equal(tool.isFictionalRun({source:control+'\n'}),true);
assert.equal(tool.isFictionalRun({source:control.replace('Ready','Original')}),false);

async function verify(){
  if(!process.argv[2])return console.log('WebVTT track timestamps: source assertions passed.');
  const {chromium}=require(process.argv[2]);
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const ctx=await browser.newContext({viewport:{width:360,height:740},serviceWorkers:'block'});
    const site='https://kit.chcbz.net',base=site+'/tools/'+id+'/';
    await ctx.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
    const stage=process.argv[4];
    await ctx.route('**/*',r=>{
      const req=r.request(),url=new URL(req.url());
      if(req.method()!=='GET'||url.origin!==site||url.pathname.startsWith('/api/'))return r.abort();
      if(stage&&url.href.startsWith(base)&&url.pathname===new URL(base).pathname)
        return r.fulfill({path:path.join(stage,'tools',id,'index.html')});
      if(stage&&/^\/portal-assets\/kit-free-stream-delivery-[a-f0-9]+\.js$/.test(url.pathname))
        return r.fulfill({path:path.join(stage,'portal-assets',path.basename(url.pathname))});
      return r.continue();
    });
    const p=await ctx.newPage();p.setDefaultTimeout(10000);
    for(const [path,term] of [['/','WebVTT full track karaoke timestamp goes backward'],['/zh/','WebVTT 整轨逐词时间标签倒退']]){
      await p.goto(site+path);await p.getByRole('searchbox').fill(term);
      assert.equal(await p.locator('.grid [data-tool]:visible').first().getAttribute('data-tool'),'tools/'+id);
    }
    await p.goto(site+'/caption-preflight/webvtt-for-html-video.html#inline-timestamp-before-remux');
    await p.getByRole('link',{name:'scan the full WebVTT track for inline timestamps'}).click();
    assert.equal(p.url(),base+'#example');
    for(const [fixture,value] of [['track',source],['control',control]]){
      const r=await ctx.request.get(base+'fictional-'+fixture+'.vtt');
      assert.ok(r.ok());assert.equal(await r.text(),value+'\n');
    }
    for(const [fixture,value] of Object.entries(angle)){
      const r=await ctx.request.get(base+'fictional-angle-'+fixture+'.vtt');
      assert.ok(r.ok());assert.equal(await r.text(),value+'\n');
    }
    await p.evaluate(()=>{window.runs=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.runs++);});
    await ctx.setOffline(true);
    const run=()=>p.locator('#tool-run').click(),file=p.locator('#tool-vtt-file'),
      field=p.locator('#f-source'),out=p.locator('#tool-output');
    const put=async text=>{
      await file.setInputFiles({name:'private-track.vtt',mimeType:'text/vtt',buffer:Buffer.from(text)});
      await p.waitForFunction(s=>document.querySelector('#f-source').value===s,text);
    };
    await put(source+'\n');await run();assert.equal(await out.inputValue(),tool.expected);
    const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#tool-review-csv').click()]);
    assert.equal((await readFile(await d.path(),'utf8')).replace(/^\uFEFF/,''),expected);
    await put(control+'\n');await run();assert.match(await out.inputValue(),/Findings: 0\./);
    assert.equal(await p.evaluate(()=>window.runs),0);
    for(const value of Object.values(angle)){
      await put(value+'\n');await run();
      assert.equal(await out.inputValue(),tool.run({source:value}));
    }
    assert.equal(await p.evaluate(()=>window.runs),0,'public angle fixtures must never count as use');
    await field.fill(control.replace('Ready','Localized'));await run();
    assert.equal(await p.evaluate(()=>window.runs),1);
    const browserTimes=await p.evaluate(values=>values.map(text=>{
      const walker=document.createTreeWalker(new VTTCue(1,5,text).getCueAsHTML(),NodeFilter.SHOW_PROCESSING_INSTRUCTION);
      const values=[];for(let n=walker.nextNode();n;n=walker.nextNode())if(n.target==='timestamp')values.push(n.data);
      return values;
    }),[nested,escaped,angle.raw,angle.escaped]);
    assert.deepEqual(browserTimes,[['00:00:03.000'],['00:00:04.000','00:00:03.000'],
      ['00:00:04.000'],['00:00:02.000','00:00:04.000']]);
    await put(body(nested));await run();
    assert.match(await out.inputValue(),/Line 6, column 11.*unclosed </);
    assert.doesNotMatch(await out.inputValue(),/must exceed/);
    const [angleCsv]=await Promise.all([p.waitForEvent('download'),p.locator('#tool-review-csv').click()]);
    assert.equal((await readFile(await angleCsv.path(),'utf8')).replace(/^\uFEFF/,''),csv(body(nested)));
    await file.setInputFiles({name:'bad.vtt',mimeType:'text/vtt',buffer:Buffer.from('not WebVTT')});
    await p.waitForFunction(()=>document.querySelector('#f-source').value==='');
    assert.equal(await p.locator('#tool-result').isVisible(),false);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),360);
    const metrics=await browser.newContext({serviceWorkers:'block'});
    const relay='https://metrics.chcbz.net';
    await metrics.route('**/*',r=>{
      const req=r.request(),u=new URL(req.url());
      if(req.method()==='GET'&&[site,relay].includes(u.origin)&&!u.pathname.startsWith('/api/'))return r.continue();
      if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
        return r.fulfill({contentType:'application/javascript',body:'/* collector intercepted */'});
      return r.abort();
    });
    const tagged=await metrics.newPage();
    tagged.setDefaultTimeout(10000);
    await tagged.goto(site+'/invitations/');
    await tagged.locator('#webvtt-track-word-timing a').click();
    assert.equal(tagged.url(),base+'?via=kit-invitations#example');
    const assertLabel=async label=>{
      const el=await tagged.locator('iframe.kit-analytics-frame').elementHandle();
      const frame=await el.contentFrame();
      await frame.waitForFunction(([base,label])=>window.dataLayer?.some(x=>x[1]==='page_view'&&x[2]?.page_location===base&&x[2]?.kit_entry===label),[base,label]);
    };
    await assertLabel('kit_invitations');
    const rss=await metrics.request.get(site+'/invitations/field-notes.rss');
    const rssUrl=base+'?via=kit-field-notes#example';
    const feed=await rss.text(),guideUrl=site+'/caption-preflight/webvtt-for-html-video.html#inline-timestamp-before-remux';
    assert.ok(feed.includes(rssUrl));
    assert.equal(feed.split('<guid>'+guideUrl+'</guid>').length,2);
    assert.ok(feed.includes('<link>'+guideUrl+'</link>'));
    await tagged.goto(guideUrl);
    for(const [name,label] of [['raw','raw bracket track'],['escaped','escaped control']]){
      const [file]=await Promise.all([tagged.waitForEvent('download'),tagged.locator('#inline-timestamp-before-remux').getByRole('link',{name:label,exact:true}).click()]);
      assert.equal(await readFile(await file.path(),'utf8'),angle[name]+'\n');
    }
    await tagged.goto(rssUrl);
    await assertLabel('field_notes_rss');
    console.log('Live WebVTT track timestamps: bilingual search, guide, 360px offline file QA, positional CSV, sample exclusion and intercepted referral tags passed.');
  }finally{await browser.close();}
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
