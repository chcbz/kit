'use strict';
(()=>{
 const fields=[
  ['printed','Printed URL inventory (independent of the receipts)',[
   'printed_url\tapproved_final_url',
   'https://old.invalid/q/welcome\thttps://shop.invalid/pages/welcome',
   'https://old.invalid/q/care?pack=2025\thttps://shop.invalid/pages/care',
   'https://old.invalid/q/care?pack=2026\thttps://shop.invalid/pages/care',
   'https://old.invalid/q/campaign\thttps://shop.invalid/pages/campaign',
   'https://old.invalid/q/returns\thttps://shop.invalid/pages/returns'
  ].join('\n'),'area'],
  ['receipts','Saved observations (same test run)',[
   'tested_url\tobserved_final_url\tfinal_status',
   'https://old.invalid/q/welcome\thttps://shop.invalid/pages/welcome\t200',
   'https://old.invalid/q/care?pack=2026\thttps://shop.invalid/\t200',
   'https://old.invalid/q/campaign\thttps://old.invalid/q/campaign\t404',
   'https://old.invalid/q/returns\thttps://shop.invalid/pages/returns\t200',
   'https://old.invalid/q/returns\thttps://shop.invalid/\t200',
   'https://test.invalid/q/care\thttps://shop.invalid/pages/care\t200'
  ].join('\n'),'area']
 ];
 const norm=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
 function validUrl(raw){
  if(!raw||raw.length>3000||!/^https?:\/\/[^/?#\\]/i.test(raw)||/[\s\x00-\x1f\x7f\\#]/u.test(raw)||/%(?![\da-f]{2})/i.test(raw))return false;
  try{const u=new URL(raw);return Boolean(u.hostname)&&!u.username&&!u.password&&!/^https?:\/\/[^/]*@/i.test(raw.split('?')[0]);}catch{return false;}
 }
 function rows(key,value){
  const input=norm(value),side=key==='printed'?'Printed inventory':'Receipts';
  const example=fields.find(r=>r[0]===key)?.[2];
  if(!example||input.length>160000)throw Error(side+': use a TSV up to 160,000 characters.');
  const lines=input.split('\n');
  if(lines[0]!==example.split('\n',1)[0]||lines.length>1001||key==='printed'&&lines.length===1)
   throw Error(side+': use the template header and no more than 1,000 rows. Inventory must have at least one row.');
  return lines.slice(1).map((text,i)=>{
   const [source,dst,status,...extra]=text.split('\t'),line=i+2;
   if(extra.length||!validUrl(source)||(key==='printed'?(status!==undefined||!validUrl(dst)):
    (!/^[1-5][0-9]{2}$/.test(status??'')||!(validUrl(dst)||dst===''&&status!=='200'))))
    throw Error(side+' line '+line+': use absolute HTTP(S) URLs without credentials or fragments and an HTTP status in the receipts. Only a non-200 receipt may omit its final URL.');
   return {source,dst,status,line};
  });
 }
 const explain={
  NO_RECEIPT:'No saved receipt for this exact printed URL.',
  MULTIPLE_RECEIPTS:'Multiple saved receipts; review them rather than choosing one.',
  NON_200:'The saved receipt does not end in HTTP 200.',
  DIFFERENT_FINAL_URL:'HTTP 200, but the final address differs from the approved address.',
  OUTSIDE_INVENTORY:'Receipt has no exact printed URL in the supplied inventory.'
 };
 function reconcile(input){
  const printed=rows('printed',input.printed),receipts=rows('receipts',input.receipts),groups=new Map();
  const sources=new Set(printed.map(row=>row.source));
  const findings=[];
  let match=0,outside=0;
  for(const receipt of receipts){
   if(!groups.has(receipt.source))groups.set(receipt.source,[]);
   groups.get(receipt.source).push(receipt);
  }
  for(const {source,dst,line} of printed){
   const found=groups.get(source)||[];
   const entry=found[0];
   const code=!entry?'NO_RECEIPT':found.length>1?'MULTIPLE_RECEIPTS':
    entry.status!=='200'?'NON_200':entry.dst!==dst?'DIFFERENT_FINAL_URL':null;
   if(!code){match++;continue;}
   findings.push([line,entry?.line??'',found.length,code]);
  }
  for(const entry of receipts)if(!sources.has(entry.source)){
   findings.push(['',entry.line,1,'OUTSIDE_INVENTORY']);outside++;
  }
  return {count:printed.length,match,outside,findings};
 }
 const scope='Exact source and final URL text only, including host and query. No URLs were opened; a saved match does not prove the printed symbol is readable or still works.';
 function run(input){
  const {count,match,outside,findings}=reconcile(input);
  return ['Printed rows: '+count+'. Matching saved observations: '+match+'. Rows to review: '+(count-match)+'. Receipts outside inventory: '+outside+'.',
   ...findings.slice(0,80).map(([i,j,n,k])=>(i?'Inventory line '+i+(j?' (receipt line '+j+(n>1?', '+n+' total candidates':'')+')':''):'Receipt line '+j)+': '+explain[k]),
   ...(findings.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),scope].join('\n');
 }
 globalThis.KitPack=[{
  id:'printed-qr-url-receipt-coverage-check',title:'Printed QR URL receipt coverage check',zh:'已印二维码网址验收记录覆盖核对',
  desc:'Compare a list of URLs already printed on packages, inserts or flyers with saved post-change observations. Find missing scans, non-200 responses and wrong final pages without opening any links.',
  zhDesc:'把包装、插页或传单上已印二维码的网址与独立保存的验收记录核对，找出漏验、非 200 或落到错误页面的记录。不会访问网址。',
  evidence:['https://community.shopify.com/t/url-redirect-from-a-wordpress-page-to-shopify/372033','https://github.com/JesusFilm/core/issues/10820','https://github.com/dgsc-agency/luppa-form/issues/18'],
  fields,validateTsvFile:rows,discardPriorOnFile:true,
  isFictionalRun:input=>fields.some(([k,,example])=>norm(input[k])===example),
  run,
  reviewCsv(input){
   return ['inventory_line,receipt_line,receipt_count,issue',...reconcile(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';
  },
  expected:'Printed rows: 5. Matching saved observations: 1. Rows to review: 4. Receipts outside inventory: 1.\nInventory line 3: No saved receipt for this exact printed URL.\nInventory line 4 (receipt line 3): HTTP 200, but the final address differs from the approved address.\nInventory line 5 (receipt line 4): The saved receipt does not end in HTTP 200.\nInventory line 6 (receipt line 5, 2 total candidates): Multiple saved receipts; review them rather than choosing one.\nReceipt line 7: Receipt has no exact printed URL in the supplied inventory.\n'+scope
 }];
})();
