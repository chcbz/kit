(() => {
'use strict';
const spec='https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf';
const xref='https://qpdf.readthedocs.io/en/stable/object-streams.html';
const linear='https://github.com/qpdf/qpdf/blob/main/libqpdf/QPDF_linearization.cc';
const pdfbox='https://github.com/apache/pdfbox/blob/trunk/pdfbox/src/main/java/org/apache/pdfbox/pdmodel/';
const f=(key,label,value,type='text')=>[key,label,value,type];
const max=18446744073709551615n;
const approvedOrder=[
  'Pick up the blue map.','Meet at the west gate.','Check in with Marta.',
  'Pick up the green map.','Meet at the east gate.','Check in with Daniel.'
];
const interleavedOrder=[0,3,1,4,2,5].map(i=>approvedOrder[i]);
const orderExample={approved:approvedOrder.join('\n'),delivered:interleavedOrder.join('\n')};
const orderControl={approved:orderExample.approved,delivered:orderExample.approved};
const orderScope='Exact line text: one initial BOM and one optional final separator are ignored; LF, CRLF and CR are line breaks. Interior blanks, spaces, casing and Unicode are kept. This compares supplied TXT, not the PDF or its accessibility.';
function orderLines(raw,label){
  if(typeof raw!=='string'||raw.length>200000)throw Error(label+': enter up to 200,000 UTF-16 code units.');
  const text=raw.replace(/^\uFEFF/,'');
  if(!text)return [];
  const lines=text.split(/\r\n|[\r\n]/u);
  if(/[\r\n]$/u.test(text))lines.pop();
  if(lines.length>4000)throw Error(label+': supply at most 4,000 physical lines.');
  return lines;
}
function orderIndex(lines){
  const index=new Map();
  lines.forEach((line,i)=>{
    const cur=index.get(line);
    if(cur)cur.copies++;
    else index.set(line,{copies:1,position:i+1});
  });
  return index;
}
function orderReview({approved,delivered}){
  const a=orderLines(approved,'Approved TXT'),b=orderLines(delivered,'Delivered TXT');
  if(!a.some(line=>line.trim()))throw Error('Approved TXT: provide independently approved text with at least one nonblank line.');
  const before=orderIndex(a),after=orderIndex(b),positions=[],counts=[];
  let first=0,missing=0,extra=0;
  for(let i=0;i<Math.max(a.length,b.length);i++)if(a[i]!==b[i]){first=i+1;break;}
  for(const line of new Set([...before.keys(),...after.keys()])){
    const from=before.get(line),to=after.get(line),ac=from?.copies??0,dc=to?.copies??0;
    if(ac!==dc){
      missing+=Math.max(ac-dc,0);
      extra+=Math.max(dc-ac,0);
      // Repeated text has no reliable source-to-delivery identity. Even when
      // just one side repeats the line, publish counts, not a putative pair.
      counts.push([ac>dc?'missing_occurrences':'extra_occurrences',
        ac===1&&dc===0?from.position:'',dc===1&&ac===0?to.position:'',ac,dc]);
    }else if(ac===1&&from.position!==to.position)positions.push(['unique_line_position_changed',from.position,to.position,1,1]);
  }
  return {a:a.length,b:b.length,first,missing,extra,counts,positions:counts.length?[]:positions};
}
const firstPositionRow=({first,a,b})=>['first_differing_position',first<=a?first:'',first<=b?first:'','',''];
const orderExampleShapes=[approvedOrder,interleavedOrder].map(lines=>JSON.stringify(lines));
function u(raw,label,ceil=max){
  const s=String(raw??'').trim();
  if(!/^\d{1,20}$/.test(s)||BigInt(s)>ceil)throw Error(label+' requires an unsigned decimal integer no larger than '+ceil+'.');
  return BigInt(s);
}
function nums(raw,label){
  const s=String(raw??'').trim();
  return s?s.split(/\s+/).map(v=>u(v,label)):[];
}
function width(raw){
  const a=nums(raw,'/W width');
  if(a.length!==3||a.some(n=>n>8n)||a.every(n=>n===0n))throw Error('Supply three /W widths, each 0–8, with at least one nonzero width.');
  return a.map(Number);
}
function hex(raw,label,n){
  const s=String(raw??'').replace(/[ \t\r\n]/g,'');
  if(s.length!==n*2||!/^[0-9a-f]+$/i.test(s))throw Error(label+' must contain exactly '+n+' paired hex bytes.');
  return Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
}
function decimal(raw,label){
  const s=String(raw??'').trim();
  if(!/^[+-]?(?:\d{1,8}(?:\.\d{1,6})?|\.\d{1,6})$/.test(s))throw Error(label+' requires a decimal with at most 8 integral and 6 fractional digits.');
  return Number(s);
}
const proofSample='Page    1 rot:      0\nPage    1 BleedBox: 0.00 0.00 450.00 666.00\nPage    1 TrimBox:  9.00 9.00 441.00 657.00';
const ppiHeader='page   num  type   width height color comp bpc  enc interp  object ID x-ppi y-ppi size ratio';
const qrImageList=ppi=>ppiHeader+'\n--------------------------------------------------------------------------------------------\n   1     0 image    6000  6000  rgb     3   8  image  no         5  0   '+ppi+'   '+ppi+'  513K 0.5%\n';
const ppiQr500=qrImageList(500),ppiQr600=qrImageList(600);
const ppiScan="page   num  type   width height color comp bpc  enc interp  object ID x-ppi y-ppi size ratio\n--------------------------------------------------------------------------------------------\n   1     0 image    2550  3300  gray    1   8  image  no         9  0   300   300 24.2K 0.3%\n   2     1 image    2550  3300  gray    1   8  image  no         9  0    96    96 24.2K 0.3%\n   3     2 image    2550  3300  gray    1   8  image  no         9  0    96    96 24.2K 0.3%\n";
const ppiReuse=qrImageList(750)+ppiQr500.split('\n')[2].replace('1     0','2     1')+'\n';
const phraseProofRows=[
  ['2','Mara Linden','Ma ra Linden'],['2','low-power relay','low power relay'],
  ['5','The label is ready.','The label is ready.'],['8','Signed on 7 April','']
];
const phraseProofSample=phraseProofRows.map(r=>r.join('\t')).join('\n');
const phraseProofControl=phraseProofRows.map(([page,expected])=>[page,expected,expected].join('\t')).join('\n');
const phraseInput=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
const phraseCodes={exact:'exact match',whitespace_only:'same non-whitespace characters; check spacing',
  content_changed:'non-whitespace characters differ',no_extracted_text:'no extracted text supplied'};
const stripPhraseSpace=s=>s.replace(/\p{White_Space}+/gu,'');
const phraseTrials={
  ocrInvoice:{snippets:'1\tInvoice 108\tInvoice 108\n1\tInvoice 108\tInvoice 103'},
  blankPair:{snippets:'1\tMap\t\n1\tMap\t \n1\tMap\tMap'},
  softBreak:{snippets:'1\tMap\tM\u00adap'},
  zeroWidth:{snippets:'1\tMap\tM\u200bap'}
};
function pdfPhraseReadback(raw,details){
  const input=phraseInput(raw);
  if(input.length>60000)throw Error('Keep the paired snippets under 60,000 characters.');
  const rows=[];
  for(const [i,line] of input.split('\n').entries()){
    if(!line)continue;
    if(rows.length>=2000)throw Error('Use no more than 2,000 snippet pairs.');
    const parts=line.split('\t'),[page,ref,observed]=parts;
    if(parts.length!==3||!(/^[1-9]\d{0,7}$/).test(page)||!stripPhraseSpace(ref)||/[\u0000\u000B\u000C]/u.test(ref+observed))
      throw Error('Line '+(i+1)+': use one positive physical page number, a nonblank approved snippet and one extracted snippet, separated by tabs. Keep the last tab for missing output.');
    const view=stripPhraseSpace(observed);
    if(details && observed && observed!==ref){
      if(!view){
        const n=Array.from(observed).length;
        details[i+1]=' Whitespace-only field: '+n+' code point'+(n===1?'':'s')+'; not an empty field.';
      }else{
        const notes=[];
        for(const [side,text] of [['Approved',ref],['Extracted',observed]]){
          const m=/[\u200b\u00ad\ufeff]/u.exec(text);
          if(m)notes.push(side+' contains U+'+m[0].codePointAt(0).toString(16).toUpperCase().padStart(4,'0')+
            ' at code point '+(Array.from(text.slice(0,m.index)).length+1)+'.');
        }
        if(notes.length)details[i+1]=' '+notes.join(' ');
      }
    }
    rows.push([i+1,page,observed===ref?'exact':!view?'no_extracted_text':view===stripPhraseSpace(ref)?'whitespace_only':'content_changed']);
  }
  if(!rows.length)throw Error('Add at least one pair to compare.');
  return rows;
}
function pdfPhraseReport({snippets}){
  const details=[],rows=pdfPhraseReadback(snippets,details),counts={exact:0,whitespace_only:0,content_changed:0,no_extracted_text:0};
  rows.forEach(r=>counts[r[2]]++);
  const findings=rows.filter(r=>r[2]!=='exact');
  return ['Snippet pairs: '+rows.length+'; exact: '+counts.exact+'; whitespace only: '+counts.whitespace_only+
    '; content changed: '+counts.content_changed+'; no extracted text: '+counts.no_extracted_text+'.',
    ...findings.slice(0,80).map(([line,page,code])=>'Page '+page+', input line '+line+': '+phraseCodes[code]+'.'+(details[line]||'')),
    ...(findings.length>80?['First 80 findings shown; CSV includes them all.']:[]),
    'Whitespace findings are not passes. Compares submitted pairs only; no PDF, OCR, reading order, or unlisted text was checked.'
  ].join('\n');
}
const ppiLabel={below_both:'both displayed axes below target',below_x:'displayed horizontal axis below target',below_y:'displayed vertical axis below target',rounded_boundary:'matches the displayed threshold on at least one axis; confirm unrounded if exact minimum matters',unknown_resolution:'resolution not positive and finite on both axes'};
function effectivePpi(list,target){
  const threshold=Number(u(target,'Minimum PPI',9600n));
  if(threshold<1)throw Error('Minimum PPI must be 1–9,600.');
  const raw=String(list??'').replace(/^\uFEFF/,'');
  if(raw.length>50000)throw Error('Use a listing of up to 50,000 characters.');
  const lines=raw.trim().split(/\r\n?|\n/);
  if(lines.shift()?.trim().replace(/\s+/g,' ')!==ppiHeader.replace(/\s+/g,' ')||!/^\s*-{15,}\s*$/.test(lines.shift()??''))
    throw Error('Paste one complete Poppler pdfimages -list result, including the header and divider.');
  let images=0,skipped=0,above=0,prevPage=0,prevNum=-1;
  const aboveByObject=new Map();
  const findings=[];
  const nat=s=>/^[0-9]{1,9}$/.test(s);
  const ppi=s=>/^[0-9]{1,15}(?:\.[0-9]{1,3})?$/.test(s)?Number(s):/^[+-]?(?:inf(?:inity)?|nan)$/i.test(s)?NaN:null;
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    const col=line.trim().split(/\s+/),[pg,no,type,w,h,,, ,encoding,interp,object]=col;
    const invalid=()=>{throw Error('Listing line '+(i+3)+' is not a supported pdfimages row.');};
    if(![pg,no,w,h].every(nat)||+pg<1||+w<1||+h<1||!['image','mask','smask','stencil'].includes(type)||!encoding||!['yes','no'].includes(interp))invalid();
    const short=['[inline]','[none]'].includes(object),xpos=short?11:12;
    if(col.length!==xpos+4||(!short&&(!nat(object)||!nat(col[11]))))invalid();
    const [x,y]=col.slice(xpos,xpos+2).map(ppi);
    if(x===null||y===null||+pg<prevPage||+no<=prevNum)invalid();
    const page=+pg,num=+no;prevPage=page;prevNum=num;
    if(type!=='image'){skipped++;continue;}
    images++;
    const code=x>0&&y>0?(x<threshold&&y<threshold?'below_both':x<threshold?'below_x':y<threshold?'below_y':x===threshold||y===threshold?'rounded_boundary':''):'unknown_resolution';
    const key=short||+object===0?null:(+object)+':'+(+col[11]);
    if(code)findings.push({page,num,code,x,y,width:+w,height:+h,key});
    else{
      above++;
      if(key&&!aboveByObject.has(key))aboveByObject.set(key,{page,num,x,y,width:+w,height:+h});
    }
  }
  // The above-target placement may occur later in the same listing.
  for(const r of findings){
    const a=aboveByObject.get(r.key);
    if(a&&r.code.startsWith('below_')&&a.width===r.width&&a.height===r.height)r.compare=a;
  }
  return {threshold,images,skipped,above,findings};
}
function printLimits(width,height,target){
  // Width/height have at most nine digits. Integer thousandths fit exactly.
  function side(pixels,scale){
    const units=Math.floor(pixels*scale/target);
    return units?String(units/1000):'<0.001';
  }
  const pair=scale=>side(width,scale)+' × '+side(height,scale);
  return 'Full raster limits at '+target+' PPI: '+pair(1000)+' in ('+pair(25400)+' mm).';
}
function placedRaster(width,height,x,y){
  if(!(x>0&&y>0))return '';
  const side=(pixels,ppi)=>{
    const estimate=pixels/ppi;
    return estimate<0.005?'<0.01':String(Number(estimate.toFixed(2)));
  };
  return 'Estimated full image at displayed PPI: '+side(width,x)+' × '+side(height,y)+' in (not page size).\n';
}
function ppiReport({list,target}){
  const d=effectivePpi(list,target);
  const shown=v=>v>0?String(v):'unknown';
  return ['Raster image rows: '+d.images+'; above '+d.threshold+' PPI on both displayed axes: '+d.above+'; review: '+d.findings.length+'; masks / stencils skipped: '+d.skipped+'.',
    ...(!d.images?['No ordinary raster rows were listed. That is not a print-readiness finding.']:[]),
    ...d.findings.slice(0,100).map(({page,num,x,y,code,width,height,compare})=>'Page '+page+', image '+num+': '+shown(x)+' × '+shown(y)+' PPI; '+ppiLabel[code]+'.\n'+placedRaster(width,height,x,y)+printLimits(width,height,d.threshold)+
      (compare?'\nSame image object above target: page '+compare.page+', image '+compare.num+' ('+compare.x+' × '+compare.y+' PPI). Check the placement size.':'')),
    ...(d.findings.length>100?['Showing the first 100 findings; CSV contains all flagged rows.']:[]),
    'Uses Poppler displayed values; does not open a PDF, inspect vector content, certify print quality or test a scan.'
  ].join('\n');
}
const pressSample='Page    1 rot:      0\nPage    1 BleedBox: 100.00 40.00 550.00 704.00\nPage    1 TrimBox:  109.00 49.00 541.00 697.00';
const labelCrop={box:'12 8 142.394 90.205',rotate:'90',unit:'1'};
const qpdfRotation={qpdfRotated:{box:'18 36 90 180',rotate:'90',unit:'1.5'},qpdfFlattened:{box:'36 126 180 198',rotate:'0',unit:'1.5'}};
const normalizeRotationFixture=value=>String(value??'').trim().split(/\s+/).map(v=>/^-?\d+(?:\.\d+)?$/.test(v)?String(Number(v)):v).join(' ');
const labelMedia='0 0 180 108',mmDen=360000000000000n,mmScale=360000000n;
const pageLabelSample='{"declared":true,"labels":["i","A-10"]}';
function pageLabelInventory(raw){
 const s=String(raw??'').trim();
 if(!s||s.length>520000)throw Error('Open a local PDF or load the example.');
 let data;try{data=JSON.parse(s);}catch{throw Error('Invalid page-label inventory. Open a local PDF.');}
 if(typeof data?.declared!=='boolean'||!Array.isArray(data.labels)||!data.labels.length||data.labels.length>2000||
   !data.labels.every((x,i)=>typeof x==='string'&&x.length<=120&&!/[\u0000-\u001f\u007f]/.test(x)&&(data.declared||x===String(i+1))))
  throw Error('Invalid page-label inventory. Open a local PDF.');
 const tsv='physical_page\tlabel\n'+data.labels.map((s,i)=>(i+1)+'\t'+s).join('\n')+'\n';
 if(tsv.length>160000)throw Error('The label list is too long for the TSV handoff.');
 return {declared:data.declared,labels:data.labels,tsv};
}
function printBoxComparison({media,crop,rotate,unit,observed,tolerance}){
 const pieces=(raw,n,label)=>{
  const p=String(raw??'').trim().split(/\s+/);
  if(p.length!==n)throw Error(label+' requires '+n+' space-separated decimals.');
  return p.map(printedPoint);
 };
 const r=printedPoint(String(rotate??'').trim()),u=printedPoint(String(unit??'').trim()||'1');
 if(r%90000000n||u<=0n||u>75000000000n)throw Error('Use a multiple of 90° and a positive UserUnit no greater than 75000.');
 const m=pieces(media,4,'MediaBox'),c=pieces(crop,4,'CropBox');
 if(m[0]>=m[2]||m[1]>=m[3]||c[0]>=c[2]||c[1]>=c[3])throw Error('Both boxes must have positive width and height.');
 if(c[0]<m[0]||c[1]<m[1]||c[2]>m[2]||c[3]>m[3])throw Error('Use a resolved CropBox inside MediaBox. This check does not infer clipping.');
 const rotated=r%180000000n!==0n;
 const predicted=b=>(rotated?[b[3]-b[1],b[2]-b[0]]:[b[2]-b[0],b[3]-b[1]]).map(size=>size*u*127n);
 const a=predicted(m),b=predicted(c);
 const fixed=arr=>arr.map(x=>{
   const millis=(x*1000n+mmDen/2n)/mmDen;
   return (millis/1000n)+'.'+String(millis%1000n).padStart(3,'0');
 }).join(' × ');
 const dimensions=['MediaBox: '+fixed(a)+' mm.','CropBox: '+fixed(b)+' mm.'];
 if(!String(observed??'').trim())return [...dimensions,'No target or measured size supplied; dimensions only.','PDF metadata does not verify physical printing.'].join('\n');
 const widthHeight=pieces(observed,2,'Observed width and height');
 const limit=printedPoint(String(tolerance??'').trim()||'0.01');
 if(widthHeight.some(x=>x<=0n)||limit<0n)throw Error('Use positive observed dimensions and a nonnegative tolerance.');
 const o=widthHeight.map(x=>x*mmScale),tol=limit*mmScale;
 const match=prediction=>prediction.every((x,i)=>o[i]-x>=-tol&&o[i]-x<=tol);
 const ma=match(a),mb=match(b);
 return [
  ...dimensions,
  'Observed dimensions match '+(ma?(mb?'both boxes':'MediaBox only'):(mb?'CropBox only':'neither box'))+' within the supplied tolerance.',
  'A dimensional match does not identify a renderer setting or verify physical printing.'
 ].join('\n');
}
function printedPoint(value){
 const m=/^([+-]?)(?:(\d{1,8})(?:\.(\d{1,6}))?|\.(\d{1,6}))$/.exec(value);
 if(!m)throw Error('Coordinates must be plain decimal points (up to six decimal places).');
 return BigInt((m[2]||'0')+(m[3]||m[4]||'').padEnd(6,'0'))*(m[1]==='-'?-1n:1n);
}
function pointString(n,places=6){
 const scale=10n**BigInt(places),abs=n<0n?-n:n,frac=(abs%scale).toString().padStart(places,'0').replace(/0+$/,'');
 return (n<0n?'-':'')+(abs/scale).toString()+(frac?'.'+frac:'');
}
function proofBoxes(raw,label){
 if(typeof raw!=='string'||raw.length>24000)throw Error(label+': paste up to 24,000 characters.');
 const data=new Map();let page;
 for(const line of raw.split(/\r\n?|\n/)){
  const m=/^\s*(?:(?:Page(?:\s+(\d{1,10}))?\s+(rot|TrimBox|BleedBox))|(TrimBox|BleedBox))\s*:\s*(.*?)\s*$/.exec(line);
  if(!m)continue;
  const [,rawId,pageField,bareField,value]=m,field=pageField||bareField;
  const id=rawId===undefined?'':String(Number(rawId));
  if(rawId!==undefined&&(id==='0'||Number(id)>2147483647))throw Error(label+': invalid physical page number.');
  if(page!==undefined&&id!==page)throw Error(label+': paste one physical page using the same page number with -f and -l.');
  if(data.has(field))throw Error(label+': repeated '+field+' row.');
  page=id;
  if(field==='rot'){
   if(!/^(0|90|180|270)$/.test(value))throw Error(label+': use a reported rotation of 0, 90, 180 or 270 degrees.');
   data.set(field,value);
  }else{
   const parts=value.split(/\s+/);
   if(parts.length!==4)throw Error(label+': '+field+' needs four coordinates.');
   const box=parts.map(printedPoint);
   if(box[0]>=box[2]||box[1]>=box[3])throw Error(label+': '+field+' must have positive width and height.');
   data.set(field,box);
  }
 }
 if(data.size!==3)throw Error(label+': include Page rot, TrimBox and BleedBox from one physical page.');
 const t=data.get('TrimBox'),b=data.get('BleedBox');
 const measures=[t[2]-t[0],t[3]-t[1],t[0]-b[0],t[1]-b[1],b[2]-t[2],b[3]-t[3]];
 return {measures,rotation:data.get('rot')};
}
const proofMeasures=['trim_width','trim_height','bleed_left','bleed_bottom','bleed_right','bleed_top'];
function proofDifference({proof,press}){
 const a=proofBoxes(proof,'Proof'),b=proofBoxes(press,'Final');
 if(a.rotation!==b.rotation)return {rotation:[a.rotation,b.rotation],rows:[['rotation','','','','different_rotation']]};
 const rows=[];
 for(const [i,key] of proofMeasures.entries()){
  const p=a.measures[i],q=b.measures[i],issue=i>=2&&(p<0n||q<0n)?'trim_not_inside_bleed':q!==p?'changed_measurement':'';
  if(issue)rows.push([key,pointString(p),pointString(q),pointString(q-p),issue]);
 }
 return {rotation:null,rows,finalBleed:b.measures.slice(2)};
}
function proofMinimum(raw){
 const text=String(raw??'').trim();
 if(!text)return null;
 if(!/^(?:\d{1,8}(?:\.\d{1,6})?|\.\d{1,6})$/.test(text))
  throw Error('Final bleed minimum: enter a nonnegative value in PDF points, with up to six decimal places.');
 return printedPoint(text);
}
function proofMinimumRows(finalBleed,min){
 return finalBleed.map((value,i)=>[proofMeasures[i+2].slice(6),value,value<min?min-value:0n]);
}
function proofSignature(text,key){
 const item=proofBoxes(text,key);
 return [item.rotation,...item.measures].join(',');
}
const scanSample={pages:[
 {trim:['9','9','441','657'],bleed:['0','0','450','666'],media:['0','0','450','666'],crop:['0','0','450','666']},
 {trim:['9','9','441','657'],bleed:['0','0','450','664'],media:['0','0','450','666'],crop:['0','0','450','666']},
 {issue:'explicit_boxes_required'},
 {trim:['9','9','441','657'],bleed:['0','0','450','666'],media:['0','0','450','666'],crop:['0','0','445','666']}
]};
const scanErrors={page_scale:'non-standard PDF point scale',explicit_boxes_required:'missing explicit TrimBox or BleedBox',
 coordinate_range:'out-of-range coordinate',box_order:'invalid box order',unreadable_page:'unreadable page boxes'};
const scanIssues={...scanErrors,below_minimum:'below the entered minimum',trim_outside_bleed:'trim extends outside bleed',
 bleed_outside_media:'bleed extends outside MediaBox',bleed_outside_crop:'bleed extends outside CropBox',
 trim_outside_media:'trim itself extends outside MediaBox',trim_outside_crop:'trim itself extends outside CropBox',
 clipped_below_minimum:'bleed remaining inside MediaBox and CropBox is below the entered minimum'};
const scanEdges=['left','bottom','right','top'];
function pageScan({capture,minimum,first,insideMax},bound=false){
 if(bound&&first!=='left'&&first!=='right')throw Error('Select an inside edge for the first physical page.');
 const readLimit=s=>{
  if(!bound&&/^1\s*\/\s*8[ \t]*in$/i.test(s))return 125000n*127n;
  const m=/^(\d{1,4}(?:\.\d{1,6})?|\.\d{1,6})(?:[ \t]*(mm|in))?$/i.exec(s);
  if(!m)throw Error(bound?'Enter a non-negative decimal limit, up to six decimal places. Use mm (default) or add in for inches.':'Enter a non-negative minimum in mm or decimal inches, up to six decimal places. Use 3 mm, 0.125 in or 1/8 in.');
  // Integer fifths of a micrometre preserve all six decimal places of inches: 1 in = 127/5 mm.
  return printedPoint(m[1])*(m[2]?.toLowerCase()==='in'?127n:5n);
 };
 const limitMm=n=>pointString(n*2n,7);
 const mm=String(minimum??'').trim();
 const limits=bound?mm.split(',').map(s=>s.trim()).map(readLimit):[readLimit(mm)];
 if(bound&&limits.length!==4)throw Error('Enter four millimetre minimums: inside, outside, top, bottom.');
 const [min]=limits,ceiling=bound&&String(insideMax??'').trim()?readLimit(String(insideMax).trim()):null;
 if(ceiling!==null&&ceiling<min)throw Error('Inside maximum cannot be below its minimum.');
 let raw;
 try{raw=JSON.parse(capture);}catch{throw Error('Read a local PDF or load the fictional example first.');}
 if(!Array.isArray(raw?.pages)||!raw.pages.length||raw.pages.length>150)throw Error('A box readback must contain 1–150 physical pages.');
 const findings=[],values=(page,key)=>{
  const points=page?.[key];
  if(!Array.isArray(points)||points.length!==4||!points.every(p=>typeof p==='string'))throw Error('Incomplete page box readback. Read the PDF again.');
  const out=points.map(printedPoint);
  if(out[2]<=out[0]||out[3]<=out[1])throw Error('Invalid page box readback. Read the PDF again.');
  return out;
 };
 const edges=(outer,inner)=>[inner[0]-outer[0],inner[1]-outer[1],outer[2]-inner[2],outer[3]-inner[3]];
 let unresolved=0;
 for(const [i,page] of raw.pages.entries()){
  const rotation=bound?page?.rotation:0;
  const insideIsLeft=(first==='left')===(i%2===0);
  const roles=[insideIsLeft?'inside':'outside','bottom',insideIsLeft?'outside':'inside','top'];
  const add=(edge,code,value='',j=-1,k=-1,threshold=null)=>findings.push(bound?
   [i+1,edge,code,value,scanEdges[k]??'',roles[j]??'',threshold===null?'':limitMm(threshold)]:[i+1,edge,code,value]);
  if(page&&Object.hasOwn(page,'issue')&&Object.hasOwn(scanErrors,page.issue)){
   unresolved++;add('',page.issue);continue;
  }
  if(bound&&![0,90,180,270].includes(rotation)){unresolved++;add('','rotation_unavailable');continue;}
  const trim=values(page,'trim'),bleed=values(page,'bleed'),media=values(page,'media'),crop=values(page,'crop');
  const nominal=edges(bleed,trim),fitsMedia=edges(media,bleed),fitsCrop=edges(crop,bleed);
  const trimInMedia=edges(media,trim),trimInCrop=edges(crop,trim);
  for(const [j,edge] of scanEdges.entries()){
   // Positive PDF Rotate is clockwise. In L/B/R/T view order, 90° maps to raw B/R/T/L.
   const k=(j+rotation/90)%4,role=roles[j],low=bound?limits[['inside','outside','top','bottom'].indexOf(role)]:min;
   if(nominal[k]<0n)add(edge,'trim_outside_bleed',pointString(nominal[k]),j,k);
   else if(nominal[k]*635n<low*360n)add(edge,'below_minimum',pointString(nominal[k]),j,k,low);
   else if(ceiling!==null&&role==='inside'&&nominal[k]*635n>ceiling*360n)add(edge,'above_inside_maximum',pointString(nominal[k]),j,k,ceiling);
   // Separate geometric checks: a crop boundary does not prove how a printer will image the PDF.
   if(fitsMedia[k]<0n)add(edge,'bleed_outside_media',pointString(fitsMedia[k]),j,k);
   if(fitsCrop[k]<0n&&fitsCrop[k]!==fitsMedia[k])add(edge,'bleed_outside_crop',pointString(fitsCrop[k]),j,k);
   if(trimInMedia[k]<0n)add(edge,'trim_outside_media',pointString(trimInMedia[k]),j,k);
   if(trimInCrop[k]<0n&&trimInCrop[k]!==trimInMedia[k])add(edge,'trim_outside_crop',pointString(trimInCrop[k]),j,k);
   const remaining=[nominal[k],trimInMedia[k],trimInCrop[k]].reduce((a,b)=>a<b?a:b);
   // Report the smaller usable clearance even when nominal bleed is already short.
   if(remaining>=0n&&remaining<nominal[k]&&remaining*635n<low*360n)
    add(edge,'clipped_below_minimum',pointString(remaining),j,k,low);
  }
 }
 return {findings,pages:raw.pages.length,unresolved,min:limitMm(min)};
}
const boundSample={pages:[
 {trim:['0','9','441','657'],bleed:['0','0','450','666'],media:['0','0','450','666'],crop:['0','0','450','666'],rotation:0},
 {trim:['0','9','441','657'],bleed:['0','0','450','666'],media:['0','0','450','666'],crop:['0','0','450','666'],rotation:0},
 {trim:['9','0','441','657'],bleed:['0','0','450','666'],media:['0','0','450','666'],crop:['0','0','450','666'],rotation:90},
 {issue:'explicit_boxes_required'},
]};
const boundIssues={...scanIssues,above_inside_maximum:'above the inside maximum',rotation_unavailable:'rotation unavailable; page not checked'};
const intentSample={intents:[{type:'GTS_PDFX',identifier:'Custom',profile:'embedded',components:3}]};
globalThis.KitPack=[
  {id:'pdf-extracted-txt-line-order-review',title:'PDF extracted TXT line-order review',zh:'PDF 抽取 TXT 阅读顺序核对',
   desc:'Compare an independently approved reading order with the delivered TXT one exact line at a time. Detect reordered lines separately from missing or extra copies; review line positions without putting text into the report.',
   zhDesc:'按精确文本行比较独立验收顺序与交付 TXT。区分仅调换顺序、缺失与多出行的副本；报告只含位置与计数，不含原文。',
   evidence:['https://github.com/pdfminer/pdfminer.six/issues/698','https://github.com/pymupdf/PyMuPDF/issues/2393','https://pypdf.readthedocs.io/en/6.12.2/user/extract-text.html#why-text-extraction-is-hard','https://www.w3.org/WAI/WCAG22/Techniques/pdf/PDF3'],
   fields:[f('approved','Approved TXT in the agreed reading order',orderExample.approved,'area'),
    f('delivered','Delivered extraction TXT (empty means no delivered lines)',orderExample.delivered,'area')],
   quickDemos:{correctOrder:orderControl},
   preserveUtf8Bom:true,
   offlineInvalid:{key:'approved',value:' '},
   isFictionalRun({approved,delivered}){
    try{return [approved,delivered].every(text=>orderExampleShapes.includes(JSON.stringify(orderLines(text,'Example TXT'))));}
    catch{return false;}
   },
   run(input){
    const r=orderReview(input),summary='Approved lines: '+r.a+'; delivered lines: '+r.b+'.';
    const result=!r.first?'Same line coverage and order.':r.counts.length
      ?'Line coverage differs; order-only comparison withheld.':'Same line coverage, different order.';
    if(!r.first)return [summary,result,orderScope].join('\n');
    const preview=r.counts.length?r.counts:r.positions;
    return [summary,result,'First differing position: '+r.first+'.',
      ...(r.counts.length
       ?['Missing line occurrences: '+r.missing+'; extra line occurrences: '+r.extra+'.',
          'Different-copy line groups: '+r.counts.length+'.',
          ...preview.slice(0,60).map(([code,a,b,ac,dc],i)=>
            'Group '+(i+1)+': approved copies '+ac+'; delivered copies '+dc+
            (a?' (approved line '+a+')':b?' (delivered line '+b+')':'')+'.')]
       :['Unique line position changes: '+r.positions.length+'.',
          ...preview.slice(0,60).map(([,a,b])=>'Approved line '+a+' → delivered line '+b+'.')]),
      'Repeated identical lines are counted, not paired across files.',
      ...(preview.length>60?['Preview shows 60 detail rows. Download the CSV for all details.']:[]),orderScope].join('\n');
   },
   reviewCsv(input){
    const r=orderReview(input);
    return ['issue,approved_line,delivered_line,approved_copies,delivered_copies',
       ...(r.first?[firstPositionRow(r),...r.counts,...r.positions].map(row=>row.join(',')):[])].join('\r\n')+'\r\n';
   },
   expected:['Approved lines: 6; delivered lines: 6.','Same line coverage, different order.','First differing position: 2.',
    'Unique line position changes: 4.','Approved line 2 → delivered line 3.','Approved line 3 → delivered line 5.',
    'Approved line 4 → delivered line 2.','Approved line 5 → delivered line 4.',
    'Repeated identical lines are counted, not paired across files.',orderScope].join('\n')},
  {id:'pdf-extracted-snippet-spacing-review',title:'PDF extracted text spacing proof',zh:'PDF 提取文字空格与内容复核',
   desc:'Compare already paired proof snippets against extracted text by physical PDF page. Separate spacing-only changes from changed characters and missing output. No PDF or text upload.',
   zhDesc:'按 PDF 物理页本地比较已配对的批准原文和提取片段，区分仅空白不同、文字改变与无提取结果；不上传 PDF 或文字。',
   evidence:['https://github.com/py-pdf/pypdf/issues/2336','https://github.com/pymupdf/PyMuPDF/issues/1270'],
   fields:[f('snippets','Physical PDF page, approved snippet and extracted snippet (TSV)',phraseProofSample,'area')],
   cleanFixture:phraseProofControl,quickDemos:phraseTrials,
   isFictionalRun({snippets}){return [phraseProofSample,phraseProofControl,...Object.values(phraseTrials).map(x=>x.snippets)].includes(phraseInput(snippets).replace(/\n+$/,''));},
   validateTsvFile(_key,raw){pdfPhraseReadback(raw);},
   run:pdfPhraseReport,
   reviewCsv({snippets}){return 'input_line,physical_pdf_page,issue_code\r\n'+pdfPhraseReadback(snippets).filter(r=>r[2]!=='exact').map(r=>r.join(',')+'\r\n').join('');},
   expected:'Snippet pairs: 4; exact: 1; whitespace only: 1; content changed: 1; no extracted text: 1.\nPage 2, input line 1: same non-whitespace characters; check spacing.\nPage 2, input line 2: non-whitespace characters differ.\nPage 8, input line 4: no extracted text supplied.\nWhitespace findings are not passes. Compares submitted pairs only; no PDF, OCR, reading order, or unlisted text was checked.'},
  {id:'pdfimages-effective-ppi-review',title:'PDF image PPI preflight from pdfimages -list',zh:'PDF 导出图像实际 PPI 核对',
   desc:'Read a saved Poppler image listing to find raster placements below a print PPI target on either axis. Separate rounded boundary values and skip transparency masks without opening the PDF.',
   zhDesc:'本地核对 Poppler 输出，找出任一轴低于印刷 PPI 门槛的栅格图位置；区分舍入边界和透明蒙版，不打开或上传 PDF。',
   evidence:['https://manpages.debian.org/bookworm/poppler-utils/pdfimages.1.en.html','https://github.com/Pascold/QRCode-WebApp/discussions/1#discussioncomment-20171278','https://github.com/storytold/designcraft/issues/1268'],
   fields:[f('list','One complete pdfimages -list result',ppiQr500,'area'),f('target','Minimum required PPI','600','number')],ppiQr600,ppiReuse,ppiScan,
   isFictionalRun({list}){const norm=s=>String(s??'').trim().replace(/\s+/g,' ');return [ppiQr500,ppiQr600,ppiReuse,ppiScan].some(s=>norm(list)===norm(s));},
   holdFailedFileInputs:true,failedFileLabels:{list:'image listing'},
   decodeTextFile(bytes){
     const b=new Uint8Array(bytes);
     if(b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70&&b[4]===45)
       throw Error('Open the text output of pdfimages -list, not the PDF itself.');
     const encoding=b[0]===255&&b[1]===254?'utf-16le':b[0]===254&&b[1]===255?'utf-16be':'utf-8';
     let text;
     try{text=new TextDecoder(encoding,{fatal:true}).decode(b);}
     catch{throw Error('Save the listing as UTF-8 or UTF-16 with a byte-order mark.');}
     if(text.includes('\0')||text.includes('\uFFFD'))throw Error('Unexpected binary or replacement characters. Re-export the listing as UTF-8.');
     return text;
   },
   validateTextFile(text){effectivePpi(text,'1');},
   run:ppiReport,
   reviewCsv({list,target}){return 'physical_page,poppler_image_number,issue_code\r\n'+effectivePpi(list,target).findings.map(r=>[r.page,r.num,r.code].join(',')+'\r\n').join('');},
   expected:'Raster image rows: 1; above 600 PPI on both displayed axes: 0; review: 1; masks / stencils skipped: 0.\nPage 1, image 0: 500 × 500 PPI; both displayed axes below target.\nEstimated full image at displayed PPI: 12 × 12 in (not page size).\nFull raster limits at 600 PPI: 10 × 10 in (254 × 254 mm).\nUses Poppler displayed values; does not open a PDF, inspect vector content, certify print quality or test a scan.'},
  {id:'pdf-page-label-catalog-readback',title:'PDF catalog navigation label readback',zh:'PDF 目录导航页标签读回',
   desc:'Read the navigation label number tree in a local PDF and export a TSV by physical page. Distinguishes no custom label tree from an explicitly blank label. Does not render, reorder or edit pages.',
   zhDesc:'本地读取 PDF 导航标签数字树，按物理页导出 TSV，区分没声明标签和明确留空。不渲染、不重排、不编辑。',
   evidence:[spec,'https://github.com/shunichi19990314-oss/local-pdf-toolkit/discussions/1#discussioncomment-20170899','https://github.com/qpdf/qpdf/issues/1060'],
   fields:[f('inventory','Local PDF label inventory',pageLabelSample,'area')],
   isFictionalRun({inventory}){
    const value=String(inventory??'').trim();
    return [pageLabelSample,'{"declared":true,"labels":["i","A-40","B-7"]}',
      '{"declared":true,"labels":["B-7","i","A-40"]}'].includes(value);
   },
   fileExportFormat:'tsv',
   fileExport({inventory}){return pageLabelInventory(inventory).tsv;},
   run({inventory}){
    const {declared,labels}=pageLabelInventory(inventory);
    return [(declared?'PageLabels declared.':'No PageLabels declared. Showing default physical page numbers, not custom labels.'),
      'Physical pages: '+labels.length+'.',
      ...labels.slice(0,60).map((label,i)=>(i+1)+': '+(label===''?'(explicitly blank)':JSON.stringify(label))),
      ...(labels.length>60?['First 60 shown. Download TSV for all positions.']:[])].join('\n');
   },expected:'PageLabels declared.\nPhysical pages: 2.\n1: "i"\n2: "A-10"'},
  {id:'pdf-output-intent-condition-review',title:'PDF/X output intent condition review',zh:'PDF/X 输出意图与印厂条件核对',
   desc:'Open a local PDF and compare the PDF/X output intent identifier and the embedded stream’s declared component count with the printer’s job ticket. Does not read profile bytes or convert page colours.',
   zhDesc:'本地打开 PDF，核对 PDF/X 输出意图标识符和内嵌流声明的通道数是否符合印厂工单；不解码配置文件，不转换页面颜色。',
   evidence:['https://helpx.adobe.com/acrobat/using/output-intents-pdfs-acrobat-pro.html','https://github.com/storytold/designcraft/issues/1206',spec],
   fields:[f('capture','Local output intents readback',JSON.stringify(intentSample),'area'),f('condition','Expected exact OutputConditionIdentifier','FOGRA39'),
    f('components','Expected embedded stream /N (number of components specified by printer)','4')],
   exampleIgnoreFields:['condition','components'],
   normalizeExample:(_key,text)=>JSON.stringify(JSON.parse(text)),
   run({capture,condition,components}){
    condition=String(condition??'').trim();components=String(components??'').trim();
    if(!condition||condition.length>160||/[\u0000-\u001f\u007f]/u.test(condition))throw Error('Enter the exact condition identifier from the job ticket.');
    if(!/^(?:[1-9]|1[0-5])$/.test(components))throw Error('Enter the expected component count from 1 to 15.');
    let doc;
    try{doc=JSON.parse(capture);}catch{throw Error('Read a local PDF or load the fictional example first.');}
    if(!Array.isArray(doc?.intents)||doc.intents.length>16)throw Error('Invalid output intent readback.');
    const malformed=doc.intents.filter(x=>!x||x.issue||typeof x.type!=='string').length;
    const intents=doc.intents.filter(x=>x?.type==='GTS_PDFX');
    const scope='Dictionary readback only. No ICC content, page colour spaces or PDF/X conformance checked.';
    const lines=['Catalog output intents: '+doc.intents.length+'. PDF/X intents: '+intents.length+'.'];
    if(malformed)lines.push('Unresolved intent dictionaries: '+malformed+'.');
    if(intents.length!==1||malformed){
     lines.push(intents.length>1?'More than one PDF/X intent; comparison withheld.':!intents.length?'No identified PDF/X output intent; comparison withheld.':'Ambiguous catalog; comparison withheld.');
     return [...lines,scope].join('\n');
    }
    const observed=intents[0],id=observed.identifier,valid=typeof id==='string'&&id.trim()&&id.length<=160&&!/[\u0000-\u001f\u007f]/u.test(id);
    const n=observed.components;
    lines.push(valid?'Condition: '+id+'; expected '+condition+'. '+(id===condition?'Matches.':'Differs.'):'Condition identifier missing or unreadable.');
    if(observed.profile==='embedded')lines.push(Number.isInteger(n)&&n>0&&n<=15?
     'Embedded stream declares /N '+n+'; expected '+components+'. '+(n===Number(components)?'Matches.':'Differs.'):'Embedded stream component count is missing or unreadable.');
    else lines.push(observed.profile==='external'?'External profile reference; embedded /N was not checked.':
     observed.profile==='conflict'?'Both embedded and external profile entries are declared; /N was not checked.':'No readable embedded profile stream.');
    return [...lines,scope].join('\n');
   },
   expected:'Catalog output intents: 1. PDF/X intents: 1.\nCondition: Custom; expected FOGRA39. Differs.\nEmbedded stream declares /N 3; expected 4. Differs.\nDictionary readback only. No ICC content, page colour spaces or PDF/X conformance checked.'},
  {id:'pdf-startxref-offset-tieout',title:'PDF startxref offset tie-out',zh:'PDF startxref 末尾偏移核对',
   desc:'Compare the final startxref value of an ordinary non-linearized PDF with the observed xref byte offset and the marker position. Does not open the file, recover an xref, or handle hybrid or linearized recovery.',
   zhDesc:'核对普通非线性化 PDF 最后的 startxref 数值、实测 xref 起点和标记位置。不读文件、不修复交叉引用，也不处理混合或线性化恢复。',
   evidence:[spec,xref+'#cross-reference-streams'],
   fields:[f('declared','Final startxref value','15640'),f('observed','Observed xref start (optional)','15641'),f('marker','Observed startxref keyword position','16200'),f('file','File length in bytes','16222')],
   run({declared,observed,marker,file}){
     const a=u(declared,'Declared xref offset'),m=u(marker,'Marker position'),n=u(file,'File length'),s=String(observed??'').trim();
     if(m>=n)throw Error('Marker position must be inside the file.');
     const b=s?u(s,'Observed xref start'):null;
     if(b!==null&&b>=n)throw Error('Observed xref start must be inside the file.');
     return 'Declared offset: '+a+'; marker position: '+m+'.\n'+
       (a===0n?'A zero offset is not a usable xref entry point in this ordinary-file check.':a>=m?'Declared offset is not before the supplied footer marker.':'Declared offset is before the supplied footer marker.')+
       (b===null?'':'\nObserved minus declared offset: '+(b-a)+' bytes.');
   },expected:'Declared offset: 15640; marker position: 16200.\nDeclared offset is before the supplied footer marker.\nObserved minus declared offset: 1 bytes.'},
  {id:'pdf-classic-xref-entry-readback',title:'PDF classic xref entry readback',zh:'PDF 传统 xref 行字段核对',
   desc:'Decode one exact 20-byte classic xref row in hex, including its line ending. Free rows store a next free object number, not an object byte position.',
   zhDesc:'从十六进制读回一条含行尾的 20 字节传统 xref 记录；空闲行第一字段是下一个空闲对象号，不是字节偏移。',
   evidence:[spec,xref+'#cross-reference-stream-data'],
   fields:[f('dump','Complete 20-byte row in hex','30 30 30 30 30 30 30 31 37 38 20 30 30 30 30 32 20 6e 0d 0a')],
   run({dump}){
     const row=String.fromCharCode(...hex(dump,'Classic xref row',20)),m=/^(\d{10}) (\d{5}) ([nf])(?: \r| \n|\r\n)$/.exec(row);
     if(!m)throw Error('Use the fixed 10-digit, space, 5-digit, space, n/f and 2-byte ending layout.');
     const g=u(m[2],'Generation',65535n),n=u(m[1],'First field');
     return 'Classic xref row: 20 bytes.\n'+(m[3]==='n'?'In-use object byte offset: ':'Free entry, next free object number: ')+n+'.\nGeneration: '+g+'.';
   },expected:'Classic xref row: 20 bytes.\nIn-use object byte offset: 178.\nGeneration: 2.'},
  {id:'pdf-xref-stream-entry-readback',title:'PDF xref stream entry readback',zh:'PDF xref 流单条记录解码',
   desc:'Decode one already decompressed cross-reference stream record using its three /W widths. Applies omitted-field defaults, and does not apply filters or decompress file data.',
   zhDesc:'按三个 /W 宽度解码一条已解压的交叉引用流记录，应用省略字段默认值。不运行过滤器或解压 PDF。',
   evidence:[xref+'#cross-reference-stream-data',spec],
   fields:[f('w','Three /W field widths in bytes','1 4 2'),f('dump','Exactly one decoded record in hex','02 00 00 00 1a 00 03')],
   run({w,dump}){
     const a=width(w),n=a.reduce((s,k)=>s+k,0),b=hex(dump,'Xref entry',n);let p=0;
     const [kind,v,g]=a.map((k,i)=>{
       if(!k)return i===0?1n:0n;
       let y=0n;
       for(let j=0;j<k;j++)y=(y<<8n)|BigInt(b[p++]);
       return y;
     });
     const info=kind===0n?'Free entry: next free object '+v+'; generation '+g+'.':kind===1n?'Uncompressed object: byte offset '+v+'; generation '+g+'.':
       kind===2n?'Compressed object: object stream '+v+'; index '+g+' (zero-based).':'Unrecognized type '+kind+': do not treat fields as a known object entry.';
     return 'Decoded entry length: '+n+' bytes.\n'+info;
   },expected:'Decoded entry length: 7 bytes.\nCompressed object: object stream 26; index 3 (zero-based).'},
  {id:'pdf-xref-stream-decoded-length-review',title:'PDF xref stream decoded length review',zh:'PDF xref 流解码字节长度核对',
   desc:'Use /W and /Index (or its [0 /Size] default) to compute expected decompressed byte length. Checks subsection order and endpoint against /Size, not Filter or Predictor output.',
   zhDesc:'按 /W 和 /Index（或省略时的 [0 /Size]）计算应有的解码字节数。检查子段次序和 /Size 边界，不运行 Filter 或 Predictor。',
   evidence:[xref+'#cross-reference-streams',spec],
   fields:[f('w','Three /W field widths in bytes','1 4 1'),f('size','/Size','50'),f('index','/Index start count pairs; blank uses default','0 3 30 4'),f('measured','Observed decoded stream length','40')],
   run({w,size,index,measured}){
     const unit=BigInt(width(w).reduce((s,k)=>s+k,0)),total=u(size,'/Size'),raw=nums(index,'/Index'),a=raw.length?raw:[0n,total];
     if(total===0n||a.length%2||a.length>2000)throw Error('Use positive /Size and up to 1,000 /Index start/count pairs.');
     let end=0n,count=0n;
     for(let i=0;i<a.length;i+=2){
       const [start,length]=a.slice(i,i+2);
       if(length===0n||start<end||start+length>total)throw Error('/Index pair '+(i/2+1)+' is empty, out of order, overlaps, or exceeds /Size.');
       end=start+length;count+=length;
     }
     const need=unit*count,delta=u(measured,'Observed decoded bytes')-need;
     return 'Covered entries: '+count+' × '+unit+' bytes.\nExpected decoded stream length: '+need+' bytes.\n'+
       (delta===0n?'Observed decoded length matches.':'Observed minus expected: '+delta+' bytes.');
   },expected:'Covered entries: 7 × 6 bytes.\nExpected decoded stream length: 42 bytes.\nObserved minus expected: -2 bytes.'},
  {id:'pdf-object-stream-offset-readback',title:'PDF object stream relative offsets',zh:'PDF 对象流内部偏移核对',
   desc:'Compare /N to the pasted object-number and offset pairs, then translate body-relative offsets by /First. Checks positions inside the decoded stream; does not parse compressed objects.',
   zhDesc:'用 /N 核对对象号和相对偏移对数，再加 /First 换算解码流内位置。不解析压缩对象。',
   evidence:[xref+'#object-streams',spec],
   fields:[f('count','/N object count','3'),f('first','/First decoded byte position','36'),f('length','Decoded stream length','130'),f('pairs','One object number and relative byte offset per line','25 0\n34 18\n90 94','area')],
   run({count,first,length,pairs}){
     const n=u(count,'/N',1500n),a=u(first,'/First'),z=u(length,'Decoded length'),seq=String(pairs??'').trim().split(/\r?\n/);
     if(n===0n||BigInt(seq.length)!==n)throw Error('Supply exactly /N rows and at least one object.');
     if(a===0n||a>=z)throw Error('/First must have header bytes before it and point inside the decoded stream.');
     const seen=new Set(),out=[];let past=-1n,findings=0;
     for(const [i,line] of seq.entries()){
       const p=nums(line,'Object pair');
       if(p.length!==2||p[0]===0n||seen.has(p[0]))throw Error('Provide a distinct positive object number and an offset on every row.');
       const [obj,off]=p;seen.add(obj);
       const pos=a+off,issues=[...(i===0&&off!==0n?['first pair offset is not zero']:[]),...(off<=past?['offset does not increase']:[]),...(pos>=z?['outside decoded stream']:[])];
       if(issues.length)findings++;
       out.push('Object '+obj+' starts at '+pos+(issues.length?' — '+issues.join('; '):'')+'.');past=off;
     }
     return 'Declared objects: '+n+'; decoded bounds findings: '+findings+'.\n'+out.join('\n');
   },expected:'Declared objects: 3; decoded bounds findings: 1.\nObject 25 starts at 36.\nObject 34 starts at 54.\nObject 90 starts at 130 — outside decoded stream.'},
  {id:'pdf-linearization-dictionary-boundary-review',title:'PDF linearization dictionary boundary review',zh:'PDF 线性化字典边界核对',
   desc:'Compare declared /L with the delivered byte length, and check /E, /T and /H hint byte ranges against that file. This is a boundary check, not proof of fast web view or a complete hint-table validator.',
   zhDesc:'比较 /L 与实际字节数，并检查 /E、/T 及 /H 提示区间是否落在文件内。不据此保证快速 Web 视图。',
   evidence:[linear,'https://qpdf.readthedocs.io/en/stable/linearization.html',spec],
   fields:[f('declared','/L declared file length','50000'),f('file','Measured file length','51000'),f('first','/E first-page section end','9700'),f('main','/T main xref reference position','49000'),f('hint','/H offset length, with optional overflow pair','1000 510 50020 1000')],
   run({declared,file,first,main,hint}){
     const l=u(declared,'/L'),n=u(file,'Measured file length'),e=u(first,'/E'),t=u(main,'/T'),a=nums(hint,'/H');
     if(n===0n||![2,4].includes(a.length))throw Error('Use a positive measured file length and two or four /H integers.');
     const rows=[l===n?'Declared file length matches.':'Measured minus /L: '+(n-l)+' bytes.',
       '/E endpoint '+e+(e>0n&&e<=n?' is within the delivered bounds.':' is outside the delivered bounds.'),
       '/T position '+t+(t>0n&&t<n?' is inside the delivered file.':' is not inside the delivered file.')];
     for(let i=0;i<a.length;i+=2){
       const [o,s]=a.slice(i,i+2),end=o+s;
       rows.push('Hint '+(i/2+1)+': ['+o+', '+end+') '+(s>0n&&o>0n&&end<=n?'fits within the file.':'is empty or extends outside the file.'));
     }
     return rows.join('\n');
   },expected:'Measured minus /L: 1000 bytes.\n/E endpoint 9700 is within the delivered bounds.\n/T position 49000 is inside the delivered file.\nHint 1: [1000, 1510) fits within the file.\nHint 2: [50020, 51020) is empty or extends outside the file.'},
  {id:'pdf-prev-xref-chain-review',title:'PDF incremental /Prev chain review',zh:'PDF 增量更新 /Prev 链核对',
   desc:'Walk a copied /Prev chain starting at the latest xref for an ordinary non-linearized revision history. Detects loops, missing supplied links and non-decreasing pointers; does not discover links missing from the input.',
   zhDesc:'从最新版 xref 步进普通非线性化增量更新的 /Prev 链，指出循环、未提供的链接和非后退指针，不在文件中找链接。',
   evidence:[spec,xref+'#cross-reference-streams'],
   fields:[f('latest','Latest xref start offset','15000'),f('links','One current offset and previous offset or end, per line','15000 8600\n8600 2400\n2400 end','area')],
   run({latest,links}){
     const start=u(latest,'Latest offset'),s=String(links??'').trim(),rows=s?s.split(/\r?\n/):[];
     if(!start||!rows.length||rows.length>1200)throw Error('Supply a positive latest offset and 1 to 1,200 link rows.');
     const map=new Map();
     for(const row of rows){
       const p=row.trim().split(/\s+/);
       if(p.length!==2)throw Error('Each row needs current offset then previous offset or end.');
       const here=u(p[0],'Current xref offset'),back=p[1].toLowerCase()==='end'?null:u(p[1],'/Prev offset');
       if(!here||back===0n||map.has(here))throw Error('Use unique nonzero xref starts and end where /Prev is absent.');
       map.set(here,back);
     }
     let p=start,finding='';const seen=new Set();
     while(true){
       if(seen.has(p)){finding='Loop: revisits '+p+'.';break;}
       if(!map.has(p)){finding='Supply the missing link row at '+p+'.';break;}
       seen.add(p);
       const back=map.get(p);
       if(back===null){finding='Reached the supplied chain end.';break;}
       if(seen.has(back)){finding='Loop: revisits '+back+'.';break;}
       if(back>=p){finding='Non-decreasing /Prev from '+p+' to '+back+'.';break;}
       p=back;
     }
     return 'Visited xref offsets: '+([...seen].join(' → ')||'none')+'.\n'+finding;
   },expected:'Visited xref offsets: 15000 → 8600 → 2400.\nReached the supplied chain end.'},
  {id:'pdf-rotated-page-userunit-size',title:'PDF rotated page UserUnit size',zh:'PDF 页面旋转与 UserUnit 成品尺寸',
   desc:'Compute dimensions from one already resolved page box, /Rotate, and /UserUnit. Shows the physical scale and swaps axes for quarter turns; does not resolve inheritance, clipping or rasterize.',
   zhDesc:'用已解析的页面盒、/Rotate 和 /UserUnit 得到实际尺寸；四分之一转置换宽高。不推断继承、裁切或渲染。',
   evidence:[spec,pdfbox+'PDPage.java'],
   fields:[f('box','Four box coordinates left bottom right top','-20 -10 340 242'),f('rotate','Signed /Rotate, a multiple of 90','90'),f('unit','/UserUnit (default 1)','2')],
   labelCrop,
   quickDemos:qpdfRotation,
   normalizeExample(_key,value){return normalizeRotationFixture(value);},
   isFictionalRun(input){return Object.values(qpdfRotation).some(d=>Object.entries(d).every(([key,value])=>normalizeRotationFixture(input[key])===value));},
   run({box,rotate,unit}){
     const a=String(box??'').trim().split(/\s+/);
     if(a.length!==4)throw Error('Provide four resolved box coordinates.');
     const [x,y,r,t]=a.map(v=>decimal(v,'Box coordinate')),k=decimal(rotate,'Rotation'),v=String(unit??'').trim()?decimal(unit,'/UserUnit'):1;
     if(r<=x||t<=y||k%90!==0||v<=0||v>75000)throw Error('Box must have positive width and height, rotation must be a multiple of 90, and UserUnit must be in (0, 75000].');
     const angle=(k%360+360)%360,base=[(r-x)*v,(t-y)*v],display=angle%180?[base[1],base[0]]:base;
     return 'Normalized rotation: '+angle+'°.\nDisplay size: '+display.map(n=>n.toFixed(3)).join(' × ')+' pt.\n'+
       'Display size: '+display.map(n=>(n/72*25.4).toFixed(3)).join(' × ')+' mm (rounded).';
   },expected:'Normalized rotation: 90°.\nDisplay size: 504.000 × 720.000 pt.\nDisplay size: 177.800 × 254.000 mm (rounded).'},
  {id:'pdf-print-crop-media-size-readback',title:'PDF print CropBox vs MediaBox size readback',zh:'PDF 打印裁切尺寸与整页尺寸核对',
   desc:'Read a local PDF page or paste its boxes. Compare physical MediaBox and CropBox with the intended or measured print size without assuming how a renderer printed it.',
   zhDesc:'用一次实测输出的宽高比对旋转后的裁切框与整页框。不根据尺寸武断判断渲染器设置。',
   evidence:[spec,'https://github.com/samvera/hyku/issues/3484','https://github.com/Part-DB/Part-DB-server/discussions/1664#discussioncomment-20170777'],
   fields:[f('media','Resolved MediaBox: left bottom right top',labelMedia),
    f('crop','Resolved CropBox: left bottom right top',labelCrop.box),
    f('rotate','Signed /Rotate, a multiple of 90',labelCrop.rotate),f('unit','/UserUnit (blank for 1)',labelCrop.unit),
    f('observed','Optional intended or measured width and height, in mm','38.1 63.5'),f('tolerance','Maximum difference per axis in mm (blank for 0.01)','0.01')],
   isFictionalRun:({media,crop,rotate,unit,observed,tolerance})=>(media===labelMedia&&crop===labelCrop.box&&rotate==='90'&&(!unit||unit==='1')&&['38.1 63.5','29 46'].includes(observed)&&tolerance==='0.01')||
     (media===crop&&['0 0 175.748031 82.204724','0 0 841.889764 595.275591'].includes(media)&&rotate==='0'&&unit==='1'),
   run:printBoxComparison,
   expected:'MediaBox: 38.100 × 63.500 mm.\nCropBox: 29.000 × 46.000 mm.\nObserved dimensions match MediaBox only within the supplied tolerance.\nA dimensional match does not identify a renderer setting or verify physical printing.'},
  {id:'pdf-header-catalog-version-readback',title:'PDF header and catalog version readback',zh:'PDF 文件头与目录版本核对',
   desc:'Compare a copied PDF version header with a copied optional Catalog /Version. Reports a higher Catalog version under the PDF 1.4+ reader rule, not actual feature compatibility or conformance.',
   zhDesc:'对照 PDF 文件头与可选 Catalog /Version。报告 1.4+ 文件头的更高目录版本；不判断真实的格式功能、兼容性或合规性。',
   evidence:[spec,pdfbox+'PDDocument.java'],
   fields:[f('head','Copied %PDF version header','%PDF-1.5'),f('catalog','Catalog /Version value or blank','/1.7')],
   run({head,catalog}){
     const h=/^%PDF-(1\.[0-7]|2\.0)$/.exec(String(head??'').trim()),s=String(catalog??'').trim(),m=/^\/?(1\.[0-7]|2\.0)$/.exec(s);
     if(!h||s&&!m)throw Error('Use a recognized %PDF header and optional version name, such as /1.7.');
     if(!s)return 'Header declares PDF '+h[1]+'. No Catalog version supplied.';
     const a=h[1],b=m[1],line='Header: '+a+'; Catalog: '+b+'.\n';
     return line+(Number(a)<1.4?'Header is earlier than 1.4; do not rely on a Catalog override for compatibility.':
       Number(b)>Number(a)?'Catalog declares the higher version: PDF '+b+'.':'Catalog does not raise the header version.');
   },expected:'Header: 1.5; Catalog: 1.7.\nCatalog declares the higher version: PDF 1.7.'},
  {id:'pdf-page-tree-count-tieout',title:'PDF page tree immediate child count tie-out',zh:'PDF 页树直接子项计数核对',
   desc:'Reconcile one /Pages node’s /Count with the already observed immediate child types and their own counts. Never count a /Pages branch as one page or verify unseen subtrees.',
   zhDesc:'用已观察到的直接子项类型及子树 /Count 核对一个 /Pages 节点的 /Count。不把分支算作一页，也不检查未提供的子树。',
   evidence:[spec,pdfbox+'PDPageTree.java'],
   fields:[f('count','Parent /Count','11'),f('kids','One Page or Pages count per direct child','Page\nPages 8\nPage\nPage','area')],
   run({count,kids}){
     const n=u(count,'Parent /Count'),s=String(kids??'').trim(),rows=s?s.split(/\r?\n/):[];
     if(rows.length>1500)throw Error('Use up to 1,500 direct children.');
     let leaves=0n,branches=0n,total=0n;
     for(const row of rows){
       const m=/^\/?(Page|Pages)(?:\s+(\d{1,20}))?$/.exec(row.trim());
       if(!m||m[1]==='Page'&&m[2]||m[1]==='Pages'&&!m[2])throw Error('Write Page for a leaf or Pages plus its declared count for a branch.');
       if(m[1]==='Page'){leaves++;total++;}else{branches++;total+=u(m[2],'Child /Count');}
     }
     return 'Direct leaves: '+leaves+'; direct branches: '+branches+'.\nComputed descendant count from supplied children: '+total+'.\n'+
       (total===n?'Matches parent /Count.':'Computed minus parent /Count: '+(total-n)+'.');
   },expected:'Direct leaves: 3; direct branches: 1.\nComputed descendant count from supplied children: 11.\nMatches parent /Count.'},
  {id:'pdf-proof-final-trim-bleed-review',title:'PDF proof-to-final trim and bleed review',zh:'PDF 校样与印刷成品出血对照',
   desc:'Compare one corresponding page in a PDF proof and final export. Read the two files locally or paste pdfinfo text to find trim-size and bleed-margin changes. No upload.',
   zhDesc:'在本机选择两份 PDF，或粘贴 pdfinfo 文本，核对校样和正式印刷成品的单页成品框及四边出血，不上传文件。',
   evidence:['https://helpx.adobe.com/indesign/using/printers-marks-bleeds.html','https://manpages.debian.org/bookworm/poppler-utils/pdfinfo.1.en.html',spec],
   fields:[f('proof','Proof: one page of pdfinfo -box output',proofSample,'area'),f('press','Final: corresponding page of pdfinfo -box output',pressSample,'area'),f('minimum','Uniform final bleed minimum in PDF points (optional)','')],
   offlineInvalid:{key:'proof',value:'TrimBox only'},
   exampleIgnoreFields:['minimum'],
   normalizeExample(key,text){
    try{return proofSignature(text,key);}catch{return text;}
   },
   isFictionalRun({proof,press}){
    try{
      const finalSample=proofSignature(pressSample,'Final');
      return proofSignature(proof,'Proof')===finalSample&&proofSignature(press,'Final')===finalSample;
    }catch{return false;}
   },
   run(input){
    const min=proofMinimum(input.minimum);
    const {rotation,rows,finalBleed}=proofDifference(input);
    const limit='Box readback only. This does not check artwork, press suitability or crop marks.';
    if(rotation)return 'Reported rotations differ: proof '+rotation[0]+'°, final '+rotation[1]+'°. Edge comparison withheld.\n'+limit;
    const threshold=[];
    if(min!==null){
      const misses=proofMinimumRows(finalBleed,min).filter(([, ,shortfall])=>shortfall>0n);
      threshold.push('Final box minimum: '+pointString(min)+' pt; '+misses.length+' of 4 edges below it.');
      for(const [edge,value,shortfall] of misses)threshold.push('Final '+edge+': '+pointString(value)+' pt; '+pointString(shortfall)+' pt short.');
    }
    return ['Box findings: '+rows.length+'. This compares trim size and bleed relative to trim, not page origins.',
      ...rows.map(([name,a,b,delta,issue])=>name.replaceAll('_',' ')+': '+a+' → '+b+' pt (final minus proof: '+delta+' pt)'+(issue==='trim_not_inside_bleed'?'; trim extends outside bleed.':'.')),
      ...threshold,
      limit].join('\n');
   },
   reviewCsv(input){return ['measurement,proof_pt,final_pt,delta_pt,issue',...proofDifference(input).rows.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   detailExportSuffix:'summary',
   detailCsv(input){
    const header='edge,final_pt,minimum_pt,shortfall_pt,status\r\n';
    const min=proofMinimum(input.minimum);
    const {rotation,finalBleed}=proofDifference(input);
    if(rotation)return header+',,,,withheld_rotation_mismatch\r\n';
    if(min===null)return header+',,,,minimum_not_supplied\r\n';
    return header+proofMinimumRows(finalBleed,min).map(([edge,value,shortfall])=>
      [edge,pointString(value),pointString(min),pointString(shortfall),shortfall>0n?'below_minimum':'meets_minimum'].join(',')
    ).join('\r\n')+'\r\n';
   },
   expected:'Box findings: 1. This compares trim size and bleed relative to trim, not page origins.\nbleed top: 9 → 7 pt (final minus proof: -2 pt).\nBox readback only. This does not check artwork, press suitability or crop marks.'},
  {id:'pdf-bound-interior-bleed-preflight',title:'PDF bound interior bleed preflight',zh:'书籍 PDF 内页交替装订边出血预检',
   desc:'Review a single-page-per-leaf interior PDF locally. Set the first inside edge, separate bleed minimums and optional inside maximum. Finds mirrored and rotated edge problems by physical page.',
   zhDesc:'本地核对书籍单页内页 PDF。指定第一页装订边、不同的出血下限与可选内侧上限，按物理页定位镜像与旋转后的边缘问题。',
   evidence:['https://kdp.amazon.com/en_US/help/topic/GVBQ3CMEQW3W2VL6','https://github.com/EddyXorb/fotobuch/pull/129',spec],
   fields:[f('capture','Local PDF box readback',JSON.stringify(boundSample),'area'),f('first','Inside edge of the first physical page','left'),
    f('minimum','Inside, outside, top, bottom minimums','0,3,3,3'),f('insideMax','Inside maximum (optional)','0')],
   exampleIgnoreFields:['first','minimum','insideMax'],
   normalizeExample:(_key,text)=>JSON.stringify(JSON.parse(text)),
   run(input){
    const {findings,unresolved,pages}=pageScan(input,true),affected=new Set(findings.map(row=>row[0])).size;
    return [pages+' physical pages. '+affected+' with findings; '+unresolved+' not checked.',
     ...findings.slice(0,60).map(([n,view,code,value,pdf,role,limit])=>'Page '+n+(view?' / '+view+' ('+role+', PDF '+pdf+')':'')+': '+boundIssues[code]+(value?' ('+value+' pt'+(limit?', limit '+limit+' mm':'')+')':'')+'.'),
     ...(findings.length>60?['Preview shows 60 findings. Download the CSV for all findings.']:[]),
     'Single interior pages only. Does not check artwork, margins or printer acceptance.'].join('\n');
   },
   reviewCsv(input){return ['physical_page,view_edge,issue,signed_clearance_pt,pdf_coordinate_edge,binding_role,limit_mm',...pageScan(input,true).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'4 physical pages. 2 with findings; 1 not checked.\nPage 2 / left (outside, PDF left): below the entered minimum (0 pt, limit 3 mm).\nPage 2 / right (inside, PDF right): above the inside maximum (9 pt, limit 0 mm).\nPage 4: missing explicit TrimBox or BleedBox.\nSingle interior pages only. Does not check artwork, margins or printer acceptance.'},
  {id:'pdf-all-page-bleed-minimum-review',title:'PDF all-page bleed minimum review',zh:'PDF 整份文件出血下限核对',
   desc:'Find local PDF page edges below a printer-supplied bleed minimum. Distinguish nominal bleed from bleed left within the crop and media boxes, or a boundary that clips the trim itself.',
   zhDesc:'本地逐页核对统一出血下限，区分标称出血不足、受页面框限制及裁入成品框；缺页框另列，CSV 不含文件名。',
   evidence:['https://helpx.adobe.com/indesign/using/printers-marks-bleeds.html','https://www.enfocus.com/en/pitstop-pro',spec],
   fields:[f('capture','Local PDF box readback',JSON.stringify(scanSample),'area'),f('minimum','Minimum on all four edges (mm)','3')],
   isFictionalRun({capture}){
    try{
     const pages=JSON.parse(capture).pages;
     if(JSON.stringify(pages)===JSON.stringify(scanSample.pages))return true;
     return pages.length===2&&pages.every((p,i)=>['media','crop','trim','bleed'].every(k=>
       JSON.stringify(p[k])===JSON.stringify(i&&k==='bleed'?['0','0','450','665.75']:scanSample.pages[0][k])));
    }catch{return false;}
   },
   offlineInvalid:{key:'minimum',value:'-1'},
   normalizeExample(key,text){
    try{return key==='capture'?JSON.stringify(JSON.parse(text)):pointString(printedPoint(text));}
    catch{return text;}
   },
   run(input){
    const {findings,pages,unresolved,min}=pageScan(input),affected=new Set(findings.map(row=>row[0])).size;
    return [pages+' physical pages. '+affected+' with findings; '+unresolved+' with unavailable readings. Minimum: '+min+' mm.',
     ...findings.slice(0,60).map(([n,edge,code,value])=>'Page '+n+(edge?' / '+edge:'')+': '+scanIssues[code]+(value?' ('+value+' pt)':'')+'.'),
     ...(findings.length>60?['Preview shows 60 findings. Download the CSV for all findings.']:[]),
     'Edges use PDF coordinates. This is a geometry screen, not print approval.'].join('\n');
   },
   reviewCsv(input){return ['physical_page,pdf_coordinate_edge,issue,signed_clearance_pt',...pageScan(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'4 physical pages. 3 with findings; 1 with unavailable readings. Minimum: 3 mm.\nPage 2 / top: below the entered minimum (7 pt).\nPage 3: missing explicit TrimBox or BleedBox.\nPage 4 / right: bleed extends outside CropBox (-5 pt).\nPage 4 / right: bleed remaining inside MediaBox and CropBox is below the entered minimum (4 pt).\nEdges use PDF coordinates. This is a geometry screen, not print approval.'},
];
})();
