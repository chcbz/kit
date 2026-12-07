(() => {
'use strict';
const header='page\trotation\tuser_unit\tmedia_box\ttrim_box';
const rows=[
  '1\t0\t1\t0 0 630 810\t18 18 612 792',
  '2\t0\t1\t100 200 730 1010\t118 218 712 992',
  '3\t0\t1\t100 200 730 1010\t120 218 714 992'
];
const fixture=[header,...rows].join('\n');
const aligned=[header,...rows.slice(0,2),rows[2].replace('120 218 714 992','118 218 712 992')].join('\n');
const trimDeclaration=[header,rows[0],'2\t0\t1\t0 0 630 810\t-'].join('\n');
const normal=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
const decimal=/^(-?)(\d{1,8})(?:\.(\d{1,6}))?$/;
const million=1000000n;
function points(x){
  const m=decimal.exec(x);
  if(!m)return null;
  return (m[1]?-1n:1n)*(BigInt(m[2])*million+BigInt((m[3]||'').padEnd(6,'0')));
}
function rect(raw){
  const a=raw.trim().split(/ +/).map(points);
  return a.length===4&&a.every(x=>x!==null)&&a[2]>a[0]&&a[3]>a[1]?a:null;
}
function fmt(v){
  const n=v<0n?-v:v, tail=(n%million).toString().padStart(6,'0').replace(/0+$/,'');
  return (v<0n?'-':'')+(n/million)+(tail?'.'+tail:'');
}
const labels={
  unknown_rotation:'rotation is unknown or unsupported.',
  unknown_user_unit:'the page does not have a confirmed standard PDF point scale.',
  unavailable_box:'an explicit TrimBox or usable MediaBox is missing.',
  invalid_box:'a box is invalid or outside MediaBox.',
  rotation_differs:'rotation differs from the reference; no shift reported.',
  trim_size_differs:'trim size differs from the reference; no shift reported.'
};
function compare({inventory,baseline}){
  if(typeof inventory!=='string'||inventory.length>160000)throw Error('Use a TSV up to 160,000 characters.');
  const [head,...lines]=normal(inventory).split('\n');
  if(head!==header||lines.length<2||lines.length>500)throw Error('Use the exact five-column header and 2–500 physical page rows.');
  if(!/^[1-9]\d{0,2}$/.test(baseline)||Number(baseline)>lines.length)throw Error('Choose the physical reference page from this inventory.');
  const read=lines.map((line,i)=>{
    const [n,rotation,scale,media,trim,...extra]=line.split('\t');
    if(n!==String(i+1)||trim===undefined||extra.length)throw Error('Row '+(i+2)+' must have five columns and physical page '+(i+1)+'. Keep missing pages as rows.');
    if(!['0','90','180','270'].includes(rotation))return {issue:'unknown_rotation'};
    if(points(scale)!==million)return {issue:'unknown_user_unit'};
    if(!media||!trim||media==='-'||trim==='-')return {issue:'unavailable_box'};
    const m=rect(media),t=rect(trim);
    if(!m||!t||t[0]<m[0]||t[1]<m[1]||t[2]>m[2]||t[3]>m[3])return {issue:'invalid_box'};
    return {rotation,x:t[0]-m[0],y:t[1]-m[1],w:t[2]-t[0],h:t[3]-t[1]};
  });
  const reference=Number(baseline),base=read[reference-1];
  if(base.issue)throw Error('Reference page '+reference+': '+labels[base.issue]);
  const issues=[];
  let matched=0;
  for(const [i,page] of read.entries()){
    if(i===reference-1)continue;
    const n=i+1;
    if(page.issue)issues.push([n,page.issue,'','']);
    else if(page.rotation!==base.rotation)issues.push([n,'rotation_differs','','']);
    else if(page.w!==base.w||page.h!==base.h)issues.push([n,'trim_size_differs','','']);
    else if(page.x!==base.x||page.y!==base.y)issues.push([n,'origin_shift',fmt(base.x-page.x),fmt(base.y-page.y)]);
    else matched++;
  }
  return {count:read.length,reference,matched,issues};
}
globalThis.KitPack=[{
 id:'pdf-page-trim-origin-outliers',title:'PDF page trim origin outlier check',zh:'PDF 多页裁切原点异常核对',
 desc:'Read page boxes from a local PDF or TSV and compare them to one reference page. Find equal-size TrimBoxes with different origins inside their MediaBoxes. No uploads.',
 zhDesc:'在浏览器本地读取 PDF 或 TSV 的页面盒，以一页为参考定位净尺寸相同、相对 MediaBox 原点却偏移的页面，不上传文件。',
 evidence:['https://printplanet.com/threads/when-two-pdfs-share-a-trim-size-but-have-different-page-origins.295961/','https://github.com/pikepdf/pikepdf/discussions/768','https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf'],
 fields:[['inventory','Page-box readings TSV',fixture,'area'],['baseline','Physical reference page','1','text']],
 fixture,repairedFixture:aligned,trimDeclarationExample:trimDeclaration,discardPriorOnFile:true,
 isFictionalRun({inventory}){return [fixture,aligned,trimDeclaration].includes(normal(inventory));},
 run(input){
   const {count,reference,matched,issues}=compare(input);
   return [`Physical pages: ${count}. Reference: ${reference}. Matched other pages: ${matched}. Findings: ${issues.length}.`,
     ...issues.slice(0,60).map(([n,k,x,y])=>`Page ${n}: `+(k==='origin_shift'?`equal trim size; shift this page by ${x}, ${y} pt in raw PDF axes to align its trim origin.`:labels[k])),
     ...(issues.length>60?['Showing 60 findings; download the CSV for all positions.']:[]),
     'Checks only the supplied readings. Not an artwork overlay or an approval for print.'].join('\n');
 },
 reviewCsv(input){return 'physical_page,issue,shift_x_pt,shift_y_pt\r\n'+compare(input).issues.map(x=>x.join(',')+'\r\n').join('');},
 expected:'Physical pages: 3. Reference: 1. Matched other pages: 1. Findings: 1.\nPage 3: equal trim size; shift this page by -2, 0 pt in raw PDF axes to align its trim origin.\nChecks only the supplied readings. Not an artwork overlay or an approval for print.'
}];
})();
