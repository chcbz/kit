'use strict';
// Run after generating both the tool pages and the bilingual directories.
const fs=require('node:fs'), path=require('node:path'),assert=require('node:assert/strict');
const root=process.env.KIT_PORTAL_OUT||path.resolve(__dirname,'../public');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const asset=name=>JSON.parse(read('portal-assets/'+name+'.json'));
const index=name=>new Map(asset(name).map(entry=>[entry.url,entry]));
const full=index('directory-search');
const sections={route:'commerce',caption:'media',print:'print'};
const outside=Object.keys(sections).map(key=>[key,index('directory-outside-'+key)]);
const cards=new Map();
const version=name=>require('node:crypto').createHash('sha256').update(read('portal-assets/'+name)).digest('hex').slice(0,12);
for(const lang of ['','zh/'])for(const dir of ['',...Object.values(sections).map(s=>'collections/'+s+'/')]){
 const html=read(lang+dir+'index.html');
 const origin='https://kit.chcbz.net/',url=origin+lang+dir;
 const scripts=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
 assert.equal(scripts.length,1,url);
 const graph=JSON.parse(scripts[0][1])['@graph'];
 const site=graph.filter(x=>x['@type']==='WebSite');
 assert.equal(site.length,url===origin?1:0);
 if(site.length){
  assert.equal(site[0].url,origin);
  assert.equal(site[0]['@id'],origin+'#website');
  assert.equal(site[0].name,'Kit');
  assert(html.includes('<meta property="og:site_name" content="Kit">'));
 }
 const page=graph.find(x=>x['@type']==='CollectionPage');
 assert.equal(page.url,url);
 assert(html.includes('<link rel="canonical" href="'+url+'">'));
 assert.equal(page.isPartOf['@id'],origin+'#website');
 assert.equal(page.inLanguage,lang?'zh-CN':'en');
 assert.equal(page.name,html.match(/<title>(.*?)<\/title>/)[1]);
 if(dir){
  assert.equal(page.breadcrumb['@type'],'BreadcrumbList');
  assert.deepEqual(page.breadcrumb.itemListElement,[
   {'@type':'ListItem',position:1,name:'Kit',item:origin+lang},
   {'@type':'ListItem',position:2,name:html.match(/<h1>(.*?)<\/h1>/)[1],item:url}]);
  assert(html.includes('class="brand" href="/'+lang+'"'));
 }else assert.equal(page.breadcrumb,undefined);
 const checkVersion=(name,prefix)=>{
  const rootRef=prefix+'="/portal-assets/'+name;
  assert.equal(html.split(rootRef).length,2,lang+dir+' expected one '+name);
  assert.ok(html.includes(rootRef+'?v='+version(name)+'"'),lang+dir+' stale '+name);
 };
 checkVersion('filter.js','src');
 checkVersion('main.css','href');
 if(dir){
  const group=Object.keys(sections).find(key=>dir==='collections/'+sections[key]+'/');
  checkVersion('directory-outside-'+group+'.json','data-directory-index');
 }
 assert.ok(!html.includes('/signoff/../'),lang+dir+' redirect guide should use its canonical path');
 if(dir==='collections/print/')for(const target of ['/print-size-check/','/print-size-check/collection-guide-sample.html#worksheet-brief'])
  assert.ok(html.match(/<p class="lead">([^]*?)<\/p>/)?.[1].includes('href="'+target+'"'),lang+dir+' missing '+target);
 cards.set(lang+dir,new Map([...html.matchAll(/<article class="card" data-tool="([^"]+)"[^>]*>(.*?)<\/article>/gs)].map(m=>[m[1],m[2]])));
}
const manifest=asset('tools-manifest');
assert.ok(manifest.length);
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#x27;');
for(const t of manifest){
 const url='/'+t.slug+'/',ref='https://kit.chcbz.net'+url;
 const data=[...read(t.slug+'/index.html').matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m=>JSON.parse(m[1]));
 const app=data.find(x=>x['@type']==='WebApplication');
 const crumb=data.find(x=>x['@type']==='BreadcrumbList')?.itemListElement.at(-1);
 assert.deepEqual([app?.url,app?.name,app?.description,crumb?.name,crumb?.item],[ref,t.name,t.en[2],t.name,ref],url);
 const entry=full.get(url);
 assert.deepEqual([entry?.en,entry?.zh,entry?.group],[t.name,t.zhName,t.theme],url);
 for(const [theme,other] of outside)assert.deepEqual(other.get(url),theme===t.theme?undefined:entry,url+' outside '+theme);
 for(const lang of ['','zh/'])for(const dir of ['', 'collections/'+sections[t.theme]+'/']){
  const card=cards.get(lang+dir).get(t.slug);
  assert.ok(card?.includes('href="'+url+'">'+escape(lang?t.zhName:t.name)+'</a>'),lang+dir+url+' label');
  assert.ok(card.includes('<p class="desc">'+escape(t[lang?'zh':'en'][2])+'</p>'),lang+dir+url+' summary');
 }
}
console.log(manifest.length+' tool names, descriptions, breadcrumbs, bilingual cards and cross-directory search records agree.');
