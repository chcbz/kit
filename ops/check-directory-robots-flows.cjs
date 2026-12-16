'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
const tools=['google-robots-txt-fetch-status-check','robots-txt-user-agent-group-check','googlebot-robots-path-match','wcag-text-contrast-size-threshold'].map(id=>'tools/'+id);
const category=tools.map(()=>'commerce');
const cases=[
 ['GPTBot appears twice in robots.txt','GPTBot 在 robots.txt 出现两次',1],
 ['robots.txt repeated user agents','robots.txt 重复爬虫',1],
 ['robots.txt conflicting Allow Disallow','robots.txt 规则冲突',1],
 ['robots.txt same pattern different groups','robots.txt 同一规则不同分组',1],
 ['Bingbot multiple groups','Bingbot 重复分组',1],
 ['OKLCH contrast checker','OKLCH 对比度检查',3],
 ['WCAG AA oklch font size','OKLCH 字号 WCAG AA',3],
 ['OKLCH text contrast dark theme','暗色主题 OKLCH 文字对比度',3],
 ['GPTBot IP verification','GPTBot IP 验证',-1],
 ['OKLCH palette generator','OKLCH 调色板生成器',-1],
 ['OKLCH to hex converter','OKLCH 转换 HEX',-1],
 ['robots.txt returning HTML','robots.txt 返回 HTML',0],
 ['robots.txt text/html','robots.txt 变成 HTML',0],
 ['robots.txt content type','robots.txt 的 Content-Type',0],
 ['robots.txt returns 403','robots.txt 返回 403',0],
 ['Googlebot robots.txt 429 vs 404','Googlebot robots.txt 429 和 404',0],
 ['robots.txt fetch failed','robots.txt 抓取失败',0],
 ['robots.txt network error','robots.txt 网络错误',0],
 ['robots.txt HTTP 503','robots.txt 状态码 503',0],
 ['robots.txt wildcard group','robots.txt 通配符分组',1],
 ['Googlebot inherits wildcard rules','Googlebot 继承通配符规则',1],
 ['robots.txt multiple user agents','robots.txt 多个爬虫共用',1],
 ['robots.txt combine groups','robots.txt 合并分组',1],
 ['pages blocked by robots.txt','网页被 robots.txt 屏蔽',2],
 ['which robots.txt rule wins','robots.txt 哪条规则生效',2],
 ['robots.txt query string match','robots.txt 查询参数匹配',2],
 ['Googlebot URL blocked','Googlebot 路径被拦截',2],
 ['robots.txt allow vs disallow','robots.txt 允许与禁止优先级',2],
 ['robots.txt generator','robots.txt 生成器',-1],
 ['Googlebot IP verification','Googlebot IP 验证',-1],
 ['robots.txt live fetch online','robots.txt 在线抓取',-1],
 ['robots.txt crawl delay settings','robots.txt 抓取延迟设置',-1]
];
(async()=>{
 const b=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3],args:['--single-process','--no-zygote','--disable-gpu','--js-flags=--jitless']});
 try{
 const mode=process.argv[4]||'live',p=await b.newPage({viewport:{width:360,height:740},serviceWorkers:'block'});p.setDefaultTimeout(12000);
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==site||r.request().method()!=='GET'||/analytics|\/api\//.test(u.pathname))return r.abort();
  if(mode==='live')return r.continue();
  const file='public'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
  const alt=path.resolve(__dirname,mode,file);
  return r.fulfill({path:fs.existsSync(alt)?alt:file});
 });
 const result={mode,home:0,category:0,negative:0,misses:[]};
 for(const lang of ['','zh/'])for(const section of mode==='before'?['']:['','commerce']){
  await p.goto(site+'/'+lang+(section?'collections/'+section+'/':''));
  const input=p.getByRole('searchbox');await input.waitFor();
  for(const [en,zh,id] of cases){
   if(section&&category[id]!==section)continue;
   const query=lang?zh:en;
   await input.fill(query);
   const top=await p.evaluate(()=>document.querySelector('#directory-grid [data-tool]:not([hidden])')?.dataset.tool||null);
   if(id<0?!tools.includes(top):tools[id]===top)result[id<0?'negative':section?'category':'home']++;
   else result.misses.push([section,query,top]);
  }
 }
 console.log(JSON.stringify(result));
 if(mode!=='before')assert.equal(result.misses.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
