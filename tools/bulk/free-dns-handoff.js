(() => {
'use strict';
const rfc=n=>'https://www.rfc-editor.org/rfc/rfc'+n+'.html';
const f=(key,label,value,type='text')=>[key,label,value,type];
const U32=4294967295;
function uint(raw,label,max){
  const s=String(raw??'').trim();
  if(!/^\d{1,10}$/.test(s)||Number(s)>max)throw Error(label+' requires a decimal integer from 0 to '+max+'.');
  return Number(s);
}
function domain(raw,label,check=true){
  const s=String(raw??'').trim();
  if(s==='.')return {name:'.',parts:[]};
  const parts=s.replace(/\.$/,'').toLowerCase().split('.');
  if(parts.some(x=>!/^[a-z0-9_-]+$/.test(x)))throw Error(label+' requires a complete ASCII DNS name without escapes; use A-labels for IDNs.');
  if(check&&(parts.some(x=>x.length>63)||1+parts.reduce((a,x)=>a+x.length+1,0)>255))
    throw Error(label+' exceeds a DNS wire length limit.');
  return {name:parts.join('.')+'.',parts};
}
function records(raw,width,label,parse){
  const rows=[];
  let line=0;
  for(const text of String(raw??'').split(/\r\n?|\n/)){
    line++;
    if(text.trim())rows.push({text,line});
  }
  if(!rows.length||rows.length>500)throw Error('Supply 1 to 500 '+label+' records.');
  const found=new Map();
  for(const [i,row] of rows.entries()){
    const cols=row.text.trim().split(/\s+/);
    const prefix=label+' line '+row.line+': ';
    if(cols.length!==width)throw Error(label==='SRV'?prefix+'expected '+width+' fields. Use one layout throughout.':label+' row '+(i+1)+' has the wrong number of fields.');
    let val;
    try{val=parse(cols);}
    catch(error){
      if(label!=='SRV')throw error;
      throw Error(prefix+error.message);
    }
    found.set(val.join(' '),val);
  }
  return [...found.values()];
}
const mixedSrv='_sip._tcp.example. 300 IN SRV 0 0 0 .\n_sip._tcp.example. 300 IN SRV 10 50 5060 sip.example.';
function srvRecords(raw){
  const text=String(raw??'');
  if(text.length>160000)throw Error('Use at most 160,000 characters.');
  const width=text.trim().split(/\r\n?|\n/,1)[0].split(/\s+/).length===8?8:4;
  let owner;
  return records(text,width,'SRV',cols=>{
    if(width===8){
      const [name,ttl,cls,type]=cols;
      if(!/^in$/i.test(cls)||!/^srv$/i.test(type))throw Error('Use only IN SRV answer rows, without comments or headings.');
      if(name==='.'||!name.endsWith('.')||!cols[7].endsWith('.'))throw Error('Full rows require absolute owner and target names ending in a dot.');
      uint(ttl,'TTL in seconds',2147483647);
      const current=domain(name,'Owner').name;
      if(owner&&owner!==current)throw Error('Different SRV owners found. Review one service owner per check.');
      owner=current;
    }
    const [p,w,port,t]=cols.slice(-4);
    return [uint(p,'Priority',65535),uint(w,'Weight',65535),uint(port,'Port',65535),domain(t,'Target').name];
  });
}
const svcNames=['mandatory','alpn','no-default-alpn','port','ipv4hint','ech','ipv6hint'];
function keys(raw,label){
  const s=String(raw??'').trim();
  if(s==='')return [];
  return s.split(',').map(piece=>{
    const key=piece.trim();
    const id=svcNames.indexOf(key);
    if(id>=0)return id;
    if(/^key(?:0|[1-9][0-9]{0,4})$/.test(key)&&Number(key.slice(3))<=65534)return Number(key.slice(3));
    throw Error(label+' has an unsupported spelling: '+key+'. Use a registered numeric key form if needed (e.g. key7).');
  });
}
globalThis.KitPack=[
  {id:'dns-name-wire-octet-budget',title:'DNS uncompressed name wire octet budget',zh:'DNS 未压缩名称字节预算',
   desc:'Count the length octets, ASCII label bytes and final root byte of one complete unescaped DNS name. Accepts already encoded IDN A-labels; does not perform IDNA mapping or compression.',
   zhDesc:'核对完整 ASCII DNS 名称在线路格式中的标签字节、各标签长度字节及根标签字节。IDN 请先转为 A-label，不执行名称压缩。',
   evidence:[rfc(1035)+'#section-2.3.4'],fields:[f('name','Complete ASCII name; trailing dot optional','_sip._tcp.xn--bcher-kva.example.')],
   run({name}){
     const {parts}=domain(name,'DNS name',false),longest=parts.reduce((a,x)=>Math.max(a,x.length),0),n=1+parts.reduce((a,x)=>a+x.length+1,0);
     return 'Non-root labels: '+parts.length+'. Longest label: '+longest+' bytes (limit 63).\nUncompressed wire length: '+n+' bytes including the root (limit 255).\n'+
       (longest>63||n>255?'Exceeds: '+[...(longest>63?['label limit']:[]),...(n>255?['name limit']:[])].join(' and ')+'.':'Fits both DNS wire length limits.');
   },expected:'Non-root labels: 4. Longest label: 13 bytes (limit 63).\nUncompressed wire length: 33 bytes including the root (limit 255).\nFits both DNS wire length limits.'},
  {id:'dns-txt-segment-octet-review',title:'DNS TXT segment octet review',zh:'DNS TXT 分段字节核对',
   desc:'Check one intended TXT record expressed as a JSON array of decoded strings. Counts UTF-8 bytes for each DNS character-string and its length prefix. Does not parse zone-file escapes or merge multiple records.',
   zhDesc:'把一个 TXT 记录的分段表示为 JSON 字符串数组，按 UTF-8 计各段与长度前缀。不解析区文件转义、不合并多条记录。',
   evidence:[rfc(1035)+'#section-3.3.14',rfc(1035)+'#section-3.3'],fields:[f('segments','JSON array of TXT segments (one record)','["site-verification=example","账单",""]','area')],
   run({segments}){
     let data;try{data=JSON.parse(String(segments??''));}catch(_){throw Error('Enter a JSON array of decoded strings.');}
     if(!Array.isArray(data)||!data.length||data.length>4000||data.some(x=>typeof x!=='string'||/[\uD800-\uDFFF]/u.test(x)))
       throw Error('Use 1 to 4,000 strings with no unpaired UTF-16 surrogate.');
     const sizes=data.map(x=>new TextEncoder().encode(x).length),total=sizes.reduce((a,x)=>a+x+1,0),bad=sizes.flatMap((x,i)=>x>255?[i+1]:[]);
     return 'UTF-8 segment sizes: '+sizes.join(', ')+' bytes.\nWire RDATA including length bytes: '+total+' bytes.\n'+
       (bad.length?'Over 255 bytes at segments: '+bad.join(', ')+'.':'All segments fit the 255-byte limit.')+
       '\n'+(total>65535?'Exceeds the 65,535-byte RDLENGTH field.':'Fits the RDLENGTH field; this does not guarantee whole-message fit.');
   },expected:'UTF-8 segment sizes: 25, 6, 0 bytes.\nWire RDATA including length bytes: 34 bytes.\nAll segments fit the 255-byte limit.\nFits the RDLENGTH field; this does not guarantee whole-message fit.'},
  {id:'dns-soa-negative-cache-ttl-preview',title:'DNS SOA negative-cache TTL preview',zh:'DNS SOA 否定缓存 TTL 核对',
   desc:'Calculate the negative-answer TTL ceiling at the authority from its SOA RR TTL and SOA MINIMUM. Optionally compare a captured remaining TTL; does not predict resolver or provider caps.',
   zhDesc:'用 SOA 记录 TTL 和 SOA MINIMUM 计算权威否定响应的 TTL 上界。可对照捕获值，不推测递归解析器或供应商策略。',
   evidence:[rfc(2308)+'#section-5'],fields:[f('ttl','Authoritative SOA RR TTL in seconds','3600'),f('minimum','SOA MINIMUM in seconds','900'),f('remaining','Observed remaining TTL in seconds (optional)','740')],
   run({ttl,minimum,remaining}){
     const a=uint(ttl,'SOA TTL',2147483647),b=uint(minimum,'SOA MINIMUM',U32),base=Math.min(a,b);
     const got=String(remaining??'').trim()===''?null:uint(remaining,'Observed TTL',2147483647);
     return 'Authority negative TTL ceiling: '+base+' seconds (min of '+a+' and '+b+').'+
       (got===null?'':'\nObserved '+got+' s is '+(got>base?(got-base)+' s above':'at or below')+' that ceiling.');
   },expected:'Authority negative TTL ceiling: 900 seconds (min of 3600 and 900).\nObserved 740 s is at or below that ceiling.'},
  {id:'dns-null-mx-rrset-review',title:'DNS null MX RRset review',zh:'DNS Null MX 邮件停收声明核对',
   desc:'Check a single owner’s pasted MX rows for the exact no-mail declaration (0 .) and conflicts with other MX records. Missing MX is not proof of no service. Does not resolve addresses or assess deliverability.',
   zhDesc:'检查同一所有者的 MX 数据是否正确用 0 . 声明不收信，或与其它 MX 冲突。无 MX 不等于不提供邮件服务；不解析主机。',
   evidence:[rfc(7505)+'#section-3'],fields:[f('rows','MX preference and absolute exchange, one pair per line; use none if no MX','0 .\n10 mx.example.','area')],
   run({rows}){
     if(String(rows??'').trim().toLowerCase()==='none')return 'No MX rows supplied. No explicit Null MX declaration; implicit MX may apply.';
     const set=records(rows,2,'MX',([p,t])=>[uint(p,'Preference',65535),domain(t,'Exchange').name]);
     if(set.some(([p,t])=>t==='.'&&p!==0))return 'A root exchange at nonzero preference is not a valid Null MX row.';
     if(!set.some(([,t])=>t==='.'))return 'Ordinary MX records supplied: '+set.length+'. No explicit Null MX declaration.';
     return set.length===1?'One distinct MX record: 0 . — explicit no-mail service.':'Conflict: 0 . appears alongside '+(set.length-1)+' ordinary MX record(s).';
   },expected:'Conflict: 0 . appears alongside 1 ordinary MX record(s).'},
  {id:'dns-srv-priority-group-readback',title:'DNS SRV priority group readback',zh:'DNS SRV 优先级与可用组核对',
   desc:'Group copied SRV rows for one service owner by numeric priority and show the first group to consider. Weight applies only within a group; no random selection, DNS query or reachability test.',
   zhDesc:'把同一服务所有者的 SRV 记录按优先级分组并列出优先考虑的一组。权重只在组内起作用；不随机选取、不解析或探测主机。',
   evidence:[rfc(2782)],fields:[f('rows','Priority weight port absolute-target, one row per line','20 0 443 backup.example.\n10 30 443 east.example.\n10 10 443 west.example.','area')],
   isFictionalRun({rows}){
     const clean=s=>String(s).trim().replace(/\s+/g,' ').toLowerCase();
     return ['0 0 49152 edge.example.',mixedSrv,...mixedSrv.split('\n'),'0 0 0 .','0 0 0 . 10 50 5060 sip.example.',this.fields[0][2]].some(s=>clean(s)===clean(rows));
   },
   run({rows}){
     const set=srvRecords(rows);
     if(set.some(([, , ,t])=>t==='.'))return set.length===1?'One distinct SRV record with root target: service explicitly unavailable.':'Root target is mixed with other SRV records. Check the published RRset before selecting a target.';
     const lines=[];
     let priority;
     for(const [p,w,port,target] of set.sort((a,b)=>a[0]-b[0])){
       if(priority!==p){
         lines.push((priority===undefined?'First':'Fallback')+' priority group: '+p+'.');
         priority=p;
       }
       lines.push(target+' port '+port+', weight '+w);
     }
     lines.push('Use the lowest reachable priority. Compare weights only within that group. Reachability was not tested.');
     return lines.join('\n');
   },expected:'First priority group: 10.\neast.example. port 443, weight 30\nwest.example. port 443, weight 10\nFallback priority group: 20.\nbackup.example. port 443, weight 0\nUse the lowest reachable priority. Compare weights only within that group. Reachability was not tested.'},
  {id:'dns-ipv6-ptr-owner-readback',title:'IPv6 PTR owner name readback',zh:'IPv6 PTR 反向记录名称核对',
   desc:'Expand a plain IPv6 address to 32 hex digits and produce its reversed-nibble IP6.ARPA owner. Compare an optional provided owner; does not query DNS or derive a delegation for a prefix.',
   zhDesc:'将普通 IPv6 地址展开为 32 个十六进制位，反序生成 IP6.ARPA 所有者名称。可对照给定名称，不查询 DNS 或计算前缀委托。',
   evidence:[rfc(3596)+'#section-2.5'],fields:[f('addr','IPv6 address without brackets, zone ID or prefix','2001:db8::1'),f('owner','Expected PTR owner (optional)','')],
   run({addr,owner}){
     const raw=String(addr??'').trim();
     if(!/^[0-9a-f:.]{2,45}$/i.test(raw)||!raw.includes(':'))throw Error('Enter one plain IPv6 address.');
     let host;try{host=new URL('http://['+raw+']/').hostname.slice(1,-1);}catch(_){throw Error('Enter one valid IPv6 address.');}
     const [left,right]=host.split('::'),a=left?left.split(':'):[],b=right?right.split(':'):[];
     const hextets=right===undefined?a:[...a,...Array(8-a.length-b.length).fill('0'),...b];
     const expanded=hextets.map(h=>h.padStart(4,'0')),ptr=expanded.join('').split('').reverse().join('.')+'.ip6.arpa.';
     const manual=String(owner??'').trim();
     return 'Expanded IPv6: '+expanded.join(':')+'.\nPTR owner: '+ptr+
       (manual?'\nProvided owner '+(domain(manual,'Expected owner').name===ptr?'matches.':'does not match.'):'');
   },expected:'Expanded IPv6: 2001:0db8:0000:0000:0000:0000:0000:0001.\nPTR owner: 1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa.'},
  {id:'dns-caa-issuer-critical-flag-review',title:'DNS CAA issuer-critical flag review',zh:'DNS CAA 签发者关键标志核对',
   desc:'Decode the decimal CAA flags octet and distinguish issuer-critical 128 from reserved-bit 1. Checks only the copied flags, not property authorization or the relevant RRset.',
   zhDesc:'读取 CAA 标志字节，区分签发者关键标志 128 和保留位 1。不判断 CA 是否被授权，也不寻找适用记录集合。',
   evidence:[rfc(8659)+'#section-4.1'],fields:[f('flags','CAA decimal flags octet','129')],
   run({flags}){
     const n=uint(flags,'CAA flags',255);
     return 'Flags: '+n+' (binary '+n.toString(2).padStart(8,'0')+').\nIssuer-critical (128): '+(n&128?'set.':'clear.')+
       '\nReserved mask: '+(n&127)+'. '+(n&127?'Reserved bits should be clear when publishing.':'All reserved bits are clear.');
   },expected:'Flags: 129 (binary 10000001).\nIssuer-critical (128): set.\nReserved mask: 1. Reserved bits should be clear when publishing.'},
  {id:'dns-svcb-mandatory-key-membership',title:'DNS HTTPS/SVCB mandatory key membership',zh:'DNS HTTPS/SVCB 必填键成员核对',
   desc:'Check that a ServiceMode mandatory list refers only to present parameter keys and excludes itself. Input is names only, including mandatory itself in the present list. Does not validate values or client support.',
   zhDesc:'检查 ServiceMode 的 mandatory 列表是否只引用已出现的非自身参数键。已出现列表应包含 mandatory 本身。不校验参数值或客户端支持。',
   evidence:[rfc(9460)+'#section-8'],fields:[f('present','Present parameter keys (comma-separated)','mandatory,alpn,port,ipv4hint'),f('required','Value of mandatory: required keys (comma-separated)','alpn,ipv6hint')],
   run({present,required}){
     const a=keys(present,'Present list'),b=keys(required,'Mandatory value'),set=new Set(a),req=new Set(b);
     if(!set.has(0)||!req.size)throw Error('Supply the mandatory key in the present list and at least one required key.');
     const label=n=>svcNames[n]||'key'+n;
     const missing=[...req].filter(n=>!set.has(n)).sort((x,y)=>x-y),out=[];
     if(set.size!==a.length)out.push('Present list repeats a key.');
     if(req.size!==b.length)out.push('Mandatory value repeats a key.');
     if(req.has(0))out.push('Mandatory must not list itself.');
     if(missing.length)out.push('Missing present keys: '+missing.map(label).join(', ')+'.');
     return out.length?out.join('\n'):'All '+req.size+' listed required keys are present. Client support and values were not checked.';
   },expected:'Missing present keys: ipv6hint.'},
  {id:'dns-soa-serial-rollover-order',title:'DNS SOA serial rollover order',zh:'DNS SOA 序列号回绕先后核对',
   desc:'Compare old and proposed 32-bit SOA serials under RFC 1982, including rollover and the ambiguous half-space. Does not assume date-based formatting or query authoritative servers.',
   zhDesc:'按 RFC 1982 比较两个 32 位 SOA 序列号，处理回绕与差值恰为半空间的未定义情形。不假定日期命名，也不查服务器。',
   evidence:[rfc(1982)+'#section-3.2'],fields:[f('prior','Previous SOA serial','4294967294'),f('next','Proposed SOA serial','3')],
   quickDemos:{
     wrapFive:{prior:'4294967294',next:'3'},
     wrapHalf:{prior:'4294967294',next:'2147483646'},
     wrapTie:{prior:'4294967294',next:'4294967294'},
     soaBefore:{prior:'100',next:'2147483747'},soaHalf:{prior:'100',next:'2147483748'},soaAfter:{prior:'100',next:'2147483749'}},
   isFictionalRun:({prior,next})=>
     Number(prior)===4294967294&&[3,2147483646,4294967294].includes(Number(next))||
     Number(prior)===100&&[2147483747,2147483748,2147483749].includes(Number(next)),
   run({prior,next}){
     const a=uint(prior,'Previous serial',U32),b=uint(next,'Proposed serial',U32),space=4294967296,d=(b-a+space)%space;
     return 'Forward distance modulo 2^32: '+d+'.\n'+(d===0?'The serials are equal.':d===space/2?'Serial order is undefined at exactly half the space.':d<space/2?'The proposed serial is newer.':'The proposed serial is older.')+
       '\nFrom '+a+': last newer before half-space = '+((a+space/2-1)%space)+
       '; undefined = '+((a+space/2)%space)+'; first older beyond it = '+((a+space/2+1)%space)+'.';
   },expected:'Forward distance modulo 2^32: 5.\nThe proposed serial is newer.\nFrom 4294967294: last newer before half-space = 2147483645; undefined = 2147483646; first older beyond it = 2147483647.'},
];
})();
