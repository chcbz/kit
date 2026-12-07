(() => {
'use strict';
const id='odoo-vendor-price-tier-date-overlap';
const header='rule_key\tvendor_key\tproduct_scope\tcompany_scope\tuom\tmin_qty\tdate_start\tdate_end';
const fixture=[
 ['R1','V1','variant-01','C1','Each','001.00','2026-03-01','2026-03-31'],
 ['R2','V1','variant-01','C1','Each','1','2026-03-31','2026-04-30'],
 ['R3','V1','variant-01','C1','Each','1','2026-05-01',''],
 ['R4','V1','variant-01','C1','Each','10','',''],
 ['R5','V1','variant-01','C2','Each','1','',''],
 ['R6','V2','variant-01','C1','Each','1','','2026-02-28'],
 ['R7','V2','variant-01','C1','Each','1','2026-02-01','2026-02-02'],
];
const sample=header+'\n'+fixture.map(r=>r.join('\t')).join('\n');
const norm=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
function validDate(s){
 if(!s)return true;
 const m=/^([1-9][0-9]{3})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.exec(s);
 if(!m)return false;
 const [,year,month,day]=m.map(Number);
 const leap=year%4===0&&(year%100!==0||year%400===0);
 return day<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
}
function qty(s){
 const m=/^(\d{1,14})(?:\.(\d{1,8}))?$/.exec(s);
 return m?BigInt(m[1])*100000000n+BigInt((m[2]||'').padEnd(8,'0')):null;
}
function parse(raw){
 const text=norm(raw);
 if(text.length>160000)throw Error('Use at most 160,000 characters.');
 const lines=text.split('\n'),groups=new Map(),rules=new Set();
 if(lines[0]!==header||lines.length<2||lines.length>1001)throw Error('Use the exact eight-column TSV header and 1–1,000 data rows.');
 for(let i=1;i<lines.length;i++){
  const cols=lines[i].split('\t'),[rule,vendor,product,company,unit,minimum,start,end]=cols,n=i+1;
  if(cols.length!==8||[rule,vendor,product,company,unit].some(v=>!v||v.trim()!==v||v.length>240||/[\x00-\x1f\x7f]/.test(v)))
   throw Error('Line '+n+': supply explicit rule, vendor, product, company-scope and unit keys.');
  if(rules.has(rule))throw Error('Line '+n+': repeated rule key; resolve duplicated records first.');
  const amount=qty(minimum);
  if(amount===null||!validDate(start)||!validDate(end)||(start&&end&&start>end))
   throw Error('Line '+n+': use a nonnegative decimal quantity and valid ordered YYYY-MM-DD dates or open ends.');
  rules.add(rule);
  const key=JSON.stringify([vendor,product,company,unit,amount.toString()]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({n,start,end:end||'9999-12-31'});
 }
 return {groups,size:rules.size};
}
function overlap(raw){
 const {groups,size}=parse(raw),findings=[];
 let overlapping=0;
 for(const rows of groups.values()){
  rows.sort((a,b)=>(a.start<b.start?-1:a.start>b.start?1:a.n-b.n));
  let longest=null,hasOverlap=false;
  for(const row of rows){
   if(longest&&longest.end>=row.start){hasOverlap=true;findings.push([longest.n,row.n,'SAME_TIER_DATES_OVERLAP']);}
   if(!longest||row.end>longest.end)longest=row;
  }
  if(hasOverlap)overlapping++;
 }
 const text=[`Rules: ${size}; exact vendor/product/company/unit/quantity groups: ${groups.size}; groups with overlaps: ${overlapping}; witness pairs: ${findings.length}.`,
  ...findings.map(([a,b,c])=>'Lines '+a+' and '+b+': '+c+'.'),
  'Dates include both endpoints; blanks are open. Reports one witness per affected later rule, not all pairs. Does not compare across template, variant, company or unit scopes, or choose a purchase price.'].join('\n');
 return {text,findings};
}
globalThis.KitPack=[{
 id,title:'Odoo vendor price tier: overlapping dates',zh:'Odoo 供应商价格档：有效期重叠核对',
 desc:'Find overlapping effective dates for the same vendor, product, company scope, unit and minimum quantity. Reports line positions without showing prices.',
 zhDesc:'对同一供应商、产品、公司范围、单位和起订量的规则核对日期重叠，仅输出源行位置，不判定成交价。',
 evidence:['https://github.com/odoo/documentation/blob/19.0/content/applications/inventory_and_mrp/purchase/products/pricelist.rst','https://github.com/odoo/odoo/blob/19.0/addons/product/models/product_product.py','https://github.com/odoo/odoo/issues/41581'],
 fields:[['source','Normalized vendor-tier TSV',sample,'area']],
 validateTsvFile(_key,text){parse(text);},
 isFictionalRun:({source})=>norm(source)===sample,
 run:({source})=>overlap(source).text,
 reviewCsv:({source})=>['earlier_start_line,later_start_line,issue_code',...overlap(source).findings.map(r=>r.join(','))].join('\r\n')+'\r\n',
 expected:'Rules: 7; exact vendor/product/company/unit/quantity groups: 4; groups with overlaps: 2; witness pairs: 2.\nLines 2 and 3: SAME_TIER_DATES_OVERLAP.\nLines 7 and 8: SAME_TIER_DATES_OVERLAP.\nDates include both endpoints; blanks are open. Reports one witness per affected later rule, not all pairs. Does not compare across template, variant, company or unit scopes, or choose a purchase price.',
}];
})();
