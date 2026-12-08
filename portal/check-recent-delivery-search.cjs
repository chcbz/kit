'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',baseline=process.argv.includes('--baseline');
const cases=[
 ['bank-statement-period-bridge-check','commerce','bank statements overlap one day but balances match','银行对账单余额相同但日期重叠一天'],
 ['bank-statement-period-bridge-check','commerce','bank statement cutover missing one calendar day','迁账时银行对账单少一天'],
 ['bigquery-ndjson-physical-record-review','commerce','OpenChronology chronstream event spans two lines','OpenChronology chronstream 事件跨两行'],
 ['bigquery-ndjson-physical-record-review','commerce','NDJSON second header valid object wrong stream position','NDJSON 第二个头部对象合法但流位置错误'],
 ['podcast-opml-feed-url-preflight','media','FreshRSS OPML subscription address missing after import','FreshRSS 导入 OPML 后订阅地址丢失'],
 ['ofx-fitid-account-scope-check','commerce','OFX same FITID different bank accounts duplicate only within account','OFX 不同银行账户相同 FITID 仅检查账户内重复'],
 ['csv-import-header-collision-review','commerce','compare CSV source with TSV importer header','CSV 源文件和 TSV 回读表头核对'],
 ['csv-import-header-collision-review','commerce','excel unicode text duplicate column headings','Excel UTF-16 制表符导出表头重复'],
 ['png-indexed-background-index-review','print','indexed png background color points outside palette','索引色 PNG 的背景色编号超出调色板'],
 ['tilejson-endpoint-origin-review','print','tilejson advertises the wrong tile host behind proxy','代理返回的 TileJSON 瓦片域名不对'],
 ['docx-adjacent-numbering-instance-review','print','separate word numbered lists merged after html export','Word 转 HTML 把两个编号列表合成了一个'],
 ['receipt-close-export-scope-check','commerce','bank payments receipt index different currencies month end','月结 银行流水和票据索引 不是同币种'],
 ['receipt-pilot-csv-capacity-check','commerce','are both CSV exports under 100 data rows for a receipt review','月结缺单检查 银行和票据两份CSV都不超过100行'],
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const c=await browser.newContext({viewport:{width:360,height:720}});
  const p=await c.newPage();p.setDefaultTimeout(6500);
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  const requests=[];
  await p.route('**/*',r=>{
   const request=r.request(),u=new URL(request.url());requests.push(u.href);
   return request.method()==='GET'&&u.origin===site&&!u.pathname.startsWith('/api/')?r.continue():r.abort();
  });
  const search=p.getByRole('searchbox'),first=p.locator('.grid [data-tool]:visible h3 a').first();
  for(const [i,prefix] of ['', '/zh'].entries()){
   for(const [tool,category,...terms] of cases.filter(([id])=>!process.env.KIT_SEARCH_TOOL||id===process.env.KIT_SEARCH_TOOL)){
    const query=terms[i];
    for(const location of [prefix+'/',prefix+'/collections/'+category+'/']){
     assert.equal((await p.goto(site+location)).status(),200);
     const before=requests.length;
     await c.setOffline(true);
     await search.fill(query);
     const href=await first.count()?await first.getAttribute('href'):null;
     console.log(JSON.stringify({location,query,href}));
     if(!baseline)assert.equal(href,'/tools/'+tool+'/');
     assert.equal(p.url(),site+location);
     assert.ok(requests.slice(before).every(url=>!decodeURIComponent(url.replace(/\+/g,' ')).includes(query)),'no task query is sent in a request');
     await c.setOffline(false);
    }
   }
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
