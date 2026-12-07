'use strict';
const assert=require('node:assert/strict');
const base='https://kit.chcbz.net',prefix='/collections/print/',guide=prefix+'ifc-revision-id-handoff.html';
async function get(path){
 const r=await fetch(base+path);
 assert.equal(r.status,200,path);
 return r.text();
}
(async()=>{
 const files=['ifc-id-before.csv','ifc-id-after.csv','ifc-id-inventory-template.csv','ifc-id-findings.csv'];
 const [before,after,blank,answer,en,zh,body,feed,sitemap]=await Promise.all([
   ...files.map(x=>get(prefix+x)),get(prefix),get('/zh'+prefix),get(guide),get('/invitations/field-notes.rss'),get('/sitemap.xml')]);
 const header='authoring_key,ifc_entity,global_id,expected_revision_state';
 assert.equal(blank.trimEnd(),header);
 const read=text=>{
  const [h,...lines]=text.trimEnd().split(/\r?\n/);
  assert.equal(h,header);
  const data=lines.map((line,i)=>{
   const [key,type,id,expected]=line.split(',');
   assert.match(id,/^[0-3][0-9A-Za-z_$]{21}$/);
   return {key,type,id,expected,row:i+1};
  });
  const keyed=new Map(data.map(x=>[x.key,x]));
  assert.equal(keyed.size,data.length);
  return keyed;
 };
 const findings=['before_data_row,after_data_row,issue'],a=read(before),b=read(after);
 const ids=new Map();
 for(const {id} of b.values())ids.set(id,(ids.get(id)||0)+1);
 let stable=0;
 for(const key of new Set([...a.keys(),...b.keys()])){
  const from=a.get(key),to=b.get(key);
  let issue;
  if(to&&ids.get(to.id)>1)issue='ambiguous_duplicate_after';
  else if(!from)issue='after_only_unconfirmed';
  else if(!to)issue='before_only_unconfirmed';
  else if(from.expected==='unchanged'&&to.expected==='unchanged'){
   if(from.id!==to.id)issue='changed_id_for_unchanged_key';else stable++;
  }
  if(issue)findings.push([from?.row,to?.row,issue].join(','));
 }
 assert.equal(stable,1);
 assert.deepEqual(answer.trimEnd().split(/\r?\n/),findings);
 for(const f of files)assert.ok(body.includes('href="'+f+'" download'));
 assert.ok(body.includes('id="unchanged-export-control"'));
 assert.ok(body.includes('property="og:url" content="'+base+guide+'"'));
 const tool='/tools/ifc-revision-globalid-inventory-review/';
 assert.ok(body.includes('href="'+tool+'?via=kit-ifc-handoff#ifc-before-file"'));
 assert.ok((await get(tool)).includes('id="ifc-before-file"'));
 const share=await fetch(base+'/portal-assets/share-card.png');
 assert.equal(share.status,200);
 assert.match(share.headers.get('content-type')||'',/^image\/png\b/);
 const img=Buffer.from(await share.arrayBuffer());
 assert.deepEqual([img.readUInt32BE(16),img.readUInt32BE(20)],[1200,630]);
 assert.ok(en.includes('href="'+guide+'"'));
 assert.ok(zh.includes('href="'+guide+'#zh-note"'));
 assert.ok(feed.includes('<link>'+base+guide+'</link>'));
 assert.ok(sitemap.includes('<loc>'+base+guide+'</loc>'));
 console.log('Live fixture counts, literal ID shapes and order, exact position-only findings, template, two directories, RSS and sitemap verified.');
})().catch(e=>{console.error(e);process.exitCode=1});
