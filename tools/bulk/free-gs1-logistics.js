(() => {
'use strict';
const source='https://github.com/gs1/gs1-syntax-dictionary/blob/main/gs1-syntax-dictionary.txt';
const f=(k,l,v,type='text')=>[k,l,v,type];
function decimal(digits,n){
  const s=String(BigInt(digits)).padStart(n+1,'0');
  return n?s.slice(0,-n)+'.'+s.slice(-n):s;
}
function pricePerKg(digits,places,net){
  const [ai,weightDigits]=label(net,6);
  if(!/^310[0-5]$/.test(ai)||weightDigits.length!==6)
    throw Error('Use one net kilogram field (3100)–(3105) with six digits, not a gross or shipping weight.');
  const raw=BigInt(weightDigits);
  if(raw===0n)throw Error('A price per kg needs a positive net weight.');
  const scale=BigInt(ai[3]);
  // Round the exact ratio only once, to four decimal places for comparison.
  const top=BigInt(digits)*10n**(scale+4n),bottom=raw*10n**BigInt(places);
  const units=(2n*top+bottom)/(2n*bottom);
  const amount=top>0n&&units===0n?'less than 0.0001':decimal(units,4);
  return 'Net weight: '+decimal(weightDigits,Number(scale))+' kg.\nImplied price per kg: '+amount+' (same price units, rounded half up to 4 decimals).';
}
function checksum(s){
  let sum=0,w=3;
  for(let i=s.length-2;i>=0;i--){sum+=w*Number(s[i]);w=4-w;}
  return (10-sum%10)%10===Number(s.at(-1));
}
function label(input,length){
  const s=String(input??'').trim(),m=/^\((\d{2,4})\)[ \t]*(\d+)$/.exec(s);
  if(!m||m[2].length>length)throw Error('Supply one literal parenthesized GS1 identifier followed by digits.');
  return [m[1],m[2]];
}
function dataRows(raw){
  const s=String(raw??'');
  if(s.length>50000)throw Error('Supply no more than 50,000 characters.');
  const a=s.split(/\r\n?|\n/).map((val,i)=>[val.trim(),i+1]).filter(([v])=>v);
  if(!a.length||a.length>1000)throw Error('Supply between 1 and 1,000 label lines.');
  return a;
}
const itipExamples={
 conflict:{pieces:'(8006)000123456789050102\n(8006)000123456789050203'},
 complete:{pieces:'(8006)000123456789050102\n(8006)000123456789050202'},
 repeated:{pieces:'(8006)000123456789050103\n(8006)000123456789050303\n(8006)000123456789050303'}
};
function itipReview({pieces}){
 const rows=dataRows(pieces),seen=new Map(),out=[],csv=['piece,total,issue,line,first_line'];
 const first=rows[0][1];
 let key='',total=0;
 for(const [s,i] of rows){
   const m=/^(?:\(8006\)[ \t]*|8006)(\d{14})(\d{2})(\d{2})$/.exec(s);
   if(!m||!checksum(m[1]))throw Error('Line '+i+' needs one (8006) or 8006 field, a 14-digit GTIN with a matching check digit, then four piece digits.');
   const base=m[1],p=Number(m[2]),t=Number(m[3]);
   if(!p||p>t)throw Error('Line '+i+' has a zero piece/total or a piece above its total.');
   if(!key){key=base;total=t;}
   if(base!==key||total!==t){
     const why=[base!==key?'GTIN differs':'',total!==t?'total '+t+' vs '+total:''].filter(Boolean).join('; ');
     throw Error('Line '+i+' uses a different GTIN or total from line '+first+' ('+why+'). Check the labels before counting coverage.');
   }
   if(seen.has(p)){
     out.push('Line '+i+': repeats piece '+p+' from line '+seen.get(p)+'.');
     csv.push([p,total,'repeated',i,seen.get(p)].join(','));
   }else seen.set(p,i);
 }
 const missing=Array.from({length:total},(_,i)=>i+1).filter(p=>!seen.has(p));
 for(const p of missing)csv.push([p,total,'missing','',''].join(','));
 out.push('Coverage: '+seen.size+' of '+total+' pieces.'+(missing.length?' Missing: '+missing.join(', ')+'.':''));
 return {summary:out.join('\n'),csv:csv.join('\r\n')+'\r\n'};
}
globalThis.KitPack=[
  {id:'gs1-kilogram-ai-readback',title:'GS1 shipment weight field readback',zh:'GS1 公斤重量字段核对',
   desc:'Decode a printed (310n) net or (330n) gross kilogram value. The last identifier digit sets the decimal places; exactly six data digits follow. Check the stated scope before comparing net to gross.',
   zhDesc:'解读物流标签印出的 (310n) 净重或 (330n) 毛重公斤值。标识末位指定小数位，后接六位数据；比较毛重与净重前先确认对象。',
   evidence:[source],
   fields:[f('weight','One weight text such as (3103)000785','(3303)012345')],
   isFictionalRun({weight}){return /^\(310[23]\)\s*000650$/.test(String(weight).trim());},
   run({weight}){
     const [ai,s]=label(weight,6);
     if(!/^(310|330)[0-5]$/.test(ai)||s.length!==6)throw Error('Use AI (3100)–(3105) or (3300)–(3305) and six data digits.');
     return (ai.startsWith('310')?'Net':'Gross')+' weight: '+decimal(s,Number(ai[3]))+' kg.\nDecimal places declared: '+ai[3]+'.';
   },
   expected:'Gross weight: 12.345 kg.\nDecimal places declared: 3.'},
  {id:'gs1-variable-price-ai-readback',title:'GS1 variable-measure price field readback',zh:'GS1 变量度量价格字段核对',
   desc:'Decode printed (392n) or (393n) variable-measure price data. 393n starts with a three-digit currency code; provide a code to compare if desired. Does not verify the ISO list, tax, or the rest of the barcode.',
   zhDesc:'解读 (392n) 或 (393n) 变量度量价格；393n 先带三位数字币种码，可选比较预期码。不检查 ISO 名录、税项或其他条码。',
   evidence:[source],
   fields:[f('price','One printed price field','(3932)978001235'),f('wanted','Expected numeric currency code (optional)','840'),
     f('net','Same item: net kg field (310n), optional','')],
   isFictionalRun({price,wanted,net}){
     return String(price).trim()==='(3932)978001235'&&['840','978',''].includes(String(wanted??'').trim())&&
       ['','(3103)000650'].includes(String(net??'').trim());
   },
   run({price,wanted,net}){
     const [ai,s]=label(price,18),w=String(wanted??'').trim();
     if(!/^39[23]\d$/.test(ai))throw Error('Use AI (3920)–(3929) or (3930)–(3939).');
     if(w&&!/^\d{3}$/.test(w))throw Error('Expected currency must be three digits when provided.');
     const explicit=ai.startsWith('393');
     const currency=explicit?s.slice(0,3):'',digits=explicit?s.slice(3):s;
     if(!digits||digits.length>15)throw Error('A price needs 1–15 digits after any currency code.');
     const result='Declared price: '+decimal(digits,Number(ai[3]))+'.\n'+
       (currency?'Numeric currency code: '+currency+(w?(w===currency?' (matches expected).':' (differs from '+w+').'):'.'):
         'This AI has no explicit currency field; no currency was inferred.');
     if(!String(net??'').trim())return result;
     if(w&&currency!==w)return result+'\nPrice per kg not calculated: expected currency was not confirmed.';
     return result+'\n'+pricePerKg(digits,ai[3],net);
   },
   expected:'Declared price: 12.35.\nNumeric currency code: 978 (differs from 840).'},
  {id:'gs1-logistic-content-count-pair',title:'GS1 homogeneous case contents and count review',zh:'GS1 同品物流箱内件数核对',
   desc:'Read one homogeneous case label from the scanner’s displayed (00) SSCC, (02) contents GTIN, and (37) count fields. Compare declarations with the physically counted units. Not a scan decoder or mixed-pallet inventory audit.',
   zhDesc:'从扫描器显示的 (00) SSCC、(02) 内件 GTIN、(37) 件数复核一箱同品货物。与实点件数比对，不解码扫描或处理混装。',
   evidence:[source],
   fields:[f('fields','Three fields on separate lines, in any order','(00)106141411234567897\n(02)00012345678905\n(37)24','area'),
     f('observed','Units physically counted','23')],
   run({fields,observed}){
     const a=dataRows(fields);
     if(a.length!==3)throw Error('Provide three fields: (00), (02), and (37).');
     const seen=new Map();
     for(const [s,i] of a){
       const [ai,d]=label(s,18);
       if(!['00','02','37'].includes(ai)||seen.has(ai))throw Error('Line '+i+' needs a single unique (00), (02), or (37).');
       if(ai==='00'&&(d.length!==18||!checksum(d)))throw Error('Line '+i+' has an invalid 18-digit SSCC check.');
       if(ai==='02'&&(d.length!==14||!checksum(d)))throw Error('Line '+i+' has an invalid 14-digit contents GTIN check.');
       if(ai==='37'&&d.length>8)throw Error('Line '+i+' has more than eight count digits.');
       seen.set(ai,d);
     }
     const actual=String(observed??'').trim();
     if(!/^\d{1,8}$/.test(actual))throw Error('Provide 1–8 digits for the physical count.');
     const diff=BigInt(actual)-BigInt(seen.get('37'));
     return 'Label count: '+BigInt(seen.get('37'))+'.\nPhysical count minus label: '+(diff>0n?'+':'')+diff+'.\nSSCC and contents GTIN check digits match (assignment not checked).';
   },
   expected:'Label count: 24.\nPhysical count minus label: -1.\nSSCC and contents GTIN check digits match (assignment not checked).'},
  {id:'gs1-itip-piece-coverage-review',title:'GS1 ITIP piece coverage review',zh:'GS1 ITIP 成套件号覆盖核对',
   desc:'Check the label list for one assembled trade item using (8006) ITIP. Reviews one GTIN and total, then identifies missing or repeated piece numbers. Supply one printed value per line; this does not validate allocation, linkage, or shipment labels.',
   zhDesc:'用 (8006) ITIP 清单复核一件由多件组成的贸易品，检查 GTIN 与总件数是否一致，并列出缺失或重复件号。一行一标签，不验证分配或物流关联。',
   evidence:[source,'https://github.com/gs1/gs1-syntax-engine/blob/main/src/c-lib/syntax/lint_pieceoftotal.c'],
   fields:[f('pieces','One ITIP field per line: (8006) or 8006 followed by 18 digits',itipExamples.repeated.pieces,'area')],
   quickDemos:itipExamples,
   isFictionalRun({pieces}){
     const normalize=s=>String(s).replace(/[ \t\r\n()]/g,'');
     return Object.values(itipExamples).some(x=>normalize(x.pieces)===normalize(pieces));
   },
   run(input){return itipReview(input).summary;},
   reviewCsv(input){return itipReview(input).csv;},
   expected:'Line 3: repeats piece 3 from line 2.\nCoverage: 2 of 3 pieces. Missing: 2.'}
];
})();
