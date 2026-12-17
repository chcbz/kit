'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net';
const cases=[
 ['commerce','xsd-particle-occurrence-count-review','XSD maxOccurs unbounded per parent','XSD 每个父元素最大出现次数'],
 ['commerce','xsd-particle-occurrence-count-review','XML schema minOccurs default value','XML Schema 最小出现次数默认值'],
 ['commerce','xsd-particle-occurrence-count-review','XSD child element repeats too many times','XSD 子元素重复太多次'],
 ['commerce','vcard-kind-member-rule-review','vCard MEMBER without KIND group','vCard 成员缺少群组类型'],
 ['commerce','vcard-kind-member-rule-review','VCF X-ADDRESSBOOKSERVER-MEMBER','VCF 通讯录群组成员'],
 ['commerce','vcard-kind-member-rule-review','vCard group mailto members','vCard 群组成员引用'],
 ['commerce','web-manifest-effective-scope-preview','PWA start_url outside scope','PWA 启动地址超出作用域'],
 ['commerce','web-manifest-effective-scope-preview','manifest scope fallback directory','manifest 作用域回退目录'],
 ['commerce','web-manifest-effective-scope-preview','webmanifest relative scope URL','webmanifest 相对作用域地址']
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:720},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({body:fs.readFileSync(process.argv[4]),contentType:'application/javascript'});
   return r.continue();
  });
  const misses=[];
  let checked=0;
  for(const lang of ['','zh/'])for(const section of ['','commerce','print','media']){
   await p.goto(site+'/'+lang+(section?'collections/'+section+'/':''));
   const input=p.getByRole('searchbox');
   const hits=p.locator('.grid [data-tool]:visible h3 a');
   for(const [group,id,en,zh] of cases){
    if(section&&group!==section)continue;
    const q=lang?zh:en;
    await input.fill(q);
    const best=await hits.evaluateAll(a=>a[0]?.pathname||'-');
    checked++;
    if(best!=='/tools/'+id+'/')misses.push([q,best]);
   }
   if(!section)for(const [q,id] of [
    ['XSD totalDigits error',cases[0][1]],['XSD nillable element minOccurs',cases[0][1]],
    ['vCard sort by PREF',cases[3][1]],['VCF merge group members',cases[3][1]],
    ['PWA start_url outside service worker scope',cases[6][1]],['manifest icon sizes',cases[6][1]]
   ]){
    await input.fill(q);assert(!(await hits.evaluateAll(a=>a.map(x=>x.pathname))).includes('/tools/'+id+'/'),q);
   }
  }
  console.log({checked,misses});assert.equal(misses.length,0);
 }finally{await browser.close()}
})();
