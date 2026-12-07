(() => {
'use strict';
const rfc=(n,s)=>'https://www.rfc-editor.org/rfc/rfc'+n+'.html#section-'+s;
const f=(key,label,value,type='text')=>[key,label,value,type];
function source(raw,cap=50000){const s=String(raw??'');if(s.length>cap)throw Error('Excerpt exceeds '+cap+' characters.');return s;}
function utf8(s){
  let n=0;
  for(const c of s){const cp=c.codePointAt(0);n+=cp<128?1:cp<2048?2:cp<65536?3:4;}
  return n;
}
const lines=s=>s.split(/\r\n|\n/);
globalThis.KitPack=[
  {id:'mail-utf8-header-line-length-review',title:'Email UTF-8 header wire line length review',zh:'邮件 UTF-8 头部线长核对',
   desc:'Check pasted physical Internet message header lines before the header/body separator. Separately reports the RFC 6532 maximum of 998 octets and the 78-character recommendation. Counts continuation indentation, not line endings; no unfolding or delivery test.',
   zhDesc:'检查邮件头部的物理行，遇首个头体分隔空行停止。分别报告 RFC 6532 的 998 字节硬上限和 78 字符建议。计续行缩进、不计换行，不展开或测试投递。',
   evidence:[rfc(6532,'3.4'),rfc(5322,'2.1.1')],
   fields:[f('headers','Wire header excerpt with original folds','Subject: Shipping confirmation for order 2026-12-004, with a printable copy for your records\nX-Note: café','area')],
   run({headers}){
     const s=source(headers);
     if(!s.trim()||/\r(?!\n)|[\x00\uD800-\uDFFF]/u.test(s))throw Error('Paste nonempty, well-formed UTF-8 header text with LF or CRLF endings.');
     const rows=lines(s),out=[];
     let count=0,longest=0;
     for(const row of rows){
       if(!row)break;
       count++;
       const bytes=utf8(row),chars=[...row].length;
       longest=Math.max(longest,bytes);
       if(bytes>998)out.push('Line '+count+': '+bytes+' octets exceeds the 998-octet maximum.');
       if(chars>78)out.push('Line '+count+': '+chars+' characters exceeds the 78-character recommendation.');
     }
     if(!count)throw Error('No physical header lines before the first empty line.');
     return 'Header lines checked: '+count+'. Longest: '+longest+' UTF-8 octets.\n'+
       (out.join('\n')||'No line crossed the checked limits.');
   },expected:'Header lines checked: 2. Longest: 92 UTF-8 octets.\nLine 1: 92 characters exceeds the 78-character recommendation.'},
  {id:'mime-quoted-printable-line-review',title:'MIME quoted-printable wire line review',zh:'MIME Quoted-Printable 编码行核对',
   desc:'Screen a pasted quoted-printable body excerpt for line width, hex escapes, illegal literals and trailing unencoded whitespace. Does not decode MIME, validate boundary context or identify the original charset.',
   zhDesc:'检查 Quoted-Printable 正文节选的行宽、十六进制转义、未编码字节和尾部裸空白。不解码 MIME、不检查边界上下文或原字符集。',
   evidence:[rfc(2045,'6.7')],
   fields:[f('body','Quoted-printable wire excerpt','Address=3A 1 Main Street=\nSuite 4=0a\nEncoded=XX','area')],
   run({body}){
     const s=source(body);
     if(!s||/\r(?!\n)/.test(s))throw Error('Paste quoted-printable lines with LF or CRLF endings.');
     const rows=lines(s);if(rows.at(-1)==='')rows.pop();
     const out=[];
     for(const [i,row] of rows.entries()){
       const issue=new Set(),p='Line '+(i+1)+': ';
       if(utf8(row)>76)issue.add('encoded line exceeds 76 characters for ASCII wire text');
       if(/[ \t]$/.test(row))issue.add('trailing unencoded whitespace');
       for(let j=0;j<row.length;j++){
         const n=row.charCodeAt(j);
         if(n===61){
           if(j===row.length-1){
             if(i===rows.length-1&&!s.endsWith('\n'))issue.add('soft break has no following line ending in this excerpt');
             break;
           }
           const pair=row.slice(j+1,j+3);
           if(/^[0-9A-F]{2}$/.test(pair))j+=2;
           else if(/^[0-9a-f]{2}$/i.test(pair)){issue.add('hex escape contains lowercase letters');j+=2;}
           else issue.add('malformed hex escape');
         }else if(n!==9&&(n<32||n>126))issue.add('literal outside the allowed ASCII range');
       }
       if(issue.size)out.push(p+[...issue].join('; ')+'.');
     }
     return out.join('\n')||'No checked quoted-printable line issue in this excerpt.';
   },expected:'Line 2: hex escape contains lowercase letters.\nLine 3: malformed hex escape.'},
  {id:'dkim-body-canonicalization-preview',title:'DKIM text body canonicalization preview',zh:'DKIM 文本正文规范化预览',
   desc:'Preview simple or relaxed canonicalization of a copied UTF-8 body excerpt. Treats pasted LF as CRLF and displays escaped canonical text and byte count. Does not hash, sign, send, fetch DNS, or claim equivalence to uncopied wire bytes.',
   zhDesc:'预览复制的 UTF-8 正文节选按 simple 或 relaxed 规范化后的样子；将粘贴的 LF 当作 CRLF，输出转义文本及字节数。不哈希、不签名、不发信、不查 DNS，也不保证与未复制的原始邮件字节相同。',
   evidence:[rfc(6376,'3.4.3'),rfc(6376,'3.4.4')],
   fields:[f('mode','Canonicalization (simple or relaxed)','relaxed'),f('body','Pasted body excerpt','Hello \t world \t\nsecond\tline\n\n','area')],
   run({mode,body}){
     if(mode!=='simple'&&mode!=='relaxed')throw Error('Mode must be simple or relaxed.');
     const s=source(body,20000);
     if(/\r(?!\n)|[\x00\uD800-\uDFFF]/u.test(s))throw Error('Provide valid UTF-8 text with LF or CRLF endings.');
     let row=lines(s);
     if(mode==='relaxed')row=row.map(x=>x.replace(/[ \t]+$/g,'').replace(/[ \t]+/g,' '));
     while(row.at(-1)==='')row.pop();
     const out=row.length?row.join('\r\n')+'\r\n':mode==='simple'?'\r\n':'';
     return 'Canonical UTF-8 octets: '+utf8(out)+'.\nEscaped preview: '+JSON.stringify(out);
   },expected:'Canonical UTF-8 octets: 26.\nEscaped preview: "Hello world\\r\\nsecond line\\r\\n"'},
  {id:'spf-evaluated-lookup-term-budget',title:'SPF evaluated DNS lookup-term budget',zh:'SPF 已评估路径的 DNS 查询项预算',
   desc:'Count DNS-causing SPF terms from an already evaluated path, including nested include/redirect branches. Enter only the executed terms, one name per line. Counts the RFC 7208 aggregate term ceiling; no SPF evaluation, DNS traffic or subsidiary MX/PTR/void limit checks.',
   zhDesc:'从已评估的 SPF 路径（含 include/redirect 中实际执行的分支）统计会查 DNS 的机制或修饰符，每行填名称。只核对总查询项上限，不查 DNS，不计算 SPF 或核对 MX/PTR/空查子限制。',
   evidence:[rfc(7208,'4.6.4')],
   fields:[f('trace','Actually evaluated term names, one per line','include\ninclude\na\nmx\nexists\nredirect\ninclude\na\nmx\nexists\na\nip4','area')],
   run({trace}){
     const s=source(trace,16000).trim();
     if(!s)throw Error('Provide an evaluated term trace.');
     const rows=lines(s),counted=['include','a','mx','ptr','exists','redirect'],other=['all','ip4','ip6','exp'];
     let used=0,first=0;
     for(const [i,row] of rows.entries()){
       const term=row.trim().toLowerCase();
       if(counted.includes(term)){used++;if(used===11)first=i+1;}
       else if(!other.includes(term))throw Error('Unsupported term at line '+(i+1)+'. Use term names only, not a DNS record.');
     }
     return 'Counted DNS terms: '+used+' of 10.\n'+(first?'First over-budget term: line '+first+'.':'Remaining under this term ceiling: '+(10-used)+'.');
   },expected:'Counted DNS terms: 11 of 10.\nFirst over-budget term: line 11.'},
  {id:'mail-one-click-unsubscribe-header-review',title:'Email one-click unsubscribe header review',zh:'邮件一键退订头部核对',
   desc:'Screen copied RFC 8058 header values and an h= tag field-name list from one signature. Checks a single HTTPS URI, the POST field and DKIM header coverage. Does not fetch, execute, print the URL or verify a signature, endpoint operation, consent or deliverability.',
   zhDesc:'对复制的 RFC 8058 头部值和单个签名的 h= 字段名清单做初筛：一个 HTTPS URI、POST 字段及 DKIM 覆盖。不访问、执行或输出链接，不验签名、接口功能、授权或投递。',
   evidence:[rfc(8058,'3.1'),rfc(8058,'4')],
   fields:[f('urls','List-Unsubscribe value with angle brackets','<https://example.invalid/preferences/t-demo>, <mailto:preferences@example.invalid>'),
     f('post','List-Unsubscribe-Post value','List-Unsubscribe=One-Click'),f('signed','DKIM h= list, without h= prefix','from:subject:list-unsubscribe')],
   run({urls,post,signed}){
     const s=source(urls,4000).trim(),p=source(post,200).trim(),h=source(signed,3000).trim();
     if(!s||!/^(?:<[^<>\s]+>)(?:\s*,\s*<[^<>\s]+>)*$/.test(s))throw Error('Enter angle-bracketed URI entries, separated by commas.');
     const list=[...s.matchAll(/<([^<>]+)>/g)].map(m=>m[1]),issues=[];
     if(list.some(uri=>!/^[A-Za-z][A-Za-z0-9+.-]*:[^:<>\s]/.test(uri)||/[\\\x00-\x20\x7f-\uffff]/.test(uri)))throw Error('Each entry must use a URI scheme and ASCII URI characters.');
     const https=list.filter(uri=>/^https:\/\//i.test(uri));
     if(https.length!==1||!/^https:\/\/(?:\[[0-9a-f:.]+\]|[a-z0-9][a-z0-9.-]*)(?::[0-9]{1,5})?(?:[/?#]|$)/i.test(https[0]||'')||
       list.some(uri=>/^http:/i.test(uri)||(/^https:/i.test(uri)&&!/^https:\/\//i.test(uri))))
       issues.push('Expected exactly one structurally HTTPS entry and no other HTTP(S) entries.');
     if(p!=='List-Unsubscribe=One-Click')issues.push('POST value is not exactly List-Unsubscribe=One-Click.');
     const names=h?h.split(':').map(x=>x.trim().toLowerCase()):[];
     const missing=['list-unsubscribe','list-unsubscribe-post'].filter(x=>!names.includes(x));
     if(missing.length)issues.push('Copied DKIM h= list does not cover: '+missing.join(', ')+'.');
     return issues.join('\n')||'Supplied fields match the checked shape. Verify the actual DKIM signature and endpoint separately.';
   },expected:'Copied DKIM h= list does not cover: list-unsubscribe-post.'},
  {id:'smtp-enhanced-status-class-review',title:'SMTP enhanced status class review',zh:'SMTP 增强状态码类别核对',
   desc:'Read the SMTP and enhanced status class from one copied final reply line. Flags disagreement and distinguishes success, persistent transient failure, and permanent failure. No retry mechanism, connection or recipient data storage.',
   zhDesc:'从一条最终 SMTP 回执读取普通与增强状态类别，提示类码不一致，区分成功、持续暂时失败和永久失败。不重试、不连接或储存收件人数据。',
   evidence:[rfc(3463,'2'),rfc(5321,'4.2.1')],
   fields:[f('reply','One final SMTP reply including the enhanced code','451 4.4.1 No answer from host')],
   run({reply}){
     const s=source(reply,2000).trim(),m=/^([245]\d{2})[ \t]+([245])\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})(?:[ \t]+[^\r\n]*)?$/.exec(s);
     if(!m)throw Error('Enter one final 2xx, 4xx or 5xx line with an enhanced status such as 451 4.4.1.');
     const [_,smtp,klass,subject,detail]=m,types={'2':'success','4':'persistent transient failure','5':'permanent failure'};
     return 'SMTP code: '+smtp+'. Enhanced status: '+[klass,subject,detail].join('.')+'.\n'+
       (smtp[0]!==klass?'Reply classes disagree; verify the original delivery transcript.':'Reply class: '+types[klass]+'.');
   },expected:'SMTP code: 451. Enhanced status: 4.4.1.\nReply class: persistent transient failure.'}
];
})();
