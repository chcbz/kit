'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises');
const path=require("node:path"), {existsSync}=require("node:fs");
const stage=process.argv[4]?path.resolve(process.argv[4]):null;
const {zipMembers}=require('./epub-opf-fixture.cjs');
const {chromium}=require(process.argv[2]);
const host='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const slug='zip-delivery-case-collision-review',url=host+'/tools/'+slug+'/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const ctx=await browser.newContext({viewport:{width:360,height:640},acceptDownloads:true});
    await ctx.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(route.request().method()!=='GET')return route.abort();
      if(stage&&u.origin===host&&!u.pathname.startsWith('/api/')){
        const root=path.join(stage,'public'),file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
        assert.ok(file.startsWith(root+path.sep));
        return existsSync(file)?route.fulfill({path:file}):route.abort();
      }
      if(stage&&u.origin===relay&&/^\/kit\/tool-analytics-frame-v1\.(html|js)$/.test(u.pathname))
        return route.fulfill({path:path.join(stage,'portal',path.basename(u.pathname))});
      if(!stage&&process.env.KIT_ZIP_STAGED_HTML&&u.href.startsWith(url)&&u.pathname===new URL(url).pathname&&route.request().isNavigationRequest())
        return route.fulfill({path:process.env.KIT_ZIP_STAGED_HTML,contentType:'text/html'});
      if(process.env.KIT_ZIP_STAGED_ASSET&&u.origin===host&&/^\/portal-assets\/kit-free-zip-handoff-[a-f0-9]+\.js$/.test(u.pathname))
        return route.fulfill({path:process.env.KIT_ZIP_STAGED_ASSET,contentType:'application/javascript'});
      if(process.env.KIT_ZIP_STAGED_FOCUS&&u.href===url+'zip-delivery-result-focus-v3.js')
        return route.fulfill({path:process.env.KIT_ZIP_STAGED_FOCUS,contentType:'application/javascript'});
      if(!stage&&((u.origin===host&&!u.pathname.startsWith('/api/'))||u.origin===relay))return route.continue();
      if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')return route.fulfill({contentType:'application/javascript',body:'/* intercepted */'});
      return route.abort();
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(12000);
    const expand=async id=>{
      const group=page.locator('#'+id);
      if(await group.getAttribute('open')===null)await group.locator('summary').click();
    };
    await page.goto(url);
    const geometry=await page.evaluate(()=>['zip-collision-entries','tool-run','tool-example','zip-collision-destination-options'].map(id=>{
      const {top,bottom}=document.getElementById(id).getBoundingClientRect();
      return {top:Math.round(top),bottom:Math.round(bottom)};
    }));
    assert.ok(geometry.slice(0,3).every(r=>r.top>=0&&r.bottom<=640),JSON.stringify(geometry));
    assert.ok(geometry[1].bottom<geometry[3].top,JSON.stringify(geometry));
    console.log('Mobile ZIP picker, run, example and optional comparison bounds:',JSON.stringify(geometry));
    const guide=host+'/collections/media/compare-sha256-delivery-manifests.html';
    const fromGuide=url+'?via=kit-checksum-guide';
    const checksumFrame=async()=>{
      const frame=page.frames().find(f=>f.url().startsWith(relay))??
        await page.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
      await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='page_view'&&x[2]?.kit_entry==='kit_checksum_guide'),null,{polling:50});
      return frame;
    };
    await page.goto(guide);
    const direct=page.getByRole('link',{name:'Open the ZIP filename checker'});
    const entry=await direct.evaluate(el=>{const r=el.getBoundingClientRect();return {top:Math.round(r.top),bottom:Math.round(r.bottom)};});
    assert.ok(entry.top>0&&entry.bottom<=640,JSON.stringify(entry));
    await direct.click();
    assert.equal(page.url(),fromGuide);
    const directFrame=await checksumFrame();
    await page.locator('#zip-collision-entries').waitFor({state:'visible'});
    await page.locator('#zip-collision-delivery-names summary').click();
    await page.locator('#f-entries').fill('private-guide.txt\nPRIVATE-GUIDE.TXT');
    await page.locator('#tool-run').click();
    assert.match(await page.locator('#tool-output').inputValue(),/Findings: 1\./,await page.locator('#tool-status').textContent());
    await directFrame.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='kit_tool_run'&&x[2]?.kit_entry==='kit_checksum_guide'),null,{polling:50});
    const guideEvents=await directFrame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2]]));
    assert.deepEqual(guideEvents.map(([name])=>name),['page_view','kit_tool_run']);
    assert.ok(guideEvents.every(([,p])=>p.page_location===url));
    assert.doesNotMatch(JSON.stringify(guideEvents),/private-guide|via=|compare-sha256/i);
    await page.goto(guide);
    await page.getByRole('link',{name:'Compare the archive with an independent delivery checklist'}).click();
    assert.equal(page.url(),fromGuide+'#expected-archive-paths');
    await checksumFrame();
    await page.locator('#expected-archive-paths').waitFor({state:'visible'});
    console.log('Checksum guide: direct ZIP entry at '+entry.top+'–'+entry.bottom+'px; independent-checklist deep link opens.');
    await page.goto(guide);
    await page.getByRole('link',{name:'Check its stored filenames for case collisions before extracting it'}).click();
    assert.equal(page.url(),fromGuide+'#report-archive-case');
    await checksumFrame();
    await page.locator('#report-archive-case').waitFor({state:'visible'});
    for(const invalid of [fromGuide+'#unknown',fromGuide+'&value=private',host+'/tools/csv-record-physical-line-locator/?via=kit-checksum-guide']){
      await page.goto('about:blank'); // Force a fresh landing rather than a same-document hash change.
      await page.goto(invalid);
      assert.equal(await page.locator('.kit-analytics-frame').count(),0,invalid);
    }
    await page.addInitScript(()=>{if(location.hash==='#report-archive-case'&&location.search==='?via=kit-checksum-guide')
      Object.defineProperty(navigator,'globalPrivacyControl',{value:true});});
    await page.goto(guide);
    await page.getByRole('link',{name:'Check its stored filenames for case collisions before extracting it'}).click();
    assert.equal(await page.locator('.kit-analytics-frame').count(),0);
    await page.goto(host+'/tools/gerber-job-zip-layer-readback/');
    await page.getByRole('link',{name:'Review archive-wide filename collisions separately'}).click();
    assert.equal(page.url(),url+'#example');
    const frame=page.frames().find(f=>f.url().startsWith(relay))??await page.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
    await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'&&x[1]==='page_view'));
    const events=async()=>{
      await frame.evaluate(()=>{window.zipBarrier=false;addEventListener('message',function finish(e){
        if(e.data!=='qa-zip-barrier')return;
        window.zipBarrier=true;removeEventListener('message',finish);
      });});
      await page.locator('.kit-analytics-frame').evaluate(el=>el.contentWindow.postMessage('qa-zip-barrier','https://metrics.chcbz.net'));
      await frame.waitForFunction(()=>window.zipBarrier,null,{polling:50});
      return frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],x[2]]));
    };
    const sample=async name=>{
      if(stage) return {name,mimeType:'application/zip',buffer:await fs.readFile(path.join(stage,'public','tools',slug,name))};
      const response=await ctx.request.get(url+name);assert.ok(response.ok());
      return {name,mimeType:'application/zip',buffer:await response.body()};
    };
    const [bad,good,dest]=await Promise.all(['conflicting-delivery','repaired-delivery','destination'].map(s=>sample('fictional-'+s+'.zip')));
    await ctx.setOffline(true);
    const target=page.locator('#f-target'),entries=page.locator('#f-entries'),result=page.locator('#tool-output');
    const status=page.locator('#tool-status'),run=page.locator('#tool-run');
    const pick=async(id,data)=>{await page.locator('#zip-collision-'+id).setInputFiles(data);await status.getByText(/loaded locally/).waitFor();};
    await expand('zip-collision-destination-options');
    await pick('entries',bad);await pick('target',dest);await run.click();
    assert.match(await result.inputValue(),/Findings: 4\./);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'tool-result');
    assert.equal(await page.getByRole('region',{name:'ZIP filename findings'}).count(),1);
    // Scroll offsets round to whole CSS pixels. Keep the actual result label fully visible.
    assert(await page.locator('#tool-result').evaluate(el=>{
      const r=el.getBoundingClientRect(),label=el.querySelector('label').getBoundingClientRect();
      return r.top>=-0.5&&r.top<innerHeight&&label.top>=0&&label.bottom<=innerHeight;
    }));
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
    assert.equal(await fs.readFile(await download.path(),'utf8'),'source,line,other_source,other_line,issue_code\r\narchive,2,archive,1,folded_file_path\r\narchive,3,archive,4,file_directory_path\r\narchive,5,destination,1,existing_folded_path\r\narchive,6,destination,2,existing_same_path\r\n');
    await pick('entries',good);await run.click();
    assert.match(await result.inputValue(),/Findings: 0\./);
    await page.locator('#zip-collision-target').setInputFiles({...dest,buffer:dest.buffer.subarray(0,-1)});
    await status.getByText(/No ordinary ZIP end record/).waitFor();
    assert.equal(await target.inputValue(),'');
    await expand('zip-collision-delivery-names');
    await entries.fill((await entries.inputValue())+'\nprivate-check.txt');await run.click();
    assert.ok(await page.locator('#tool-result').isHidden());
    assert.notEqual(await page.evaluate(()=>document.activeElement.id),'tool-result');
    await pick('target',dest);
    assert.equal((await events()).filter(x=>x[0]==='kit_tool_run').length,0);
    await run.click();
    const measured=(await events()).filter(x=>x[0]==='kit_tool_run');
    assert.equal(measured.length,1);
    assert.doesNotMatch(JSON.stringify(measured),/private-check|README|fictional-destination/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    await ctx.setOffline(false);
    await page.reload();
    await ctx.setOffline(true);
    await expand('zip-collision-delivery-names');
    await expand('zip-collision-destination-options');
    await entries.fill('private-source.txt');
    assert.equal(await target.inputValue(),'');
    await target.fill('real-target.txt');
    await entries.fill('REAL-TARGET.TXT');await run.click();
    assert.match(await result.inputValue(),/archive line 1 vs destination line 1/);

    await ctx.setOffline(false);
    const reportLink=url+'?via=kit-field-notes#report-archive-case';
    const feed=stage ? await fs.readFile(path.join(stage,'public','invitations','field-notes.rss'),'utf8') : await (await ctx.request.get(host+'/invitations/field-notes.rss')).text();
    assert.ok(feed.includes('<link>'+reportLink+'</link>'));
    const [reportConflict,reportControl]=await Promise.all(['conflict','control'].map(s=>sample('fictional-report-'+s+'.zip')));
    assert.equal((await page.goto(guide+'#zip-directory-case')).status(),200);
    const fixtureDownload=async name=>{
      const [d]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name,exact:true}).click()]);
      return {name:d.suggestedFilename(),mimeType:'application/zip',buffer:await fs.readFile(await d.path())};
    };
    const folderAlias=await fixtureDownload('Parent-directory alias');
    const folderControl=await fixtureDownload('Parent-directory control');
    assert.equal((await page.goto(reportLink)).status(),200);
    const taggedFrame=page.frames().find(f=>f.url().startsWith(relay))??await page.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
    await taggedFrame.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='page_view'&&x[2]?.kit_entry==='field_notes_rss'),null,{polling:50});
    await page.setViewportSize({width:360,height:640});
    await ctx.setOffline(true);
    const pickerJump=page.getByRole('link',{name:'Go to the local delivery ZIP picker',exact:true});
    await pickerJump.press('Enter');
    await page.waitForURL(url+'?via=kit-field-notes#zip-collision-entries');
    await page.waitForFunction(()=>{
      const box=document.querySelector('#zip-collision-entries').getBoundingClientRect();
      return box.top>=-1&&box.bottom<=innerHeight;
    });
    assert.equal(await entries.inputValue(),'');
    await pick('entries',reportConflict);assert.equal(await target.inputValue(),'');
    await page.getByRole('link',{name:'go to Run',exact:true}).press('Enter');
    await page.waitForURL(url+'?via=kit-field-notes#tool-run');
    assert.equal(await run.evaluate(el=>el===document.activeElement),true);
    assert.equal(await entries.inputValue(),'orders/day.csv\norders/Day.csv');
    await page.keyboard.press('Enter');
    assert.equal(await entries.inputValue(),'orders/day.csv\norders/Day.csv');
    assert.match(await result.inputValue(),/Archive entries: 2; destination entries: 0\.\nFindings: 1\./);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'tool-result');
    await pick('entries',reportControl);await run.click();
    assert.equal(await entries.inputValue(),'orders/day.csv\norders/day-alt.csv');
    assert.match(await result.inputValue(),/Archive entries: 2; destination entries: 0\.\nFindings: 0\./);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    await expand('zip-collision-delivery-names');
    await entries.fill('Docs/A.txt\ndocs/B.txt');
    await run.click();
    assert.match(await result.inputValue(),/Findings: 1\.\narchive line 2 vs archive line 1: distinct archive directory names/);
    const [folderFindings]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
    assert.equal(await fs.readFile(await folderFindings.path(),'utf8'),'source,line,other_source,other_line,issue_code\r\narchive,2,archive,1,folded_directory_path\r\n');
    await pick('entries',folderAlias);await run.click();
    assert.equal(await entries.inputValue(),'Docs/A.txt\ndocs/B.txt');
    assert.match(await result.inputValue(),/Findings: 1\.\narchive line 2 vs archive line 1: distinct archive directory names/);
    await pick('entries',folderControl);await run.click();
    assert.equal(await entries.inputValue(),'Docs/A.txt\nDocs/B.txt');
    assert.match(await result.inputValue(),/Findings: 0\./);
    await ctx.setOffline(false);
    await expand('zip-collision-delivery-names');
    await entries.fill('private-report.csv\nPRIVATE-REPORT.csv');
    await run.click();
    assert.match(await result.inputValue(),/Findings: 1\./,await status.textContent());
    await taggedFrame.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='kit_tool_run'&&x[2]?.kit_entry==='field_notes_rss'),null,{timeout:5000,polling:50});
    assert.deepEqual(await taggedFrame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>x[1])),['page_view','kit_tool_run']);

    const checklistLink=url+'?via=kit-field-notes#expected-archive-paths';
    assert.ok(feed.includes('<link>'+checklistLink+'</link>'));
    const [incomplete,both]=await Promise.all(['incomplete','both'].map(s=>sample('fictional-linked-'+s+'.zip')));
    await page.goto('about:blank');
    assert.equal((await page.goto(checklistLink)).status(),200);
    await page.locator('#expected-archive-paths').waitFor({state:'visible'});
    const checklistFrame=page.frames().find(f=>f.url().startsWith(relay))??await page.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
    await checklistFrame.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='page_view'&&x[2]?.kit_entry==='field_notes_rss'),null,{polling:50});
    await ctx.setOffline(true);
    const expectedPaths=page.locator('#f-expectedPaths');
    await pick('entries',incomplete);await expectedPaths.fill('documents/Guide.txt\ndocuments/guide.txt');await run.click();
    assert.match(await result.inputValue(),/present exactly once: 1 of 2[^\n]*\nFindings: 1\.\nexpected line 2 vs archive line 2: only a differently spelled/);
    await pick('entries',both);await run.click();
    assert.match(await result.inputValue(),/present exactly once: 2 of 2[^\n]*\nFindings: 1\.\narchive line 3 vs archive line 2: distinct archive filenames/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    await ctx.setOffline(false);
    await expand('zip-collision-delivery-names');
    await entries.fill('private-archive.txt');await expectedPaths.fill('private-checklist.txt');await run.click();
    assert.match(await result.inputValue(),/present exactly once: 0 of 1/);
    const inspector=page.locator('#zip-local-pair');
    assert.doesNotMatch(await inspector.textContent(),/private-/);
    await inspector.locator('summary').click();
    await inspector.locator('bdi').waitFor();
    assert.equal(await inspector.locator('bdi').textContent(),'private-checklist.txt');
    await inspector.locator('summary').click();
    await inspector.locator('bdi').waitFor({state:'detached'});
    assert.doesNotMatch(await inspector.textContent(),/private-/);
    await checklistFrame.waitForFunction(()=>window.dataLayer?.some(x=>x[1]==='kit_tool_run'&&x[2]?.kit_entry==='field_notes_rss'),null,{timeout:5000,polling:50});
    const checklistEvents=await checklistFrame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event'));
    assert.deepEqual(checklistEvents.map(x=>x[1]),['page_view','kit_tool_run']);
    assert.doesNotMatch(JSON.stringify(checklistEvents),/private-checklist|private-archive|Guide\.txt/);
    await ctx.setOffline(true);
    await entries.fill('Folder/');
    await expectedPaths.fill('Folder/\n\n../not-a-file');
    await run.click();
    assert.match(await result.inputValue(),/No supported archive file entries were checked/);
    assert.match(await result.inputValue(),/No supported expected file paths were checked/);
    assert.doesNotMatch(await result.inputValue(),/present exactly once: 0 of 0/);
    const [unread]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
    assert.equal(await fs.readFile(await unread.path(),'utf8'),
      'source,line,other_source,other_line,issue_code\r\nexpected,1,,,expected_unsupported_path\r\nexpected,3,,,expected_unsupported_path\r\n');
    await expectedPaths.fill('');
    await run.click();
    assert.match(await result.inputValue(),/No directory-name findings/);
    assert.doesNotMatch(await result.inputValue(),/Findings: 0/);
    await page.locator('#zip-collision-entries').setInputFiles({name:'empty.zip',mimeType:'application/zip',buffer:zipMembers([])});
    await status.getByText(/ZIP contains no member names/).waitFor();
    await run.click();
    assert.ok(await page.locator('#tool-result').isHidden());
    await pick('entries',{name:'delivery.zip',mimeType:'application/zip',buffer:zipMembers([['Docs/Sub/guide.txt','fictional',0]])});
    await expand('zip-collision-destination-options');
    await target.fill('Docs/Sub/old.txt\ndocs/sub/readme.txt');
    await run.click();
    assert.match(await result.inputValue(),/archive line 1 vs destination line 2: destination has a differently spelled directory/);
    const [folderReport]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
    assert.equal(await fs.readFile(await folderReport.path(),'utf8'),
      'source,line,other_source,other_line,issue_code\r\narchive,1,destination,2,existing_folded_directory_path\r\n');
    await target.fill('Docs/Sub/guide.txt\nDocs/Sub/Guide.txt');
    await run.click();
    assert.match(await result.inputValue(),/Findings: 2\.[\s\S]*destination line 1: destination already has this exact file path[\s\S]*destination line 2: destination has a differently spelled file[\s\S]*part 3 \(ASCII letter case\)/);
    const [dual]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
    assert.equal(await fs.readFile(await dual.path(),'utf8'),
      'source,line,other_source,other_line,issue_code\r\narchive,1,destination,1,existing_same_path\r\narchive,1,destination,2,existing_folded_path\r\n');
  }finally{await browser.close();}
  console.log('ZIP collision: live guide, Gerber and RSS links; 360px offline imports, folded reports, empty-coverage warnings, redacted export and sample analytics exclusion passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
