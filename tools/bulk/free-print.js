(() => {
'use strict';
const requireThat=(value,message)=>{if(!value)throw new Error(message)};
const field=(id,label,sample,type='text')=>[id,label,sample,type];
// Compare in tenths of a nanometre; no rounding to thousandths of an inch.
function measure(value,label,stock=false){
  const m=/^((?:\d{1,4}(?:\.\d{1,6})?|\.\d{1,6}))\s*(in|mm|mils?|")?$/i.exec(String(value??'').trim());
  requireThat(m,label+' needs decimal inches or mm'+(stock?' or mils':'')+' (up to six fractional digits).');
  const unit=(m[2]||'in').toLowerCase(),mil=unit.startsWith('mil');
  requireThat(!mil||stock,'Use mils for thickness only.');
  const [whole,part='']=m[1].split('.');
  requireThat(!mil||part.length<=3,'Use up to three decimal places for mils.');
  const micro=Number(whole)*1000000+Number(part.padEnd(6,'0'));
  return mil?micro/1000*254:micro*(unit==='mm'?10:254);
}
function lines(value,label){
  const text=String(value??'').replace(/^\uFEFF/,'');
  const rows=text.split(/\r\n?|\n/).map((s,i)=>[s,i+1]).filter(([s])=>s.trim());
  requireThat(text.length<=80000&&rows.length>0&&rows.length<=1200,label+' needs 1–1,200 nonempty lines (80,000 characters max).');
  return rows;
}
function archivePath(path){
  return !!path&&!path.startsWith('/')&&!/[\\\u0000-\u001f\u007f]/u.test(path)&&
    path.split('/').every(segment=>segment&&segment!=='.'&&segment!=='..');
}
const opf='application/oebps-package+xml';
const rootfileSampleNames=['mimetype','META-INF/container.xml','OEBPS/Book.opf','OEBPS/cover.svg','OEBPS/chapter.xhtml','OEBPS/nav.xhtml'].join('\n');
const rootfileText=path=>'full_path\tmedia_type\n'+path+'\t'+opf;
const rootfileCases={
  rootfileMismatch:{declared:rootfileText('OEBPS/book.opf'),observed:rootfileSampleNames},
  rootfileExact:{declared:rootfileText('OEBPS/Book.opf'),observed:rootfileSampleNames}
};
const rootfileSampleText=value=>String(value??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
const sideHeader='sheet\tside\tleft\tright';
const plan=[sideHeader,'1\tfront\t8\t1','1\tback\t2\t7','2\tfront\t6\t3','2\tback\t4\t5'].join('\n');
const capture=[sideHeader,'2\tfront\t6\t?','1\tback\t2\t7','1\tfront\t1\t8','3\tfront\tblank\tblank'].join('\n');
const sideIssues={missing_side:'Planned side missing from the readback',unexpected_side:'Readback side has no planned counterpart',
  duplicate_readback:'Readback side repeated; no row chosen',mirror_slots:'Left and right labels exchanged',
  unreadable_slot:'Readback label is unreadable',slot_differs:'Readback label differs from plan'};
function parseSides(data, name, expected){
  const table=lines(data,name), [head]=table.shift();
  requireThat(head===sideHeader,name+': use a tab-separated header: sheet, side, left, right.');
  requireThat(table.length>0&&table.length<=500,name+': supply 1–500 side rows.');
  const m=new Map(), sheets=new Map();
  for(const [line,n] of table){
    const parts=line.split('\t'),[sheet,side,left,right]=parts;
    const label=s=>/^[A-Za-z0-9][A-Za-z0-9._-]{0,23}$/.test(s)||(!expected&&s==='?');
    requireThat(parts.length===4&&/^[1-9][0-9]{0,3}$/.test(sheet)&&['front','back'].includes(side)&&label(left)&&label(right),
      name+' line '+n+': use a positive sheet number, front/back and two labels (blank for a known empty slot; ? in readback only).');
    const k=sheet+' '+side,row={n,left,right};
    if(expected&&m.has(k))throw Error(name+' line '+n+': sheet side occurs more than once.');
    if(!m.has(k))m.set(k,[]);
    m.get(k).push(row);
    sheets.set(sheet,(sheets.get(sheet)||0)+1);
  }
  if(expected)requireThat([...sheets.values()].every(count=>count===2),name+': each sheet needs both front and back in the approved plan.');
  return m;
}
function compareSides({expected,observed}){
  const a=parseSides(expected,'Approved plan',true), b=parseSides(observed,'Readback',false), findings=[];
  let matched=0;
  const add=(issue,x,y,slot='side')=>findings.push({issue,x,y,slot});
  for(const k of new Set([...a.keys(),...b.keys()])){
    const [x]=(a.get(k)||[]), ys=b.get(k)||[], [y]=ys;
    if(ys.length>1){for(const row of ys)add('duplicate_readback',x,row);continue;}
    if(!y){add('missing_side',x,y);continue;}
    if(!x){add('unexpected_side',x,y);continue;}
    if(x.left!==x.right&&x.left===y.right&&x.right===y.left){add('mirror_slots',x,y);continue;}
    const before=findings.length;
    for(const slot of ['left','right']){
      if(y[slot]==='?')add('unreadable_slot',x,y,slot);
      else if(y[slot]!==x[slot])add('slot_differs',x,y,slot);
    }
    if(findings.length===before)matched++;
  }
  return {planned:a.size,captured:[...b.values()].reduce((n,v)=>n+v.length,0),matched,findings};
}
const sideTools={
  id:'booklet-imposed-side-slot-readback',title:'Booklet imposed sheet-side label check',zh:'小册拼版正反与左右页标核对',
  desc:'Compare an approved two-up sheet plan with separately read front/back slot labels. Flag swapped slots, missing or duplicate sides, and unreadable labels without guessing from geometry.',
  zhDesc:'将批准的双页拼版清单与实际读到的正反面、左右页标逐项核对，区分换位、缺面、重复和无法读取；不凭版面猜配。',
  evidence:['https://github.com/yarmacimehmetyasar05-alt/pack-preflight/issues/46','https://github.com/momijizukamori/bookbinder-js/issues/129','https://helpx.adobe.com/indesign/desktop/print/print-booklets/impose-documents-for-booklet-printing.html'],
  fields:[field('expected','Approved sheet plan (TSV)',plan,'area'),field('observed','Observed sheet-side labels (TSV)',capture,'area')],
  isFictionalRun({expected,observed}){
    const clean=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
    return clean(expected)===plan && [capture,plan].includes(clean(observed));
  },
  validateTsvFile(key,text){parseSides(text,key==='expected'?'Approved plan':'Readback',key==='expected');},
  holdFailedFileInputs:true,failedFileLabels:{expected:'approved plan',observed:'readback'},
  run(input){
    const {planned,captured,matched,findings}=compareSides(input);
    const pos=(x,y)=>[x?'plan line '+x.n:'',y?'readback line '+y.n:''].filter(Boolean).join(' / ');
    return ['Planned sides: '+planned+'. Readback rows: '+captured+'. Exact side matches: '+matched+'. Findings: '+findings.length+'.',
      ...findings.slice(0,50).map(({issue,x,y,slot})=>sideIssues[issue]+' ('+pos(x,y)+(slot==='side'?'':'; '+slot)+').'),
      ...(findings.length>50?['First 50 findings shown; download the complete report.']:[])].join('\n');
  },
  reviewCsv(input){
    return ['plan_line,readback_line,slot,issue',...compareSides(input).findings.map(({issue,x,y,slot})=>
      [x?.n??'',y?.n??'',slot,issue].join(','))].join('\r\n')+'\r\n';
  },
  expected:'Planned sides: 4. Readback rows: 4. Exact side matches: 1. Findings: 4.\nLeft and right labels exchanged (plan line 2 / readback line 4).\nReadback label is unreadable (plan line 4 / readback line 2; right).\nPlanned side missing from the readback (plan line 5).\nReadback side has no planned counterpart (readback line 5).'
};
globalThis.KitPack=[
  sideTools,
  {id:'usps-postcard-dimension-screen',title:'USPS postcard dimension screen',zh:'美国邮寄明信片尺寸初筛',
    desc:'Screen the length, height, thickness and aspect ratio of one privately printed USPS postcard, not a stamped card or double card. Length is measured parallel to the address as printed. Confirm stock, corners, addressing and postage separately.',
    zhDesc:'核对单张自印明信片的长、高、厚度和长宽比，不适用 USPS 预印邮资卡或双联卡。长度沿地址文字方向，材质、边角及邮资需另核。',
    evidence:['https://pe.usps.com/text/dmm300/201.htm','https://postalpro.usps.com/mailing/mailpiece-design-analyst-mda-customer-service-help-desk'],
    fields:[field('length','Length parallel to address (bare numbers are inches; 6 or 152.4 mm)','7'),field('height','Height (e.g. 4 or 101.6 mm)','5'),field('thickness','Finished thickness (e.g. .008 in, 0.2032 mm or 8 mil)','0.008')],
    run({length,height,thickness}){
      const l=measure(length,'Length'),h=measure(height,'Height'),t=measure(thickness,'Thickness',true);
      const flags=[],large=l>6000000*254||h>4250000*254,minThick=large?9000*254:7000*254;
      if(l<5000000*254||l>9000000*254)flags.push('Length: must be 5–9 in.');
      if(h<3500000*254||h>6000000*254)flags.push('Height: must be 3.5–6 in.');
      if(t<minThick||t>16000*254)flags.push('Thickness: must be '+(large?'0.009':'0.007')+'–0.016 in for these dimensions.');
      if(l*10<h*13||l*2>h*5){
        if(l===5500000*254&&h===4250000*254)flags.push('Aspect ratio: confirm the exception for four identical cards cut from one 11 × 8.5 in sheet.');
        else flags.push('Aspect ratio: length ÷ height must be 1.3–2.5.');
      }
      return flags.join('\n')||'Supplied dimensions meet the screened limits. Other mailing requirements were not checked.';
    },
    expected:'Thickness: must be 0.009–0.016 in for these dimensions.'},
  {id:'epub-rootfile-path-readback',title:'EPUB rootfile path readback',zh:'EPUB 容器根文件路径复核',
    desc:'Compare rootfile full-path and media-type from container.xml to a case-sensitive list of archive entry names. Paste the literal values; this does not parse a ZIP or test EPUB validity.',
    zhDesc:'将 container.xml 的 rootfile 路径和媒体类型，与区分大小写的 ZIP 文件名清单对照。不解包、不验证 EPUB 合规。',
    evidence:['https://www.w3.org/TR/epub-33/','https://github.com/orgs/TriliumNext/discussions/13035'],
    quickDemos:rootfileCases,
    isFictionalRun({declared,observed}){
      return Object.values(rootfileCases).some(s=>rootfileSampleText(declared)===s.declared&&rootfileSampleText(observed)===s.observed);
    },
    fields:[field('declared','Two TAB-separated columns: full_path, media_type','full_path\tmedia_type\nEPUB/book.opf\t'+opf+'\nEPUB/alt.opf\ttext/xml','area'),
      field('observed','Archive file names, one per line (omit directory entries)','META-INF/container.xml\nEPUB/Book.opf\nEPUB/alt.opf','area')],
    run({declared,observed}){
      const rows=lines(declared,'Rootfile list');
      requireThat(rows.shift()[0]==='full_path\tmedia_type'&&rows.length>0,'Provide a full_path TAB media_type header and at least one rootfile.');
      const files=new Set(),folded=new Set(),out=[];
      for(const [name,i] of lines(observed,'Archive file list')){
        requireThat(archivePath(name),'Archive file line '+i+' is not a relative file path.');
        requireThat(!files.has(name),'Duplicate exact archive file path at line '+i+'.');
        files.add(name);folded.add(name.toLowerCase());
      }
      for(const [raw,i] of rows){
        const parts=raw.split('\t'),name=parts[0];
        requireThat(parts.length===2&&archivePath(name),'Invalid rootfile row '+i+'; use a relative path and a TAB.');
        if(parts[1]!==opf)out.push('Rootfile line '+i+': media-type is not '+opf+'.');
        if(!files.has(name))out.push('Rootfile line '+i+': '+(folded.has(name.toLowerCase())?'only a case-insensitive path matched.':'path not in the supplied archive list.'));
      }
      return out.join('\n')||'All supplied rootfile entries matched exact paths and media types. Package contents were not checked.';
    },
    expected:'Rootfile line 2: only a case-insensitive path matched.\nRootfile line 3: media-type is not application/oebps-package+xml.'}
];
})();
