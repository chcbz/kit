(() => {
'use strict';
const id='idml-document-page-size-review',ns='http://ns.adobe.com/AdobeInDesign/idml/1.0/packaging';
const fixture=sizes=>`<idPkg:Spread xmlns:idPkg="${ns}" DOMVersion="18.0"><Spread Self="demo"><Page Self="demo1" Name="cover" GeometricBounds="0 0 ${sizes[0]} ${sizes[1]}"/><Page Self="demo2" Name="inside" GeometricBounds="-20 -30 821.89 565.27"/></Spread></idPkg:Spread>`;
const example=JSON.stringify({spreads:[[[612,792]],[[595.27,841.89]]],source:'document',fictional:true});
function root(bytes){
  let xml;
  try{xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('Use UTF-8 IDML XML.');}
  if(/<!DOCTYPE/i.test(xml))throw Error('DOCTYPE declarations are not supported.');
  const encoding=xml.match(/^<\?xml\s[^?]*\bencoding\s*=\s*(['"])([^'"]+)\1/i)?.[2];
  if(encoding&&encoding.toLowerCase()!=='utf-8')throw Error('Use UTF-8 IDML XML.');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length||doc.documentElement?.localName==='parsererror')
    throw Error('Malformed IDML XML.');
  return {element:doc.documentElement,xml};
}
const elements=(el,name,namespace)=>Array.from(el.children).filter(x=>x.localName===name&&x.namespaceURI===namespace);
function designMap(bytes){
  const {element}=root(bytes);
  if(element.localName!=='Document'||element.namespaceURI!==null)throw Error('Expected an IDML designmap Document.');
  const paths=elements(element,'Spread',ns).map(el=>el.getAttribute('src')||'');
  if(!paths.length||paths.some(p=>!/^Spreads\/[A-Za-z0-9_-]{1,100}\.xml$/.test(p)))
    throw Error('The designmap must list exact, direct document spread paths inside Spreads/.');
  return paths;
}
const point=s=>/^[+-]?(?:\d{1,8}(?:\.\d{0,20})?|\.\d{1,20})(?:e[+-]?\d{1,2})?$/i.test(s)&&Math.abs(Number(s))<=1e7?Number(s):NaN;
const stable=n=>Number(n.toFixed(7));
const pointsPerUnit=unit=>unit==='mm'?72/25.4:unit==='in'?72:1;
const dimensions=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isFinite(n)&&n>0&&n<=2e7);
function readSpread(bytes){
  const {element,xml}=root(bytes);
  const list=element.localName==='Spread'&&element.namespaceURI===ns?elements(element,'Spread',null):[];
  if(list.length!==1)throw Error('Choose a document Spread XML from Spreads/, not a parent spread.');
  const pages=elements(list[0],'Page',null);
  if(!pages.length||pages.length>250)throw Error('Expected 1–250 direct document pages in the spread.');
  const sizes=pages.map((p,i)=>{
    const bounds=(p.getAttribute('GeometricBounds')||'').trim().split(/[ \t\r\n]+/).map(point);
    const [top,left,bottom,right]=bounds;
    const size=[stable(right-left),stable(bottom-top)];
    if(bounds.length!==4||!dimensions(size))throw Error('Invalid or missing GeometricBounds at page '+(i+1)+' in a selected spread.');
    return size;
  });
  return {sizes,fictional:xml.trim()===fixture([792,612])};
}
function measurement(value,label,zero=false){
  const m=/^(\d{1,8}(?:\.\d{1,7})?|\.\d{1,7})(?:[ \t]*(pt|mm|in))?$/i.exec(String(value??'').trim());
  const unit=m?.[2]?.toLowerCase()||'pt';
  const valueInPoints=m&&Number(m[1])*pointsPerUnit(unit);
  if(!m||valueInPoints>1e7||(!zero&&valueInPoints===0))
    throw Error(label+' needs '+(zero?'a nonnegative':'a positive')+' number, optionally followed by pt, mm or in (decimal point, up to seven decimal places, at most 10 million pt).');
  return {pt:stable(valueInPoints),unit};
}
const outside=(actual,approved,t)=>Math.abs(stable(actual-approved))>t;
function explainSize(x,y,{w,h,t}){
 const differences=[];
 if(outside(x,w,t))differences.push(Math.abs(stable(x-w))+' pt '+(x>w?'wider':'narrower'));
 if(outside(y,h,t))differences.push(Math.abs(stable(y-h))+' pt '+(y>h?'taller':'shorter'));
 const swapped=!outside(y,w,t)&&!outside(x,h,t);
 return ' Compared with brief: '+differences.join(', ')+'.'+
   (swapped?' Swapping width and height fits tolerance. Check page orientation.':'');
}
function compare({capture,width,height,tolerance}){
  let data;
  try{data=JSON.parse(capture);}catch{}
  if(!data||!['document','spread'].includes(data.source)||!Array.isArray(data.spreads)||!data.spreads.length||data.spreads.length>100||
    !data.spreads.every(s=>Array.isArray(s)&&s.length>0&&s.length<=250&&s.every(dimensions)))
    throw Error('Open an IDML document or one extracted Spread XML, or load the example.');
  const {pt:w,unit:wu}=measurement(width,'Approved width'),{pt:h,unit:hu}=measurement(height,'Approved height'),
    {pt:t}=measurement(tolerance,'Tolerance',true);
  let pages=0;
  const mismatches=[];
  data.spreads.forEach((spread,i)=>spread.forEach(([x,y],j)=>{
   pages++;
   const dx=outside(x,w,t),dy=outside(y,h,t);
   if(dx||dy)mismatches.push([pages,i+1,j+1,dx&&dy?'width_and_height':dx?'width':'height',x,y]);
  }));
  if(pages>1000)throw Error('Use a document with no more than 1,000 pages.');
  return {source:data.source,w,h,wu,hu,t,pages,spreads:data.spreads.length,mismatches};
}
const displayDimension=(points,unit)=>stable(points/pointsPerUnit(unit))+' '+unit;
globalThis.KitPack=[{
 id,title:'InDesign IDML document page size check',zh:'InDesign IDML 逐页尺寸核对',
 desc:'Open an IDML or one document Spread XML and compare each page with the approved size in points, millimeters or inches. Find mixed formats before handoff.',
 zhDesc:'本地打开 IDML 或一份正文 Spread XML，按点、毫米或英寸输入核准尺寸，找出交付文件里混入的不同页面尺寸。',
 evidence:['https://www.freelancer.com/projects/adobe-creative-suite/Standardise-InDesign-Files-for-EPUB',
  'https://github.com/rrickyhuang/North-Arrow/issues/112','https://helpx.adobe.com/indesign/using/pages-spreads-1.html','https://github.com/storytold/designcraft/issues/429'],
 fields:[['capture','Local page sizes',example,'area'],['width','Approved width (pt, mm or in)','612','text'],['height','Approved height (pt, mm or in)','792','text'],['tolerance','Tolerance per dimension (pt, mm or in)','0.01','text']],
 exampleIgnoreFields:['width','height','tolerance'],fixture:fixture([792,612]),
 mapFixture:`<Document xmlns:idPkg="${ns}"><idPkg:Spread src="Spreads/Spread_cover.xml"/><idPkg:Spread src="Spreads/Spread_inside.xml"/></Document>`,
 partsFixture:[
  `<idPkg:Spread xmlns:idPkg="${ns}"><Spread><Page GeometricBounds="10 20 802 632"/></Spread></idPkg:Spread>`,
  `<idPkg:Spread xmlns:idPkg="${ns}"><Spread><Page GeometricBounds="-20 -30 821.89 565.27"/></Spread></idPkg:Spread>`],
 async readLocal(file,canceled=()=>false){
  const head=new Uint8Array(await file.slice(0,4).arrayBuffer());
  const packed=/\.idml$/i.test(file.name||'')||head.join(',')==='80,75,3,4';
  if(!file.size||!packed&&file.size>524288)throw Error('Choose an IDML or one UTF-8 Spread XML up to 512 KiB.');
  const raw=packed?await globalThis.KitIdmlSpreads(file,canceled,designMap):[await file.arrayBuffer()];
  if(canceled())throw Error('Local read canceled.');
  const decoded=raw.map(readSpread);
  const spreads=decoded.map(p=>p.sizes);
  const fictional=packed?raw.length===this.partsFixture.length&&raw.every((b,i)=>new TextDecoder().decode(b)===this.partsFixture[i]):decoded[0].fictional;
  if(spreads.reduce((n,p)=>n+p.length,0)>1000)throw Error('Use a document with no more than 1,000 pages.');
  return JSON.stringify({spreads,source:packed?'document':'spread',fictional});
 },
 isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
 run(input){
  const r=compare(input),summary='Approved: '+r.w+' × '+r.h+' pt; per-dimension tolerance: '+r.t+' pt.';
  const alternate=r.wu!=='pt'||r.hu!=='pt',selected=(x,y)=>displayDimension(x,r.wu)+' × '+displayDimension(y,r.hu);
  return [summary,...(alternate?['Approved dimensions (selected units, approximate): '+selected(r.w,r.h)+'.']:[]),
    'Scope: '+(r.source==='document'?'IDML document spreads in designmap order':'one extracted spread; not the whole document')+'.',
    'Spreads: '+r.spreads+'; pages checked: '+r.pages+'; outside tolerance: '+r.mismatches.length+'.',
    ...r.mismatches.slice(0,80).map(([page,spread,local,issue,x,y])=>'Page '+page+' (spread '+spread+', page '+local+'): '+x+' × '+y+' pt; '+(issue==='width_and_height'?'width and height differ.':issue+' differs.')+explainSize(x,y,r)
      +(alternate?' Selected units (approx.): '+selected(x,y)+'.':'')),
    ...(r.mismatches.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
    'Declared geometry only. Parent pages, margins, transforms, bleed and rendered output were not checked.'].join('\n');
 },
 reviewCsv(input){
  return ['page_position,spread_position,page_in_spread,issue',...compare(input).mismatches.map(row=>row.slice(0,4).join(','))].join('\r\n')+'\r\n';
 },
 expected:'Approved: 612 × 792 pt; per-dimension tolerance: 0.01 pt.\nScope: IDML document spreads in designmap order.\nSpreads: 2; pages checked: 2; outside tolerance: 1.\nPage 2 (spread 2, page 1): 595.27 × 841.89 pt; width and height differ. Compared with brief: 16.73 pt narrower, 49.89 pt taller.\nDeclared geometry only. Parent pages, margins, transforms, bleed and rendered output were not checked.'
}];
})();
