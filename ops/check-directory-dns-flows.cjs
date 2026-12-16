'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const site='https://kit.chcbz.net';
const tools=['srv-priority-group-readback','null-mx-rrset-review','soa-negative-cache-ttl-preview','caa-issuer-critical-flag-review','ipv6-ptr-owner-readback','txt-segment-octet-review','name-wire-octet-budget','svcb-mandatory-key-membership'].map(id=>'tools/dns-'+id);
const category=tools.map(()=>'commerce');
const cases=[
 ['SRV dot target mixed with host','SRV 点目标和主机混用',0],
 ['SRV priority vs weight','SRV 优先级与权重',0],
 ['SRV different service names','SRV 服务名不一致',0],
 ['null MX mixed with ordinary records','空 MX 和普通记录混用',1],
 ['MX no mail declaration','MX 不接收邮件声明',1],
 ['NXDOMAIN negative caching TTL','NXDOMAIN 否定缓存时间',2],
 ['SOA minimum vs TTL','SOA 最小值与 TTL',2],
 ['CAA critical flag 128','CAA 关键标志 128',3],
 ['CAA reserved bits','CAA 保留位',3],
 ['IPv6 reverse PTR name','IPv6 反向 PTR 名称',4],
 ['ip6.arpa reversed nibbles','ip6.arpa 反转十六进制',4],
 ['DNS TXT 255 byte limit','DNS TXT 255 字节上限',5],
 ['TXT record UTF-8 segment length','TXT 记录分段长度',5],
 ['DNS label 63 bytes','DNS 标签 63 字节',6],
 ['DNS name wire length','DNS 域名线格式长度',6],
 ['SVCB mandatory key missing','SVCB 缺少必需键',7],
 ['HTTPS record mandatory parameters','HTTPS 记录必需参数',7],
 ['SRV live lookup','在线查询 SRV',-1],
 ['MX lookup online','在线查询 MX',-1],
 ['SOA serial rollover','SOA 序列号回绕',-1],
 ['IPv4 PTR name','IPv4 反向 PTR 名称',-1],
 ['TXT SPF lookup','查询 TXT SPF',-1],
 ['HTTPS certificate expiration','HTTPS 证书到期',-1]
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
