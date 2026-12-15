'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  await p.goto(host+'/collections/print/map-delivery-coordinate-readback.html#kml-route-positions');
  await p.click('a[href="/tools/kml-linestring-coordinate-tuple-review/"]');
  await p.waitForLoadState('load');
  const network=[];
  p.on('request',r=>network.push(r.url()));
  await p.context().setOffline(true);
  await p.click('[data-kit-demo=kmlExample]');
  const output=()=>p.inputValue('#tool-output');
  assert.match(await output(),/LineString 2: Tuple 2: longitude/);
  const wrap=inside=>'<k:kml xmlns:k="http://www.opengis.net/kml/2.2"><k:Document>'+inside+'</k:Document></k:kml>';
  const line=s=>'<k:LineString><k:coordinates>'+s+'</k:coordinates></k:LineString>';
  const file=async text=>{
   await p.setInputFiles('#kml-file',{name:'private.kml',mimeType:'application/vnd.google-earth.kml+xml',buffer:Buffer.from(text)});
  };
  const xml=wrap('<k:name>PrivateName</k:name><k:NetworkLink><k:Link><k:href>https://example.invalid/private</k:href></k:Link></k:NetworkLink>'+
   '<k:Point><k:coordinates>1,2</k:coordinates></k:Point>'+line('1,2 3,4,5')+line('11.223,4 9,99')+
   '<k:LineString/>'+line('1,2')+line('1,2 3, 4'));
  await file(xml);
  await p.waitForFunction(x=>document.getElementById('f-tuples').value===x,xml);
  await p.click('#tool-run');
  assert.match(await output(),/LineStrings: 5. Findings: 5/);
  assert.doesNotMatch(await output(),/PrivateName|11\.223/);
  const csv=async()=>{
   const [download]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);
   return fs.readFileSync(await download.path(),'utf8').split('\r\n');
  };
  assert.deepEqual(await csv(),['linestring_position,tuple_position,issue','2,2,degree_bounds','3,,coordinates_element','4,,too_few_tuples','5,2,tuple_format','5,3,tuple_format','']);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await file('<!DOCTYPE kml>'+xml);
  await p.waitForFunction(()=>document.getElementById('tool-status').textContent.includes('DTDs'));
  assert.equal(await p.inputValue('#f-tuples'),xml);
  await p.click('#tool-run');assert(await p.isHidden('#tool-result'));assert.match(await p.innerText('#tool-status'),/replace or edit/);
  for(const bad of [wrap('<k:Point/>'),wrap(line('0,0 1,1').repeat(201)),'<kml/>','<broken>']){
   await p.fill('#f-tuples',bad);
   await p.click('#tool-run');assert(await p.isHidden('#tool-result'));
  }
  await p.fill('#f-tuples',wrap(line('9,99 '.repeat(101))));
  await p.click('#tool-run');
  assert.match(await output(),/first 100 findings/);
  assert.equal((await csv()).length,103);
  await p.fill('#f-tuples','0,0 1,1');
  await p.click('#tool-run');assert.match(await output(),/No checked tuple issue/);
  assert.deepEqual(network.filter(url=>url.startsWith('http')),[]);
  console.log('Offline KML, positions CSV, load failure, cap, legacy paste and network checks passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
