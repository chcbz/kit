'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const path=require('node:path');
const [library,executablePath]=process.argv.slice(2).filter(arg=>arg!=='--local');
const {chromium}=require(library||'playwright');
const localOnly=process.argv.includes('--local');
const site='https://kit.chcbz.net',relay='https://metrics.chcbz.net';
const slug='xliff20-segment-inline-code-review',base=site+'/tools/'+slug+'/';
const hash='#segment-code-example',schema='urn:oasis:names:tc:xliff:document:2.0';
(async()=>{
 const browser=await chromium.launch({executablePath});
 try{
  const test=await browser.newPage();
  await test.addScriptTag({path:path.join(__dirname,'../tools/bulk/free-xliff-inline-handoff.js')});
  const cases=await test.evaluate(ns=>{
   const [t]=KitPack, header='<xliff version="2.0" xmlns="'+ns+'">';
   const doc=body=>header+'<file><unit><segment>'+body+'</segment></unit></file></xliff>';
   const report=capture=>t.reviewCsv({capture});
   const unit=(data,source,target)=>'<unit><originalData>'+data+'</originalData><segment><source>'+source+'</source><target>'+target+'</target></segment></unit>';
   const file=units=>header+'<file>'+units+'</file></xliff>';
   const ph=(ref,attrs='')=>'<ph id="private-code" '+attrs+(ref===null?'':' dataRef="'+ref+'"')+'/>';
   const pc=(start,end)=>'<pc id="private-pair" dataRefStart="'+start+'" dataRefEnd="'+end+'">text</pc>';
   const data='<data id="a">&lt;private&gt;</data><data id="b"><![CDATA[<private>]]></data><data id="c">private-changed</data>';
   const rejects=x=>{try{t.run({capture:x});return false;}catch{return true;}};
   return {
    same:t.run(t.quickDemos.missing)===t.expected,
    control:report(t.quickDemos.control.capture),
    deletionHints:report(t.quickDemos.deletionHints.capture),
    nativeRefs:report(t.quickDemos.nativeRefs.capture),
    nativeControl:report(t.quickDemos.nativeControl.capture),
    pcEnd:report(file(unit(data,pc('a','a'),pc('b','c')))),
    pcStart:report(file(unit(data,pc('a','a'),pc('c','b')))),
    dangling:report(file(unit(data,ph('a'),ph('absent')))),
    duplicateData:report(file(unit(data+'<data id="a">duplicate</data>',ph('a'),ph('a')))),
    nonTextData:report(file(unit(data+'<data id="complex"><cp hex="40"/></data>',ph('complex'),ph('a')))),
    unitScope:report(file(unit(data,ph('a'),ph('b'))+unit('<data id="a">different unit</data>',ph('a'),ph('b')))),
    foreignRef:report(file(unit(data,ph('a'),ph(null,'xmlns:x="urn:x" x:dataRef="c"')))),
    nativeCopy:report(file(unit(data,ph('a'),ph('c','copyOf="other"')))),
    prefixAndNested:report('<x:xliff xmlns:x="'+ns+'" version="2.0"><x:file><x:group><x:unit><x:segment><x:source><x:pc id="A"><x:ph id="B"/></x:pc></x:source><x:target><x:pc id="A"><x:ph id="B"/></x:pc></x:target></x:segment></x:unit></x:group></x:file></x:xliff>'),
    reordering:report(doc('<source><ph id="01"/><ph id="1"/></source><target><ph id="1"/><ph id="01"/></target>')),
    missing:report(doc('<source><ph id="a"/></source>')),
    extra:report(doc('<source>Original</source><target><ph id="secret-id"/></target>')),
    duplicates:report(doc('<source><ph id="01"/></source><target><ph id="01"/><pc id="01"/></target>')),
    nestedNondeletable:report(doc('<source><pc id="01" canDelete="no"><ph id="02"/></pc></source><target/>')),
    targetAndForeignHints:report(doc('<source xmlns:other="urn:other"><ph id="01" other:canDelete="no"/><ph id="02" canDelete="no"/></source><target><ph id="02" canDelete="yes"/></target>')),
    ambiguousNondeletable:report(doc('<source><ph id="01" canDelete="no"/><ph id="01"/></source><target/>')),
    splitAndCopy:report(doc('<source><sc id="3"/><ph id="a"/></source><target><ph id="a" copyOf="b"/><ec id="4"/></target>')),
    rejects:[rejects('<!DOCTYPE xliff>'+doc('<source/><target/>')),rejects(doc('<source/><target/>').replace('2.0" xmlns','1.2" xmlns')),
      rejects(doc('<source/><source/><target/>')),rejects(doc('<source><ph></source><target/>')),rejects(doc('<source/><target/>').replace(ns,'urn:foreign'))]
   };
  },schema);
  const blank='file_position,unit_position,segment_position,side,issue\r\n';
  assert.equal(cases.same,true);
  for(const key of ['control','prefixAndNested','reordering'])assert.equal(cases[key],blank,key);
  assert.equal(cases.missing,blank+'1,1,1,target,missing_target\r\n');
  assert.equal(cases.extra,blank+'1,1,1,target,extra_target_code\r\n');
  assert.equal(cases.duplicates,blank+'1,1,1,target,duplicate_code_id\r\n');
  const deletionReport=blank+'1,1,1,target,missing_nondeletable_code\r\n1,1,2,target,missing_target_code\r\n1,1,3,target,missing_target_code\r\n';
  const nativeReport=blank+'1,1,1,both,native_data_changed\r\n';
  assert.equal(cases.nativeRefs,nativeReport);
  for(const key of ['nativeControl','foreignRef'])assert.equal(cases[key],blank,key);
  assert.equal(cases.pcEnd,blank+'1,1,1,both,native_end_data_changed\r\n');
  assert.equal(cases.pcStart,blank+'1,1,1,both,native_start_data_changed\r\n');
  for(const key of ['dangling','duplicateData','nonTextData'])assert.equal(cases[key],blank+'1,1,1,both,native_data_not_compared\r\n',key);
  assert.equal(cases.unitScope,blank+'1,2,1,both,native_data_not_compared\r\n');
  assert.equal(cases.nativeCopy,blank+'1,1,1,target,manual_copy_reference\r\n');
  assert.equal(cases.deletionHints,deletionReport);
  assert.equal(cases.nestedNondeletable,blank+'1,1,1,target,missing_nondeletable_code\r\n1,1,1,target,missing_target_code\r\n');
  assert.equal(cases.targetAndForeignHints,blank+'1,1,1,target,missing_target_code\r\n');
  assert.equal(cases.ambiguousNondeletable,blank+'1,1,1,source,duplicate_code_id\r\n');
  assert.equal(cases.splitAndCopy,blank+'1,1,1,source,split_code_not_compared\r\n1,1,1,target,manual_copy_reference\r\n1,1,1,target,split_code_not_compared\r\n');
  assert.deepEqual(cases.rejects,[true,true,true,true,true]);
  const addresses=await test.evaluate(ns=>{
   const [t]=KitPack,run=capture=>t.runWithLocalPositions({capture});
   const first='<x:segment id="private" note=">"><x:source>😀<x:ph id="one"/><x:ph id="two"/></x:source><x:target/></x:segment>';
   const last='<segment><source/></segment>';
   const start='<xliff xmlns="'+ns+'" xmlns:x="'+ns+'" version="2.0"><file><group><unit>';
   const end='</unit></group></file></xliff>';
   const raw='\uFEFF\r\n'+start+'<!-- <segment/> --><?test <segment> ?><segment xmlns="urn:foreign"/>'+
    '<segment><source><![CDATA[</segment>]]></source><target/></segment>\r\n'+first+last+end;
   const result=run(raw);
   const many=run(start+last.repeat(2500)+end);
   return {exact:result.positions.map(p=>raw.slice(p.from,p.to)).join('')===first+last,
    labels:result.positions.map(p=>p.label),summary:result.summary,privateLeak:JSON.stringify(result).includes('private'),
    many:many.positions.length,last:many.positions.at(-1).label,clear:run(t.quickDemos.control.capture).positions.length};
  },schema);
  assert.deepEqual(addresses,{exact:true,labels:['File 1, unit 1, segment 2, line 3','File 1, unit 1, segment 3, line 3'],
   summary:'Flagged segments: 2 of 3. Each is listed once, even with several flags.',privateLeak:false,
   many:2500,last:'File 1, unit 1, segment 2500, line 1',clear:0});
  await test.close();
  console.log('Native XML checks: prior fixture and malformed cases; ph and pc payload changes, equal decoded text, unit scope, ambiguity and CSV redaction.');
  if(localOnly)return;
  const page=await browser.newPage({viewport:{width:360,height:740},serviceWorkers:'block'});
  page.setDefaultTimeout(9000);
  const stage=process.env.KIT_XLIFF_STAGE;
  let offline=false,requests=0;
  await page.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(offline){requests++;return route.abort();}
   if(stage&&u.origin===site&&(u.pathname==='/tools/'+slug+'/'||u.pathname.startsWith('/portal-assets/kit-free-xliff-inline-handoff-')))
    return route.fulfill({path:path.join(stage,u.pathname+(u.pathname.endsWith('/')?'index.html':''))});
   if(req.method()==='GET'&&[site,relay].includes(u.origin)&&!u.pathname.startsWith('/api/'))return route.continue();
   if(u.origin==='https://www.googletagmanager.com'&&u.pathname==='/gtag/js')
    return route.fulfill({contentType:'text/javascript',body:'/* no collection */'});
   return route.abort();
  });
  const waitView=async entry=>{
   const frame=page.frames().find(f=>f.url().startsWith(relay))||
    await page.waitForEvent('framenavigated',{predicate:f=>f.url().startsWith(relay)});
   await frame.waitForFunction(label=>window.dataLayer?.some(x=>x[0]==='event'&&x[1]==='page_view'&&x[2].kit_entry===label),entry,{polling:100});
   return frame;
  };
  await page.goto(site+'/invitations/');
  await page.locator('#xliff-segment-code a').click();
  const editorQa=page.locator('#swordfish-inline-qa');
  assert.equal(await editorQa.locator('a').first().getAttribute('href'),'https://maxprograms.com/manuals/swordfish/en/checkTags.html#checkTags');
  assert.match(await editorQa.textContent(),/read-only report/);
  assert.equal(page.url(),base+'?via=kit-invitations'+hash);
  const frame=await waitView('kit_invitations');
  const events=()=>frame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>[x[1],{...x[2]}]));
  const props={send_to:'G-0WGPEMDPND',page_location:base,page_title:slug,page_referrer:'',kit_entry:'kit_invitations'};
  const file=await page.request.get(base+'fictional-changed-codes.xliff');
  const hintFile=await page.request.get(base+'fictional-deletion-hints.xliff');
  assert.ok(hintFile.ok());
  const hintXml=await hintFile.text();
  assert.ok(file.ok());
  const xml=(await file.text()).replace('Bonjour.','Private text.');
  const output=page.locator('#tool-output'),picker=page.locator('#xliff-code-file');
  offline=true;
  await page.locator('[data-kit-demo=missing]:enabled').click();
  assert.match(await output.inputValue(),/Review flags: 2/);
  await page.locator('[data-kit-demo=control]:enabled').click();
  assert.match(await output.inputValue(),/Review flags: 0/);
  await page.locator('[data-kit-demo=deletionHints]:enabled').click();
  assert.match(await output.inputValue(),/Review flags: 3[\s\S]*source declares canDelete="no"/);
  await picker.setInputFiles({name:'fictional-deletion-hints.xliff',mimeType:'application/xml',buffer:Buffer.from(hintXml)});
  await page.waitForFunction(expected=>document.getElementById('f-capture').value===expected,hintXml);
  await page.locator('#tool-run:enabled').click();
  const [hintDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
  assert.equal((await readFile(await hintDownload.path(),'utf8')).replace(/^\uFEFF/,''),deletionReport);
  assert.deepEqual(await events(),[['page_view',props]]);
  await picker.setInputFiles({name:'client.xliff',mimeType:'application/xml',buffer:Buffer.from(xml)});
  await page.waitForFunction(expected=>document.getElementById('f-capture').value===expected,xml);
  await page.locator('#tool-run:enabled').click();
  await frame.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'&&x[1]==='kit_tool_run'),null,{polling:100});
  assert.deepEqual(await events(),[['page_view',props],['kit_tool_run',props]]);
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
  assert.equal((await readFile(await download.path(),'utf8')).replace(/^\uFEFF/,''),blank+'1,1,1,target,missing_target_code\r\n1,1,2,both,code_kind_changed\r\n');
  const selector=page.locator('#tool-local-position'),jump=page.locator('#tool-select-local-position');
  assert.equal(await selector.locator('option').count(),2);
  await selector.selectOption('1');await jump.click();
  const selection=await page.locator('#f-capture').evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd));
  assert.match(selection,/^<segment id="s2">.*<\/segment>$/);
  assert.equal(await page.locator('#f-capture').inputValue(),xml);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('#f-capture').fill(xml+' ');
  assert.equal(await selector.locator('option').count(),0);
  assert(await jump.isHidden());
  await page.locator('#f-capture').fill(xml);
  await picker.setInputFiles({name:'bad.xml',mimeType:'application/xml',buffer:Buffer.from('<xliff>')});
  await page.waitForFunction(()=>/Expected well-formed/.test(document.getElementById('tool-status').textContent));
  assert.equal(await page.locator('#f-capture').inputValue(),xml);
  assert.equal(requests,0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  offline=false;
  await page.goto(base+'?via=kit-field-notes#deletion-hint-example');
  await waitView('field_notes_rss');
  await page.goto(base+'?via=kit-field-notes#native-data-reference-example');
  const refFrame=await waitView('field_notes_rss');
  const fixture=await page.request.get(base+'fictional-native-reference-change.xliff');
  const unchanged=await page.request.get(base+'fictional-native-reference-control.xliff');
  assert.ok(fixture.ok()&&unchanged.ok());
  const changedXml=await fixture.text(),unchangedXml=await unchanged.text();
  assert.equal(changedXml.replace('id="1" dataRef="b"','id="1" dataRef="a"'),unchangedXml);
  offline=true;
  await page.locator('[data-kit-demo=nativeRefs]:enabled').click();
  assert.match(await output.inputValue(),/Review flags: 1/);
  await page.locator('[data-kit-demo=nativeControl]:enabled').click();
  assert.match(await output.inputValue(),/Review flags: 0/);
  await picker.setInputFiles({name:'fictional-native-reference-change.xliff',mimeType:'application/xml',buffer:Buffer.from(changedXml)});
  await page.waitForFunction(expected=>document.getElementById('f-capture').value===expected,changedXml);
  await page.locator('#tool-run:enabled').click();
  const [nativeDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-review-csv').click()]);
  assert.equal((await readFile(await nativeDownload.path(),'utf8')).replace(/^\uFEFF/,''),nativeReport);
  assert.deepEqual(await refFrame.evaluate(()=>window.dataLayer.filter(x=>x[0]==='event').map(x=>x[1])),['page_view']);
  assert.equal(requests,0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  console.log('Live XLIFF 360px offline: old and new demos, local upload, position-only CSV, draft safety, relayed entry labels and no sample run events.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
