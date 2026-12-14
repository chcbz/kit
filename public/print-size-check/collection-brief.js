'use strict';
(() => {
 const header=['Artwork label','Pixel width','Pixel height','Requested print width','Requested print height','Print unit (in or cm)'];
 const key='kit-print-collection-brief-v1';
 const previewLimit=50,pilotLimit=10;
 const exampleLabels=new Set(['Fern (example)','Jetty (example)','Orbit (example)']);
 const validPixel=n=>Number.isInteger(n)&&n>=1&&n<=1000000;
 function summarize(raw,includeMargins=false) {
  const text=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  if(!text||text.length>16000||text.includes('\0'))throw Error('Use a UTF-8 worksheet no larger than 16,000 characters.');
  // The exact worksheet header chooses the delimiter; commas in data never do.
  const firstLine=text.slice(0,text.indexOf('\n')<0?text.length:text.indexOf('\n'));
  const separator=firstLine.includes('\t')?'\t':';';
  const leadingLine=firstLine.split(separator);
  const delimiter=leadingLine.length===header.length&&header.every((label,i)=>
   leadingLine[i]===label||leadingLine[i]==='"'+label+'"')?separator:',';
  const rows=[];let row=[],cell='',state=0,start=1,line=1;
  const field=()=>{row.push(cell);cell='';state=0;};
  const record=()=>{field();if(row.some(s=>s.trim()))rows.push({row,line:start});row=[];};
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(state===2){
    if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else state=3;}else{cell+=c;if(c==='\n')line++;}
   }else if(c===delimiter)field();
   else if(c==='\n'){record();start=++line;}
   else if(c==='"'&&state===0)state=2;
   else if(state===3||c==='"')throw Error('Malformed CSV quoting near line '+line+'.');
   else{cell+=c;state=1;}
  }
  if(state===2)throw Error('An artwork row contains an unclosed quote.');
  record();
  if(rows[0]?.row.length!==header.length||header.some((x,i)=>rows[0].row[i]!==x))throw Error('Use the headers from the dimensions worksheet.');
  const body=rows.slice(1);
  if(!body.length)throw Error('Add at least one artwork row.');
  if(body.length>previewLimit){
   const error=Error('More than 50 artworks: split the file into worksheets of up to 50 rows for free local checks.');
   error.code='COLLECTION_LIMIT';
   throw error;
  }
  const w=[],h=[],seen=new Set(),units=new Set(),preview=[],lines=[];
  const decimalSize=s=>delimiter!==','?s.replace(',','.'):s;
  const printSize=s=>/^(?:\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})$/.test(s)&&Number(s)>0;
  const thousandths=s=>{const [whole,fraction='']=s.split('.');return Number(whole)*1000+Number(fraction.padEnd(3,'0'));};
  for(const {row:r,line:n} of body){
    const [label,px,py,x,y,unit]=r.map(s=>s.trim());
    if(r.length!==6||!label||seen.has(label)||!/^\d{1,7}$/.test(px)||!/^\d{1,7}$/.test(py)||![+px,+py].every(validPixel))
     throw Error('Line '+n+': use one unique artwork label and two whole pixel dimensions.');
    if(x||y||unit){
     const sizeX=decimalSize(x),sizeY=decimalSize(y);
     if(!printSize(sizeX)||!printSize(sizeY)||!['in','cm'].includes(unit))throw Error('Line '+n+': enter both requested print sizes and in or cm, or leave all three blank.');
     units.add(unit);
     const width=thousandths(sizeX),height=thousandths(sizeY),inch=unit==='cm'?2540:1000;
     // Both dimensions must reach the image PPI target when filling the rectangle.
     // Integer comparisons also avoid treating a nearly matching aspect ratio as exact.
     const across=+px*height,down=+py*width;
     const finding={line:n,sameShape:across===down,
      fillAt300:+px*inch>=width*300&&+py*inch>=height*300};
     if(includeMargins&&!finding.fillAt300){
      const minW=Math.ceil(width*300/inch),minH=Math.ceil(height*300/inch);
      finding.shortfall={minW,minH,missingW:Math.max(0,minW-px),missingH:Math.max(0,minH-py)};
     }
     if(includeMargins&&!finding.sameShape){
      // With centered placement the lost fraction on one axis becomes
      // the blank fraction on the opposite axis when switching to fit.
      const wide=across>down;
      const half=Math.abs(across-down)/(2*Math.max(across,down));
      finding.margins={wide,trimPx:half*(wide?+px:+py),border:half*(wide?height:width)/1000,unit};
     }
     preview.push(finding);
    }
    lines.push(n);seen.add(label);w.push(+px);h.push(+py);
  }
  return {count:body.length,data:body.length<=pilotLimit?{count:body.length,minW:Math.min(...w),maxW:Math.max(...w),minH:Math.min(...h),maxH:Math.max(...h),
   in:units.has('in'),cm:units.has('cm')}:null,exampleRows:[...seen].filter(label=>exampleLabels.has(label)).length,preview,lines};
 }
 function format(d){
  if(!d||!Number.isInteger(d.count)||d.count<1||d.count>pilotLimit||![d.minW,d.maxW,d.minH,d.maxH].every(validPixel)||
     d.minW>d.maxW||d.minH>d.maxH||typeof d.in!=='boolean'||typeof d.cm!=='boolean'||
     d.count===1&&(d.minW!==d.maxW||d.minH!==d.maxH))throw Error('Invalid collection summary.');
  const range=(a,b)=>a===b?String(a):a+'–'+b;
  const units=[d.in?'inches':'',d.cm?'centimetres':''].filter(Boolean);
  return d.count+(d.count===1?' artwork. ':' artworks. ')+
   'Source width: '+range(d.minW,d.maxW)+' px; source height: '+range(d.minH,d.maxH)+' px. '+
   (units.length?'Requested print units: '+units.join(' and ')+'.':'Requested print units not yet specified.');
 }
 function reportCsv({lines,preview}){
  const findings=new Map(preview.map(item=>[item.line,item]));
  const records=lines.map(line=>{
   if(!Number.isSafeInteger(line)||line<2)throw Error('Invalid CSV line.');
   const item=findings.get(line);
   if(!item)return line+',no_size,not_checked';
   return [line,item.sameShape?'exact':'crop_or_borders',item.fillAt300?'meets':'below'].join(',');
  });
  return ['csv_start_line,aspect_ratio,fill_300_ppi',...records].join('\r\n')+'\r\n';
 }
 const api={key,summarize,format,reportCsv};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else globalThis.KitPrintCollectionBrief=api;
})();
