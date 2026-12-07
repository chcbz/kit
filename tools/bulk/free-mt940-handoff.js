(() => {
'use strict';
const id='mt940-intermediate-balance-handoff';
const limit=1000;
const example=`:20:FICTIONAL-1
:25:FICTIONAL-ACCOUNT
:28C:00025/00001
:60F:C261130EUR100,00
:61:2611301130D20,00NTRFNONREF
:62M:C261130EUR80,00
-
:20:FICTIONAL-2
:25:FICTIONAL-ACCOUNT
:28C:00025/00002
:60M:C261130EUR81,00
:61:2611301130D6,00NTRFNONREF
:62F:C261130EUR75,00
-`;
const repaired=example.replace('EUR81,00','EUR80,00').replace('D6,00NTRF','D5,00NTRF');
const labels={missing_next_page:'No adjacent continuation after the intermediate close.',missing_previous_page:'No adjacent opening page before the intermediate open.',
  page_sequence_unavailable:'Cannot verify the page order without both sequence numbers.',page_sequence_gap:'Page sequence does not advance by one.',
  balance_currency_differs:'The intermediate balances use different currencies.',balance_amount_differs:'The signed intermediate balances differ.'};
const normalize=s=>s.replace(/^\uFEFF/,'').replace(/\r\n?|\n/g,'\n').trimEnd();
const decimal=(sign,whole,fraction)=>{
  const unsigned=whole.replace(/^0+(?=[0-9])/,'')+'.'+fraction.replace(/0+$/,'');
  return unsigned==='0.'||sign==='C'?unsigned:'-'+unsigned;
};
function parse(text){
  if(!text.startsWith(':20:'))throw Error('Choose a plain MT940 tag export beginning with :20:. SWIFT envelopes and other formats are unsupported.');
  const pages=[];
  let p;
  const done=()=>{
    if(!p)return;
    if(!p.account||p.statement===undefined||!p.open||!p.close)
      throw Error('Page '+(pages.length+1)+' needs one :25:, :28C:, opening balance and closing balance.');
    if(pages.length===limit)throw Error('Use at most 1,000 MT940 pages.');
    pages.push(p);p=null;
  };
  const printed=key=>'Page '+(pages.length+1)+': '+key;
  for(const line of text.split('\n')){
    if(!line.trim())continue;
    if(line==='-'){done();continue;}
    if(/^\{[1-5]:|^-\}/.test(line))throw Error('SWIFT envelopes are unsupported. Use a plain MT940 tag export.');
    const tag=/^:([0-9]{2}[A-Z]?):(.*)$/.exec(line);
    if(tag?.[1]==='20'){done();p={};continue;}
    if(!p)throw Error(printed('expected a :20: page start.'));
    if(!tag)continue; // Other field content, including multi-line bank memos, is not interpreted.
    const [,key,value]=tag;
    if(key==='25'){
      if(p.account||p.open||!value.trim()||value.length>100)throw Error(printed('invalid or repeated :25: account field.'));
      p.account=value.trim();
    }else if(key==='28C'){
      const m=/^(\d{1,5})(?:\/(\d{1,5}))?$/.exec(value);
      if(p.statement!==undefined||p.open||!m)throw Error(printed('invalid or repeated :28C: statement and sequence field.'));
      p.statement=Number(m[1]);p.seq=m[2]===undefined?null:Number(m[2]);
    }else if(/^(60[FM]|62[FM])$/.test(key)){
      const m=/^([CD])(\d{6})([A-Z]{3})(\d{1,14}),(\d{0,14})$/.exec(value);
      const side=key.startsWith('60')?'open':'close';
      if(!m||m[4].length+m[5].length>14||p[side]||(side==='close'&&!p.open))throw Error(printed('invalid, out-of-order or repeated balance field.'));
      p[side]={kind:key.at(-1),currency:m[3],amount:decimal(m[1],m[4],m[5])};
    }
  }
  done();
  if(!pages.length)throw Error('No complete MT940 pages found.');
  return pages;
}
function review(pages){
  const hits=[];
  let checked=0;
  const add=(i,j,key)=>hits.push([i+1,j===null?'':j+1,key]);
  const joined=(a,b)=>a?.close.kind==='M'&&b?.open.kind==='M'&&a.account===b.account&&a.statement===b.statement;
  for(const [i,a] of pages.entries()){
    const b=pages[i+1];
    if(a.open.kind==='M'&&!joined(pages[i-1],a))add(i,null,'missing_previous_page');
    if(a.close.kind!=='M')continue;
    if(!joined(a,b)){add(i,null,'missing_next_page');continue;}
    if(a.seq===null||b.seq===null||a.seq===0||b.seq===0){add(i,i+1,'page_sequence_unavailable');continue;}
    if(b.seq!==a.seq+1){add(i,i+1,'page_sequence_gap');continue;}
    checked++;
    if(a.close.currency!==b.open.currency)add(i,i+1,'balance_currency_differs');
    else if(a.close.amount!==b.open.amount)add(i,i+1,'balance_amount_differs');
  }
  return {pages:pages.length,checked,hits};
}
const captureOf=text=>{const normalized=normalize(text);return JSON.stringify({...review(parse(normalized)),fictional:[example,repaired].includes(normalized)});};
const sample=captureOf(example);
const integer=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
function captured(capture){
  let d;try{d=JSON.parse(capture);}catch{throw Error('Open a local MT940 tag export or use the fictional example.');}
  if(!d||!integer(d.pages,1,limit)||!integer(d.checked,0,d.pages-1)||!Array.isArray(d.hits)||d.hits.length>2*d.pages||
      d.hits.some(x=>!Array.isArray(x)||x.length!==3||!integer(x[0],1,d.pages)||x[1]!==''&&(!integer(x[1],2,d.pages)||x[1]!==x[0]+1)||!Object.hasOwn(labels,x[2])))
    throw Error('The local MT940 summary is invalid. Reopen the export.');
  return d;
}
globalThis.KitPack=[{
 id,title:'MT940 intermediate balance handoff check',zh:'MT940 对账单跨页余额衔接核对',
 desc:'Check a local plain MT940 export for missing intermediate pages, sequence breaks, and mismatches from :62M: to :60M: within the same account and statement.',
 zhDesc:'本地检查 MT940 纯标签导出，核对同账户、同对账单的中间分页是否连续，以及 :62M: 与下一页 :60M: 的签名余额和币种是否一致。',
 evidence:['https://github.com/wolph/mt940/issues/105','https://github.com/AamiriYouness/CedarRecon/issues/17','https://github.com/wolph/mt940/blob/master/mt940/tags.py'],
 fields:[['capture','Local MT940 page handoff summary',sample,'area']],
 fixture:example,repairedFixture:repaired,offlineInvalidFile:'mt940-file',
 async readLocal(file){
   if(!file.size||file.size>2*1024*1024)throw Error('Open one uncompressed MT940 tag export up to 2 MiB.');
   let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw Error('Choose a plain UTF-8 MT940 tag export.');}
   return captureOf(text);
 },
 isFictionalRun({capture}){try{return captured(capture).fictional===true;}catch{return false;}},
 run({capture}){
  const {pages,checked,hits}=captured(capture);
  return ['MT940 pages: '+pages+'. Adjacent balance comparisons: '+checked+'. Findings: '+hits.length+'.',
    ...hits.slice(0,80).map(([i,j,k])=>'Page '+i+(j?' to '+j:'')+': '+labels[k]),
    ...(hits.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
    'Only intermediate page handoffs are checked. No transaction totals, end-of-statement continuity or import results are verified.'].join('\n');
 },
 reviewCsv({capture}){return 'page,next_page,issue\r\n'+captured(capture).hits.map(x=>x.join(',')+'\r\n').join('');},
 expected:'MT940 pages: 2. Adjacent balance comparisons: 1. Findings: 1.\nPage 1 to 2: The signed intermediate balances differ.\nOnly intermediate page handoffs are checked. No transaction totals, end-of-statement continuity or import results are verified.'
}];
})();
