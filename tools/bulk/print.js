{
  'use strict';
  const num=(k,l,v)=>[k,l,String(v),'number'], txt=(k,l,v)=>[k,l,v,'text'], area=(k,l,v)=>[k,l,v,'area'];
  const entry=(id,title,zh,desc,zhDesc,fields,run,expected)=>({id,title,zh,desc,zhDesc,fields,run,expected});
  function val(x,k,lo=0,hi=1e7,integer=false) {
    const s=String(x[k]??'').trim(), n=Number(s);
    if(!s||!Number.isFinite(n)||n<lo||n>hi||(integer&&!Number.isSafeInteger(n)))throw Error(k+': enter '+(integer?'a whole number':'a number')+' from '+lo+' to '+hi+'.');
    return n;
  }
  const pos=(x,k)=>val(x,k,0.000001), qty=(x,k,max=1000000)=>val(x,k,1,max,true), count=(x,k,max=1000000)=>val(x,k,0,max,true);
  const fmt=(v,d=2)=>Number(v.toFixed(d)).toString();
  const massNumber=v=>v<0.001?Number(v.toPrecision(3)).toString():fmt(v,3);
  function paperMass(x){
    // Each dimension and GSM has a 10^12 scale. Convert mm² to m² once.
    const scale=10n**12n,gram=scale**3n*1000000n;
    const dimension=k=>{
      pos(x,k);
      const value=fixedDecimal(x,k,k==='gsm'?'g/m²':'mm',12);
      need(value>=scale/1000000n&&value<=scale*10000000n,k+': outside the supported range.');
      return value;
    };
    const sheet=dimension('w')*dimension('h')*dimension('gsm');
    const sheets=BigInt(qty(x,'sheets'));
    need(fixedDecimal(x,'sheets','count',12)===sheets*scale,'sheets: enter a whole number.');
    const total=sheet*sheets;
    function display(value,unit){
      if(value*1000n<unit)return massNumber(Number(value)/Number(unit));
      const milli=(value*1000n+unit/2n)/unit;
      const frac=String(milli%1000n).padStart(3,'0').replace(/0+$/,'');
      return String(milli/1000n)+(frac?'.'+frac:'');
    }
    const kg=total>=gram*1000n;
    const net=display(total,kg?gram*1000n:gram);
    return 'One sheet: '+display(sheet,gram)+' g\nNet run: '+net+(kg?' kg':' g')+
      (!kg&&net==='1000'?' (rounded up; below 1 kg before rounding)':'');
  }
  function paperGsmCheck(x){
    const scale=1000000000000n;
    const positive=(k,label)=>{pos(x,k);return fixedDecimal(x,k,label,12);};
    const gross=positive('mass','gram'),w=positive('w','millimetre'),h=positive('h','millimetre');
    const tareInput={tare:String(x.tare??'').trim()||'0'};
    val(tareInput,'tare');
    const tare=fixedDecimal(tareInput,'tare','gram',12),sampleMass=gross-tare;
    need(sampleMass>0n,'Tray tare must be smaller than the combined mass.');
    const label=positive('label','g/m²'),tol=val(x,'tol',0,100),limit=fixedDecimal(x,'tol','percentage',12);
    const pieces=qty(x,'n'),area=w*h*BigInt(pieces),measured=sampleMass*scale*1000000n,denominator=area*label;
    const signed=measured*scale-denominator,abs=signed<0n?-signed:signed;
    const left=abs*100n*scale,right=limit*denominator;
    const actual=Number(measured)/Number(area),diff=Number(signed)*100/Number(denominator);
    const precisionNote=left!==right&&Number(fmt(Math.abs(diff),2))===tol
      ?'\nThe displayed difference is rounded; the unrounded difference is '+(left>right?'above':'below')+' the limit.':'';
    const exact=v=>{
      const fraction=String(v%scale).padStart(12,'0').replace(/0+$/,'');
      return String(v/scale)+(fraction?'.'+fraction:'');
    };
    const decision='Measured: '+fmt(actual,2)+' g/m²\nDifference from label: '+fmt(diff,2)+'%\nResult: '+(left<=right?'within tolerance':'outside tolerance')+precisionNote;
    const netNote=tare?'\nNet sample mass after tare: '+exact(sampleMass)+' g.':'';
    const report=[
      'Cut piece size: '+exact(w)+' × '+exact(h)+' mm',
      'Sample pieces: '+pieces,
      'Scale reading: '+exact(gross)+' g',
      'Tray deducted: '+exact(tare)+' g',
      'Net sample mass: '+exact(sampleMass)+' g',
      'Labelled GSM: '+exact(label)+' g/m²',
      'Allowed absolute difference: '+exact(limit)+'%',
      '',
      decision,
      '',
      'Lot or delivery reference: ____________________',
      'Checked by / date: ____________________',
      'Follow-up notes: ____________________',
      '',
      'Sample review only. Does not certify or accept the delivery.'
    ].join('\n');
    return {text:decision+netNote,report,sampleKey:[w,h,pieces,sampleMass].join(':')};
  }
  const paperGsm=x=>paperGsmCheck(x).text;
  function turntableViews(x){
    const views=val(x,'views',2,180,true),fps=val(x,'fps',0.1,240);
    return {views,fps,angles:Array.from({length:views},(_,i)=>i*360/views)};
  }
  function galleryWindow(x){
    const scale=10n**12n,files=BigInt(qty(x,'files'));
    pos(x,'size');pos(x,'speed');val(x,'overhead');
    const size=fixedDecimal(x,'size','MB',12),rate=fixedDecimal(x,'speed','Mb/s',12);
    const setup=fixedDecimal(x,'overhead','seconds',12),payload=files*size;
    const divisor=rate*scale,total=payload*8n*scale+files*setup*rate;
    const seconds=(total+divisor-1n)/divisor;
    const mb=Number(payload)/Number(scale);
    return 'Payload: '+(mb<0.01?massNumber(mb):fmt(mb))+' MB\nEstimated window: '+seconds/60n+' min '+seconds%60n+' s';
  }
  function lines(x,k,limit=200){const raw=String(x[k]??'');if(raw.length>24000)throw Error('Text is too long.');const a=raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);if(!a.length||a.length>limit)throw Error(k+': enter 1–'+limit+' non-empty lines.');return a;}
  function nums(s,k){const v=s.trim().split(/[,\s]+/);if(!v.length||v.some(t=>t===''||!Number.isFinite(Number(t))))throw Error(k+': enter numbers separated by commas or spaces.');return v.map(Number);}
  function oneOf(x,k,choices){const v=String(x[k]??'').trim().toLowerCase();if(!choices.includes(v))throw Error(k+': use '+choices.join(' or ')+'.');return v;}
  function need(ok,msg){if(!ok)throw Error(msg);}
  function rollFoldPlan(x){
    const width=sheetMicros(x,'width',true),reduction=sheetMicros(x,'tuck');
    const side=oneOf({side:String(x.side??'').trim()||'right'},'side',['left','right']);
    const inner=width-2n*reduction,main=width+reduction;
    need(inner>0n,'Tuck reduction leaves no inner panel.');
    return {side,panels:side==='left'?[inner,main,main]:[main,main,inner],
      scores:side==='left'?[inner,inner+main]:[main,2n*main]};
  }
  const foldDisplay=n=>n<3n?'<0.000001':formatMillionths((n+1n)/3n);
  function fixedDecimal(x,k,label,places=6){
    const raw=String(x[k]??'').trim(),m=/^\+?(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(raw);
    need(m&&(m[1]||m[2])&&raw.length<=40,k+': enter a decimal '+label+' value.');
    const frac=m[2]||'',digits=(m[1]+frac).replace(/^0+/,'');
    if(!digits)return 0n;
    const shift=places+Number(m[3]||0)-frac.length;
    const precision=k+': use a supported '+label+' value with up to '+(places===6?'six':'twelve')+' decimal places.';
    need(Number.isSafeInteger(shift)&&shift>=-digits.length&&shift<=places+7,precision);
    const count=BigInt(digits);
    const scale=10n**BigInt(Math.abs(shift));
    need(shift>=0||count%scale===0n,precision);
    return shift>=0?count*scale:count/scale;
  }
  const decimalMillionths=(x,k,label)=>fixedDecimal(x,k,label);
  function sheetMicros(x,k,positive=false){
    const result=decimalMillionths(x,k,'millimetre');
    if(positive)need(result>0n,k+': enter a positive dimension.');
    need(result<=10000000000000n&&(!positive||result>0n),k+': dimensions must be within 0 to 10,000,000 mm.');
    return result;
  }
  function formatMillionths(v){
    const a=v<0n?-v:v,fraction=String(a%1000000n).padStart(6,'0').replace(/0+$/,'');
    return (v<0n?'-':'')+(a/1000000n)+(fraction?'.'+fraction:'');
  }
  function halfMatDimension(micros){
    const tenthsOfMicros=micros*5n;
    const fraction=String(tenthsOfMicros%10000000n).padStart(7,'0').replace(/0+$/,'');
    return String(tenthsOfMicros/10000000n)+(fraction?'.'+fraction:'');
  }
  function tubeDimensions(x){
    const axis=(tube,roll,padding)=>{
      const inside=sheetMicros(x,tube,true),bare=sheetMicros(x,roll,true),layer=sheetMicros(x,padding);
      const required=bare+2n*layer,clearance=inside-required;
      return {clearance,values:[bare,layer,required,inside,clearance].map(formatMillionths).concat(
        clearance<0n?'short':clearance===0n?'zero_clearance':'positive')};
    };
    return [axis('depth','roll','pad'),axis('bore','dia','wrap')];
  }
  function galleryRowPlan(x){
    const raw=String(x.widths??'').trim();
    const parts=raw.includes(',')?raw.split(',').map(v=>v.trim()):raw.split(/\s+/);
    const missing=parts.indexOf('');
    need(missing<0,'Frame '+(missing+1)+' is missing a width. Enter a width for every position.');
    need(parts.length>=2&&parts.length<=50,'Use 2–50 positive frame widths.');
    const widths=parts.map((v,i)=>{
      const label='Frame '+(i+1)+' width';
      need(!/\s/.test(v),label+': enter one number; separate frame widths with commas.');
      return sheetMicros({[label]:v},label,true);
    });
    const wall=sheetMicros(x,'wall',true),edge=sheetMicros(x,'edge');
    const end=String(x.rightMargin??'').trim()===''?edge:sheetMicros({'Right margin':x.rightMargin},'Right margin');
    const free=wall-edge-end-widths.reduce((a,b)=>a+b,0n),div=BigInt(widths.length-1);
    need(free>=0n,'Frames exceed available wall length.');
    const rounded=(a,b)=>formatMillionths((2n*a+b)/(2n*b));
    let at=edge*div;
    const frames=widths.map((width,i)=>{
      const left=at,right=left+width*div;
      at=right+free;
      return [i+1,formatMillionths(width),rounded(left,div),rounded(left+right,2n*div),rounded(right,div),''];
    });
    return {gap:rounded(free,div),frames};
  }
  const inkScale=1000000000000n;
  function inkRows(x){
    const cap=fixedDecimal(x,'cap','percentage',12);
    need(cap>=inkScale&&cap<=400n*inkScale,'cap: enter a percentage from 1 to 400.');
    return lines(x,'swatches',100).map((line,i)=>{
      const [name,...raw]=line.split(',').map(s=>s.trim());
      const label='Swatch row '+(i+1);
      need(name&&raw.length===4&&raw.every(n=>/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(n)),
        'Swatch row '+(i+1)+': enter a name and four percentages (0–100). Use a dot for decimals.');
      const values=raw.map((input,j)=>{
        const channel=label+' ('+'CMYK'[j]+')', value=fixedDecimal({[channel]:input},channel,'percentage',12);
        need(value<=100n*inkScale,channel+': enter a percentage from 0 to 100.');
        return value;
      });
      const sum=values.reduce((a,b)=>a+b,0n);
      return {row:i+1,name,values,sum,cap,over:sum>cap?sum-cap:0n};
    });
  }
  const inkNumber=value=>{
    const fraction=String(value%inkScale).padStart(12,'0').replace(/0+$/,'');
    return String(value/inkScale)+(fraction?'.'+fraction:'');
  };
  const inkSwatches=entry('cmyk-coverage-audit','CMYK ink coverage audit','CMYK 色样总墨量筛查','Each swatch: name, C, M, Y, K percentages. Flag channel sums above the limit supplied by your printer; no ICC, spot inks or overprint analysis.','每行写色样名和 CMYK 四通道百分数，按印厂给定上限标出超量；不模拟 ICC、专色与叠印。',
    [area('swatches','One swatch per line: name,C,M,Y,K','Deep black,75,65,65,100\nNavy,90,70,10,20'),num('cap','Printer TAC limit (%)',300)],
    x=>inkRows(x).map(r=>r.name+': '+inkNumber(r.sum)+'% — '+(r.over?'over by '+inkNumber(r.over)+' points':'within limit')).join('\n'),
    'Deep black: 305% — over by 5 points\nNavy: 190% — within limit');
  inkSwatches.reviewCsv=x=>{
    const quote=value=>{
      const text=String(value);
      return '"'+(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(text)?"'"+text:text).replace(/"/g,'""')+'"';
    };
    const rows=inkRows(x).filter(r=>r.over);
    return '\uFEFF'+[['swatch_row','name','cyan_percent','magenta_percent','yellow_percent','black_percent','total_percent','limit_percent','over_by_points'],
      ...rows.map(r=>[r.row,r.name,...[...r.values,r.sum,r.cap,r.over].map(inkNumber)])].map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';
  };
  function sheetPlan(x){
    const width=sheetMicros(x,'sheetW',true),height=sheetMicros(x,'sheetH',true),margin=sheetMicros(x,'margin');
    const w=width-2n*margin,h=height-2n*margin,gap=sheetMicros(x,'gap');
    const a=sheetMicros(x,'itemW',true),b=sheetMicros(x,'itemH',true);
    need(w>0n&&h>0n,'Margins leave no printable area.');
    const raw=String(x.pieces??'').trim();
    need(!raw||(/^\d{1,12}$/.test(raw)&&BigInt(raw)>0n),'Order quantity: use a positive whole number of up to 12 digits.');
    const order=raw?BigInt(raw):0n;
    function layout(label,itemW,itemH){
      const cols=(w+gap)/(itemW+gap),rows=(h+gap)/(itemH+gap);
      return {label,itemW,itemH,cols,rows,total:cols*rows};
    }
    const upright=layout('Upright',a,b),rotated=layout('Rotated',b,a);
    const preferred=rotated.total>upright.total?rotated:upright;
    const lines=[upright,rotated].map(r=>r.label+': '+r.cols+' × '+r.rows+' = '+r.total);
    lines.push('Best uniform yield: '+preferred.total+' per sheet');
    if(order){
      lines.push('Order: '+order+' pieces, before setup and spoilage.');
      for(const {label,total} of [upright,rotated]){
        if(!total){lines.push(label+': no fit.');continue;}
        const sheets=(order+total-1n)/total,unused=sheets*total-order;
        lines.push(label+': '+sheets+(sheets===1n?' sheet':' sheets')+'; last sheet uses '+(total-unused)+' of '+total+'; unused positions: '+unused+'.');
      }
    }
    return {width,height,margin,gap,preferred,order,text:lines.join('\n')};
  }
  globalThis.KitPack = [
    entry('asymmetric-bleed-artboard','Asymmetric bleed artboard','四边出血画板','Enter trim size and four bleed allowances in mm. Both trim corners use artboard coordinates: X from the left, Y from the top. No crop marks or safe zone.','输入成品尺寸及四边出血毫米数，得到画板和裁切框左上、右下位置；X 从画板左边向右，Y 从上边向下。不含裁切标记或安全区。',
      [num('w','Trim width (mm)',210),num('h','Trim height (mm)',297),num('left','Left bleed (mm)',3),num('right','Right bleed (mm)',5),num('top','Top bleed (mm)',4),num('bottom','Bottom bleed (mm)',3)],x=>{
      const w=sheetMicros(x,'w',true),h=sheetMicros(x,'h',true),l=sheetMicros(x,'left'),r=sheetMicros(x,'right'),t=sheetMicros(x,'top'),b=sheetMicros(x,'bottom');
      const d=formatMillionths;
      return 'Artboard: '+d(w+l+r)+' × '+d(h+t+b)+' mm\nTrim origin from artboard top left: ('+d(l)+', '+d(t)+') mm\nBottom-right trim corner (X from left, Y from top): ('+d(l+w)+', '+d(t+h)+') mm';
    },'Artboard: 218 × 304 mm\nTrim origin from artboard top left: (3, 4) mm\nBottom-right trim corner (X from left, Y from top): (213, 301) mm'),
    entry('rectangular-sheet-imposition','Cut-sheet layout comparison','矩形单张纸拼版','Compare upright vs 90° sheet layouts using finished item footprint, trim gutters and edge margin (mm). One orientation per sheet, no mixed nesting.','按单件占位、间隙及边距比较正放和旋转后的拼版数；不混排，出血须已计入占位。',
      [num('sheetW','Sheet width (mm)',450),num('sheetH','Sheet height (mm)',320),num('itemW','Item width including bleed (mm)',95),num('itemH','Item height including bleed (mm)',60),num('gap','Gutter (mm)',3),num('margin','Margin on each edge (mm)',10),txt('pieces','Order quantity in pieces (optional)','')],x=>sheetPlan(x).text,'Upright: 4 × 4 = 16\nRotated: 6 × 3 = 18\nBest uniform yield: 18 per sheet'),
    entry('label-pitch-drift','Label registration drift','标签累积偏差校正','Enter signed offsets at first/last label centres (mm) and current pitch. Positive means printed too far down. For linear drift only; verify a test sheet.','用首末标签中心的上下偏差估计节距和首标修正；只适用于线性漂移，须打样复查。',
      [num('labels','Labels measured, inclusive',11),num('pitch','Current centre-to-centre pitch (mm)',32),num('first','First printed offset (mm, + down)',0.4),num('last','Last printed offset (mm, + down)',2.4)],x=>{
      const n=val(x,'labels',2,10000,true),p=pos(x,'pitch'),f=val(x,'first',-1000,1000),l=val(x,'last',-1000,1000),d=(l-f)/(n-1);
      need(p>d,'Corrected pitch would be non-positive; recheck measurements.');
      const display=v=>v!==0&&Math.abs(v)<0.000001?Number(v.toPrecision(3)).toString():fmt(v,6);
      const suggested=p-d;
      const belowResolution=d!==0&&display(suggested)===display(p);
      return 'First-label shift: '+display(-f)+' mm\nPitch correction: '+display(-d)+' mm per interval\nTest pitch: '+display(suggested)+' mm'
        +(belowResolution?'\nTest pitch appears unchanged at the displayed precision; the calculated correction is not zero.':'');
    },'First-label shift: -0.4 mm\nPitch correction: -0.2 mm per interval\nTest pitch: 31.8 mm'),
    entry('paper-roll-length','Paper web remaining on roll','卷纸剩余长度','Estimate usable web length in metres from current roll diameter, core OUTER diameter, effective wound thickness (mm) and unusable leader. Tight, uniform wind assumed.','由现存外径、纸芯外径、实测卷绕厚度与不可用引纸估算可用米数；假定紧密均匀。',
      [num('outer','Current outer diameter (mm)',160),num('core','Core outside diameter (mm)',80),num('caliper','Wound thickness (mm)',0.2),num('leader','Unusable leader (m)',2),num('required','Run requirement in metres, including planned waste (optional)','')],x=>{
      const o=pos(x,'outer'),c=pos(x,'core'),t=pos(x,'caliper'),l=val(x,'leader');
      need(o>=c,'Roll diameter cannot be smaller than the core.');
      const m=Math.PI*(o-c)*(o+c)/(4*t*1000), usable=Math.max(0,m-l);
      const show=v=>v>0&&v<0.05?'<0.05 m':v.toFixed(1)+' m';
      const report='Estimated total web: '+show(m)+'\nEstimated usable: '+show(usable);
      if(!String(x.required??'').trim())return report;
      const gap=usable-pos(x,'required');
      return report+'\nRun comparison: '+(gap<0?'short by '+show(-gap):gap>0?'surplus '+show(gap):'at the estimated limit');
    },'Estimated total web: 75.4 m\nEstimated usable: 73.4 m'),
    entry('saddle-stitch-page-budget','Saddle-stitch page budget','骑马钉页数预算','Use interior page count plus separately entered cover pages. Calculate blanks to a multiple of four and folded sheets for a self-cover booklet.','合并内页与另列的封页，计算自封面骑马钉补白及每本折页数；不含厚度补偿。',
      [num('inside','Interior pages (sides)',25),num('covers','Cover pages (0 or 4)',4)],x=>{const n=qty(x,'inside'),c=count(x,'covers',4);need(c===0||c===4,'Cover pages must be 0 or 4.');const t=n+c,p=Math.ceil(t/4)*4;return 'Planned sides: '+t+'\nBlank sides to add: '+(p-t)+'\nImposed pages: '+p+'; folded sheets per copy: '+p/4;},
    'Planned sides: 29\nBlank sides to add: 3\nImposed pages: 32; folded sheets per copy: 8'),
    entry('booklet-sheet-pairs','Booklet press-sheet page pairs','小册分张配页','For one left-bound, single-signature saddle-stitched booklet, check a sheet or export the full outside-to-center proof list. Page positions only, not printer flip settings.','按由外向内的张号核对左翻单帖骑马钉配页，或导出全册打样清单；不代替设备翻转设置。',
      [num('pages','Padded page count (multiple of 4)',16),num('sheet','Sheet from outside (1-based); enter 0 for a full proof list, up to 256 padded pages',2)],x=>{
      const p=qty(x,'pages'),i=count(x,'sheet');need(p%4===0&&i<=p/4,'Use a multiple of four pages and an in-range sheet number.');
      if(i===0){
        need(p<=256,'Full proof lists support up to 256 padded pages. Enter one sheet number for a larger job.');
        const rows=['Booklet proof list: '+p+' padded page positions on '+p/4+' nested sheet(s).',
          'Left-bound single signature. Sheets ordered outermost to innermost; left/right as viewed on each face.',
          'Sheet\tOutside left\tOutside right\tInside left\tInside right'];
        for(let n=1;n<=p/4;n++){const low=2*n-1,high=p-low+1;rows.push([n,high,low,low+1,high-1].join('\t'));}
        rows.push('Positions include any planned blanks; check against the padded PDF. Fold a numbered proof to confirm orientation. Not printer feed order, duplex flip settings, or creep compensation.');
        return rows.join('\n');
      }
      const a=2*i-1,b=p-a+1;return 'Outside face (left | right): '+b+' | '+a+'\nInside face (left | right): '+(a+1)+' | '+(b-1);},
    'Outside face (left | right): 14 | 3\nInside face (left | right): 4 | 13'),
    (()=>{
      const tool=entry('perfect-bind-cover-spine','Perfect-bound cover spread','胶装封面书脊与展开宽','Estimate spine and fold positions at trim. With a binder-specified spine, separately compare your exported cover width with the spread plus outer bleed. No flaps, glue or round-back allowance.','估算书脊及裁切折线；有装订厂指定书脊时，可另核对封面 PDF 展开宽与左右出血之和。不含勒口、胶层或圆脊余量。',
      [num('pages','Text pages (even)',160),num('caliper','One sheet caliper (mm)',0.105),num('coverW','Trim width per cover panel (mm)',148),
        num('binder','Binder-specified spine width (mm, optional)',''),
        num('outerBleed','Total left and right outer bleed (mm)',''),
        num('pdfWidth','Exported full PDF page width (mm)','')],x=>{
        const supplied=String(x.binder??'').trim()!=='';
        const hasPages=String(x.pages??'').trim()!=='',hasCaliper=String(x.caliper??'').trim()!=='';
        need(supplied||hasPages&&hasCaliper,'Enter a binder-specified spine or both text pages and sheet caliper.');
        need(hasPages||!hasCaliper,'Enter text pages to use the sheet caliper, or leave both blank.');
        const p=hasPages?qty(x,'pages'):null,w=sheetMicros(x,'coverW',true);
        if(hasPages)need(p%2===0,'Text pages must be even.');
        const estimate=hasCaliper?BigInt(p/2)*sheetMicros(x,'caliper',true):null,d=formatMillionths;
        const spine=supplied?sheetMicros(x,'binder',true):estimate;
        const trim=2n*w+spine;
        const lines=[estimate===null?'No caliper estimate.':'Estimated spine: '+d(estimate)+' mm'];
        if(supplied){
          lines.push('Spine used (binder input): '+d(spine)+' mm');
          if(estimate!==null)lines.push('Binder input minus estimate: '+(spine>estimate?'+':'')+d(spine-estimate)+' mm');
        }
        const base=lines.join('\n')+'\nSpine folds from left: '+d(w)+' and '+d(w+spine)+' mm\nTrimmed spread width: '+d(trim)+' mm';
        const hasBleed=String(x.outerBleed??'').trim()!=='',hasPdf=String(x.pdfWidth??'').trim()!=='';
        if(!hasBleed&&!hasPdf)return base;
        need(supplied,'Enter the binder-specified spine before comparing an exported PDF width.');
        need(hasBleed&&hasPdf,'Enter both outer bleed total and exported full PDF page width, or leave both blank.');
        const bleed=sheetMicros(x,'outerBleed'),pdf=sheetMicros(x,'pdfWidth',true);
        const target=trim+bleed,diff=pdf-target;
        return [base,'Outer bleed total entered: '+d(bleed)+' mm',
          'Target full width from entered dimensions: '+d(target)+' mm','Exported width entered: '+d(pdf)+' mm',
          'Width comparison: '+(diff===0n?'exact match at entered precision':diff<0n?'short by '+d(-diff)+' mm':'wide by '+d(diff)+' mm')+'.',
          'Width only. Confirm actual PDF boxes, height, bleed placement and the printer template separately.'].join('\n');
      },
      'Estimated spine: 8.4 mm\nSpine folds from left: 148 and 156.4 mm\nTrimmed spread width: 304.4 mm');
      tool.normalizeExample=(key,value)=>{
        if(value==='')return '';
        try{return key==='pages'?String(qty({pages:value},key)):sheetMicros({[key]:value},key,key!=='outerBleed').toString();}
        catch{return 'invalid:'+String(value);}
      };
      const wrap={pages:'',caliper:'',coverW:'152.4',binder:'11.2',outerBleed:'6.35',pdfWidth:'321.15'};
      tool.quickDemos={oldWrap:wrap,revisedWrap:{...wrap,pdfWidth:'322.35'}};
      tool.isFictionalRun=x=>{
        if(Object.values(tool.quickDemos).some(d=>Object.entries(d).every(([k,v])=>
          tool.normalizeExample(k,String(x[k]??''))===tool.normalizeExample(k,v))))return true;
        const fixture={pages:'24',caliper:'0.0815',coverW:'148',binder:'1.2',outerBleed:'6.35'};
        try{return Object.entries(fixture).every(([key,v])=>tool.normalizeExample(key,String(x[key]??''))===tool.normalizeExample(key,v))&&
          ['297.2','303.55'].some(v=>tool.normalizeExample('pdfWidth',String(x.pdfWidth??''))===tool.normalizeExample('pdfWidth',v));}
        catch{return false;}
      };
      tool.binderReviewText=(x,fictional=false)=>{
        const result=tool.run(x), hasBinder=String(x.binder??'').trim()!=='';
        return [(fictional?'FICTIONAL EXAMPLE — ':'')+'Perfect-bound cover spread · binder review',
          '', String(x.pages??'').trim()?'Text pages: '+qty(x,'pages')+' (excludes the cover)':'Text pages: not supplied',
          String(x.caliper??'').trim()?'Measured sheet caliper: '+formatMillionths(sheetMicros(x,'caliper',true))+' mm per sheet':'Measured sheet caliper: not supplied',
          'Trim width per cover panel: '+formatMillionths(sheetMicros(x,'coverW',true))+' mm',
          'Width basis: '+(hasBinder?'Binder width entered by operator (not verified here)':'Caliper estimate only; awaiting binder width'),
          '',result,'', 'Fold positions are measured from the left trim edge.',
          'Binder to confirm: stock, final spine width, hinge/score positions, bleed and any allowances.',
          'Binder / stock / revision:', 'Confirmed changes / date:',
          'Status: FOR REVIEW — not a print-ready cover template.'
        ].join('\n')+'\n';
      };
      return tool;
    })(),
    (()=>{
      const tool=entry('roll-fold-score-positions','Roll-fold panel score positions','包心三折折线','Calculate two equal main panels and the tuck panel on either edge. Use total trim width and binder-specified tuck reduction in mm.','内折面可选左端或右端，计算三面宽度及由左起的两条折线。使用装订方确认的缩窄量。',
        [num('width','Flat trimmed width (mm)',297),num('tuck','Tuck reduction vs one main panel (mm)',3),
         txt('side','Tuck edge on the viewed side (left or right; blank uses right)','right')],x=>{
          const {side,panels,scores}=rollFoldPlan(x);
          const note=panels.some(n=>n%3n)?'\nValues are rounded for display; panel widths may not add up exactly.':'';
          const labels=side==='left'?'Left tuck / middle / right: ':'Left / middle / tuck: ';
          return labels+panels.map(foldDisplay).join(' / ')+' mm\nScore from left: '+
            scores.map(n=>foldDisplay(n)+' mm').join(' and ')+note;
        },'Left / middle / tuck: 100 / 100 / 97 mm\nScore from left: 100 mm and 200 mm');
      tool.reviewCsv=x=>{
        const {side,scores}=rollFoldPlan(x);
        return ['score,tuck_edge,position_from_left_mm,display_precision,verified_position_mm,notes',
          ...scores.map((n,i)=>[i+1,side,foldDisplay(n),n<3n?'below_display_step':n%3n?'rounded':'exact','',''].join(','))].join('\r\n')+'\r\n';
      };
      return tool;
    })(),
    entry('grain-fold-orientation','Paper grain and fold check','纸纹与折线方向核对','State which sheet axis follows grain and which dimension will be halved. Checks if the crease runs with the grain; not a cracking prediction.','指定纸纹轴和要折半的尺寸，判断折痕是否顺纹；不预测实际爆边。',
      [txt('grain','Grain axis: width or height','height'),txt('halve','Dimension halved: width or height','width')],x=>{const g=oneOf(x,'grain',['width','height']),h=oneOf(x,'halve',['width','height']);const crease=h==='width'?'height':'width';return 'Crease runs along sheet '+crease+'.\nOrientation: '+(crease===g?'with the grain':'across the grain')+'.';},'Crease runs along sheet height.\nOrientation: with the grain.'),
    entry('weighted-mat-borders','Bottom-weighted mat borders','卡纸下加重边距','Use mat outside size, actual cut window and extra bottom border vs top. Gives four visible borders; ignores bevel thickness.','输入卡纸外框、窗口及底边比顶边多出的宽度，计算四边距；不含斜切厚度。',
      [num('outerW','Outer mat width (mm)',400),num('outerH','Outer mat height (mm)',500),num('windowW','Cut window width (mm)',280),num('windowH','Cut window height (mm)',380),num('extra','Extra bottom vs top (mm)',12)],x=>{
        const {side,top,bottom}=matLayout(x);
        return 'Left / right: '+side+' / '+side+' mm\nTop / bottom: '+top+' / '+bottom+' mm';
      },'Left / right: 60 / 60 mm\nTop / bottom: 54 / 66 mm'),
    entry('moulding-stock-cutlist','Four-rail moulding stock count','四根框条原材数','From long-point rail lengths, usable stick length and per-rail waste, find minimum sticks for one frame. No offcut joins; include your measured mitre/end-trim loss.','对一个画框四根长尖端框条穷举原材数；填写每根所需的斜切及锯损余量，不拼接。',
      [num('long','One long rail, long point (mm)',800),num('short','One short rail, long point (mm)',600),num('stick','Usable stock stick (mm)',1800),num('loss','Waste allowance per rail (mm)',3)],x=>{const a=pos(x,'long'),b=pos(x,'short'),bar=pos(x,'stick'),k=val(x,'loss');need(a>=b&&a+k<=bar,'Long rail must be the longer length and fit a stick with its waste.');const lens=[a+k,a+k,b+k,b+k];let best=4;
      function place(i,bins){if(i===4){best=Math.min(best,bins.length);return;}for(let j=0;j<bins.length;j++)if(bins[j]+lens[i]<=bar+1e-8){bins[j]+=lens[i];place(i+1,bins);bins[j]-=lens[i];}place(i+1,[...bins,lens[i]]);}
      place(0,[]);return 'Cut 2 × '+fmt(a)+' mm and 2 × '+fmt(b)+' mm.\nMinimum stock sticks: '+best+'\nUnused after allowances: '+fmt(Math.max(0,best*bar-2*(a+b)-4*k))+' mm';
    },'Cut 2 × 800 mm and 2 × 600 mm.\nMinimum stock sticks: 2\nUnused after allowances: 788 mm'),
    entry('gallery-row-layout','Gallery row spacing plan','展墙一排等距定位','Enter wall length, end margins and frame widths in order. Returns an equal clear gap and the left edge of each frame; no hanging or load advice.','输入展墙宽、两端留白和每框宽度，给出框间净距与每个左边缘位置，不提供承重建议。',
      [num('wall','Usable wall width (mm)',1600),num('edge','Left margin (mm)',100),txt('rightMargin','Right margin (mm, optional; blank uses the left margin)',''),txt('widths','Frame widths, comma-separated (mm)','300,400,300')],x=>{
        const {gap,frames}=galleryRowPlan(x);
        return 'Clear gap: '+gap+' mm\nLeft edges from wall start: '+frames.map(row=>row[2]).join(', ')+' mm';
      },'Clear gap: 200 mm\nLeft edges from wall start: 100, 600, 1200 mm'),
    entry('poster-tube-clearance','Poster tube clearance check','卷画邮筒净空','Check measured rolled length and diameter against usable tube depth and inside diameter, allowing end pads and wrap thickness. Geometry only, not transit protection.','用卷品实测外径和长度、护垫和包绕厚度，检查邮筒内部两个方向的余量；不保证防损。',
      [num('roll','Roll length along tube (mm)',500),num('dia','Measured roll diameter (mm)',55),num('depth','Clear tube depth, caps fitted (mm)',540),num('bore','Tube inside diameter (mm)',65),num('pad','Padding at each end (mm)',12),num('wrap','Radial wrapping thickness (mm)',3)],x=>{
        const [{clearance:axial},{clearance:diametral}]=tubeDimensions(x);
        return 'Axial clearance: '+formatMillionths(axial)+' mm\nDiametral clearance: '+formatMillionths(diametral)+' mm\nGeometry: '+(axial>=0n&&diametral>=0n?'fits':'does not fit');
      },'Axial clearance: 16 mm\nDiametral clearance: 4 mm\nGeometry: fits'),
    entry('duplex-card-back-map','Duplex card back registration map','双面卡片背面版位对照','Enter the front press-sheet grid of card IDs, one row per line, plus the physical flip axis. Returns matching back positions viewed from the back; not printer-driver or artwork rotation instructions.','输入正面卡片编号矩阵和纸张实际翻转方向，给出从背面观察时每个版位对应的编号；不替代打印驱动设置，也不旋转图文。',
      [area('front','Front grid: comma-separated IDs, one row per line','A,B,C\nD,E,F'),txt('flip','Physical flip: left-right or top-bottom','left-right')],x=>{
        const grid=lines(x,'front',20).map(r=>r.split(',').map(v=>v.trim())),n=grid[0].length;
        need(n>=1&&n<=20&&grid.every(r=>r.length===n&&r.every(c=>c.length>0&&c.length<=40)),'Use a rectangular grid of 1–20 columns with non-empty IDs of at most 40 characters.');
        const mode=oneOf(x,'flip',['left-right','top-bottom']);
        const back=mode==='left-right'?grid.map(row=>row.slice().reverse()):grid.slice().reverse();
        return 'Back view, matching IDs ('+mode+' flip):\n'+back.map((row,i)=>'Row '+(i+1)+': '+row.map(id=>JSON.stringify(id)).join(' | ')).join('\n');
      },'Back view, matching IDs (left-right flip):\nRow 1: "C" | "B" | "A"\nRow 2: "F" | "E" | "D"'),
    entry('darkroom-test-strip-timer','Darkroom exposure strip timer','暗房相纸试条分档计时','From a base exposure and stop interval, make cumulative enlarger times and the extra seconds per mask step for a 0.1 s or whole-second timer. Keep aperture and light fixed; not a density prediction.','以相纸基础曝光秒数与级差生成逐档累计时间及遮板每次移动后的加时，支持 0.1 秒和整秒计时器；固定光源与光圈，不预测密度。',
      [num('base','First exposure (seconds)',5),num('step','Stop interval (e.g. 0.5 for half stops)',0.5),num('strips','Number of exposure bands',5),num('resolution','Timer resolution (0.1 or 1 second)',0.1)],x=>{
        const base=val(x,'base',1,120),step=val(x,'step',0.1,1),n=val(x,'strips',2,12,true);
        const resolution=val(x,'resolution',0.1,1);
        need(resolution===0.1||resolution===1,'Choose a timer resolution of 0.1 or 1 second.');
        const scale=resolution===1?1:10,places=resolution===1?0:1;
        let prev=0;
        return Array.from({length:n},(_,i)=>{
          const ticks=Math.round(base*Math.pow(2,i*step)*scale),diff=ticks-prev;
          need(diff>0,'Bands '+i+' and '+(i+1)+' round to the same timer setting. Use a longer first exposure, a wider stop interval or a finer timer.');
          prev=ticks;
          return 'Band '+(i+1)+': '+(ticks/scale).toFixed(places)+' s total / +'+(diff/scale).toFixed(places)+' s';
        }).join('\n');
      },'Band 1: 5.0 s total / +5.0 s\nBand 2: 7.1 s total / +2.1 s\nBand 3: 10.0 s total / +2.9 s\nBand 4: 14.1 s total / +4.1 s\nBand 5: 20.0 s total / +5.9 s'),
    entry('press-paper-order','Press paper order by pack','印刷损耗与整包备纸','Start with required pieces, known yield per sheet, expected running reject %, extra setup sheets and pack size. Round to whole packs; estimate, not a guarantee.','给定数量、每张产出、走纸废品率、开机废纸与每包张数，计算需订整包数。',
      [num('pieces','Good pieces needed',1000),num('yieldN','Good pieces per usable sheet',4),num('reject','Running sheet rejects (%)',5),num('setup','Extra setup sheets',15),num('pack','Sheets per pack',250),num('stock','Usable sheets on hand (optional)','')],x=>{
        const n=qty(x,'pieces'),y=qty(x,'yieldN'),s=count(x,'setup'),b=qty(x,'pack');
        const reject=decimalMillionths(x,'reject','percentage');
        need(reject<=99900000n,'reject: enter a percentage from 0 to 99.9.');
        const good=Math.ceil(n/y), keep=100000000n-reject;
        const run=Number((BigInt(good)*100000000n+keep-1n)/keep);
        const total=run+s, rawStock=String(x.stock??'').trim();
        const stock=rawStock?Number(rawStock):0;
        need(!rawStock||(/^\d+(?:\.0+)?$/.test(rawStock)&&stock<=2000000000),
          'Stock: enter a whole sheet count from 0 to 2,000,000,000, or leave it blank.');
        const shortage=Math.max(0,total-stock), packs=Math.ceil(shortage/b);
        const stockLine=rawStock?'\nUsable stock on hand: '+stock+(stock===1?' sheet':' sheets')+'\nSheets to buy before pack rounding: '+shortage:'';
        return 'Usable sheets needed: '+good+'\nRun + setup: '+run+' + '+s+' = '+total+' sheets'+stockLine+'\nOrder: '+packs+(packs===1?' pack (':' packs (')+packs*b+' sheets)';
      },'Usable sheets needed: 250\nRun + setup: 264 + 15 = 279 sheets\nOrder: 2 packs (500 sheets)'),
    entry('print-run-paper-mass','Net paper mass of print run','整批印品净纸重','Estimate net paper mass from full sheet dimensions (mm), supplier GSM and total sheet count. No ink, cartons or humidity adjustment.','按整张纸面积、定量和张数估算纸张净重；不计油墨、纸箱和含水变化。',
      [num('w','Sheet width (mm)',500),num('h','Sheet height (mm)',700),num('gsm','Basis weight (g/m²)',170),num('sheets','Sheet count',1000)],paperMass,'One sheet: 59.5 g\nNet run: 59.5 kg'),
    entry('print-lot-defect-tally','Receiving sample defect tally','到货抽检次品率','Enter inspected units, unique defective units and your agreed percent limit. Compare the observed sample only; no AQL or whole-lot inference.','输入抽查件数、不重复次品件数与协定上限；只评价这批样本，不推算整批合格。',
      [num('sample','Units inspected',80),num('bad','Unique defective units',3),num('limit','Agreed maximum defect rate (%)',3),num('maxBad','Agreed maximum defective units','')],x=>{
        const scale=1000000000000n;
        const counts=(key,label,min)=>{
          const v=fixedDecimal(x,key,'count',12);
          need(v%scale===0n&&v>=min*scale&&v<=1000000n*scale,label+': enter a whole count from '+min+' to 1,000,000.');
          return v/scale;
        };
        const n=counts('sample','Units inspected',1n),b=counts('bad','Unique defective units',0n);
        need(b<=n,'Defects must not exceed sample size.');
        const hasPct=Boolean(String(x.limit??'').trim()),hasUnits=Boolean(String(x.maxBad??'').trim());
        need(hasPct!==hasUnits,'Enter exactly one agreed limit: a percentage or a whole number of defective units.');
        let max;
        if(hasUnits){
          max=counts('maxBad','Agreed maximum defective units',0n);
          need(max<=n,'The agreed maximum defective units must not exceed sample size.');
        }else{
          const cap=100n*scale,l=fixedDecimal(x,'limit','percent',12);
          need(l<=cap,'Limit must be between 0% and 100%.');
          max=n*l/cap;
        }
        const observed=100000000n*b;
        const rate=formatMillionths((2n*observed+n)/(2n*n));
        return 'Observed: '+b+' / '+n+(observed%n?' ≈ ':' = ')+rate+'%\n'+(hasUnits?'Agreed count limit for this sample: ':'Max defective units at stated limit: ')+max+'\nSample result: '+(b<=max?'within limit':'over limit');
      },'Observed: 3 / 80 = 3.75%\nMax defective units at stated limit: 2\nSample result: over limit'),
    entry('paper-gsm-sample','Paper GSM sample verification','来纸抽样定量复核','Infer GSM from measured total sample mass and equal-sized cut pieces. Compare with the labelled GSM using the tolerance you enter.','实测同规格裁片组合重量，推算来纸定量并与标称值及自定容差比较。',
      [num('w','Cut sample width (mm)',100),num('h','Cut sample height (mm)',100),num('n','Sample pieces',10),num('mass','Combined mass shown on scale (g)',15.5),num('tare','Empty tray mass, only if not zeroed (g)',0),num('label','Labelled GSM',150),num('tol','Allowed difference (%)',4)],paperGsm,'Measured: 155 g/m²\nDifference from label: 3.33%\nResult: within tolerance'),
    // Asymmetric interior example: https://kdp.amazon.com/en_US/help/topic/GVBQ3CMEQW3W2VL6
    (()=>{
    const edges=['Left','Bottom','Right','Top'];
    function geometry(x){
      const split=raw=>{const text=String(raw??'').trim();return text.includes(',')?text.split(',').map(v=>v.trim()):text.split(/\s+/);};
      const points=(v,k,signed)=>{
        const negative=v.startsWith('-');
        need(!negative||!/^-[+\s]/.test(v),k+': enter a signed decimal point value.');
        const a=decimalMillionths({[k]:negative?v.slice(1):v},k,'point');
        need((!negative||signed||a===0n)&&a<=10000000000000n,k+': point value out of range.');
        return negative?-a:a;
      };
      const box=k=>{const parts=split(x[k]);need(parts.length===4,k+': use four ordered coordinates for a positive rectangle.');const t=parts.map(v=>points(v,k,true));need(t[2]>t[0]&&t[3]>t[1],k+': use four ordered coordinates for a positive rectangle.');return t;};
      const m=box('media'),b=box('bleed'),t=box('trim'),parts=split(x.minimum);
      need((parts.length===1||parts.length===4)&&parts.every(v=>v!==''&&!v.startsWith('-')),'Minimum bleed: enter one non-negative value or four in left,bottom,right,top order (pt; maximum 10,000,000).');
      const limits=parts.map(v=>points(v,'Minimum bleed',false));
      const mins=limits.length===1?Array(4).fill(limits[0]):limits;
      const delta=(o,i)=>[i[0]-o[0],i[1]-o[1],o[2]-i[2],o[3]-i[3]];
      return {bt:delta(b,t),mb:delta(m,b),mins};
    }
    const audit=entry('pdf-production-box-audit','PDF TrimBox and BleedBox Checker','PDF 裁切框与出血框检查','Open a PDF page locally or paste pdfinfo output. Compare MediaBox, TrimBox and BleedBox to check each edge against your printer’s minimum bleed. No upload.','本地打开 PDF 的一页，或粘贴 pdfinfo 输出；对照 MediaBox、TrimBox 和 BleedBox，检查各边是否达到印厂要求的最小出血。不上传文件。',
      [txt('media','MediaBox (pt)','0,0,612,792'),txt('bleed','BleedBox (pt)','9,9,603,783'),txt('trim','TrimBox (pt)','18,18,594,774'),txt('minimum','Min bleed (pt): all edges or L,B,R,T','9')],x=>{
      const {bt,mb,mins}=geometry(x),nested=[...mb,...bt].every(v=>v>=0n);
      const short=edges.filter((_,i)=>bt[i]<mins[i]);
      const report='Nested media / bleed / trim: '+(nested?'yes':'no')+'\nTrim-to-bleed L/B/R/T: '+bt.map(formatMillionths).join(' / ')+' pt\nBox check: '+(nested&&!short.length?'passes':'review');
      return short.length?report+'\nBelow minimum: '+short.join(', '):report;
    },'Nested media / bleed / trim: yes\nTrim-to-bleed L/B/R/T: 9 / 9 / 9 / 9 pt\nBox check: passes');
    audit.exampleIgnoreFields=['minimum'];
    audit.isFictionalRun=x=>{
      const signature={media:'0,0,600,760',bleed:'100,40,550,704',trim:'109,49,541,697'};
      return Object.entries(signature).every(([key,value])=>
        String(x[key]??'').trim().split(/\s*,\s*|\s+/).map(Number).join(',')===value);
    };
    audit.edgeReview=x=>{
      const {bt,mb,mins}=geometry(x);
      return edges.map((edge,i)=>({edge, clearance:formatMillionths(bt[i]),minimum:formatMillionths(mins[i]),
        shortfall:formatMillionths(bt[i]<mins[i]?mins[i]-bt[i]:0n),
        pastMedia:formatMillionths(mb[i]<0n?-mb[i]:0n),pastBleed:formatMillionths(bt[i]<0n?-bt[i]:0n)}));
    };
    audit.reviewCsv=x=>{
      const page=String(x.sourcePage??'');
      need(page===''||(/^[1-9]\d{0,9}$/.test(page)&&Number(page)<=2147483647),'Invalid source PDF page.');
      return ['edge,trim_to_bleed_pt,minimum_pt,shortfall_pt,bleed_within_media,trim_within_bleed,needs_review,source_pdf_page',
        ...audit.edgeReview(x).map(({edge,clearance,minimum,shortfall,pastMedia,pastBleed})=>
          [edge,clearance,minimum,shortfall,pastMedia==='0'?'yes':'no',pastBleed==='0'?'yes':'no',
            [shortfall,pastMedia,pastBleed].some(diff=>diff!=='0')?'yes':'no',page].join(','))].join('\r\n')+'\r\n';
    };
    return audit;
    })(),
    inkSwatches,
    Object.assign(entry('press-colour-station-count','Ink station ticket','印色机组工单核数','Count stations for a one-sided pass from process channels and case-sensitive spot names. Confirm case variants before merging. List white or varnish explicitly if needed.','填写单面工单实际四色通道与专色；专色名区分大小写，合并前请确认，光油白墨须自行列入。',
      [txt('process','Process letters used (CMYK, or none)','CMYK'),area('spots','One spot per line (blank if none)','Warm gold\nOpaque white\nWarm gold'),num('available','Available stations',5),area('extra','Additional spot hits on this pass (optional, repeat a listed name once per extra station)','')],(x,asCounts=false)=>{
        const raw=String(x.process??'').trim().toUpperCase().replace(/[\s,]/g,'');
        need(raw==='NONE'||(raw.length>0&&/^[CMYK]+$/.test(raw)),'Use CMYK channel letters or none.');
        const p=raw==='NONE'?0:new Set(raw).size;
        const spots=new Set(String(x.spots??'').trim()?lines(x,'spots',100):[]);
        need(p+spots.size>0,'List at least one ink.');
        const extra=String(x.extra??'').trim()?lines(x,'extra',100):[];
        extra.forEach((name,index)=>need(spots.has(name),'Extra hit '+(index+1)+': use the exact name of a spot in the base list.'));
        const total=p+spots.size+extra.length,max=qty(x,'available',100),caseGroups=new Map();
        if(asCounts===true)return [p,spots.size,extra.length,total,max,Math.max(0,total-max),Math.max(0,max-total)];
        for(const name of spots){
          const key=name.toLowerCase();
          if(!caseGroups.has(key))caseGroups.set(key,[]);
          caseGroups.get(key).push(name);
        }
        const warnings=[...caseGroups.values()].filter(group=>group.length>1)
          .map(group=>'Confirm case variants (counted separately): '+group.map(name=>JSON.stringify(name)).join(', '));
        return ['Process: '+p+'; distinct spot inks: '+spots.size,...(extra.length?['Additional spot hits: '+extra.length]:[]),'Stations needed: '+total,'Single-pass capacity: '+(total<=max?'fits':'short by '+(total-max)),...warnings].join('\n');
      },'Process: 4; distinct spot inks: 2\nStations needed: 6\nSingle-pass capacity: short by 1'),{
        quickDemos:{
          coating:{process:'CMYK',spots:'Opaque white\nVarnish',available:'5',extra:''},
          whiteOnly:{process:'CMYK',spots:'Opaque white',available:'5',extra:''},
          doubleWhite:{process:'CMYK',spots:'Opaque white\nVarnish',available:'5',extra:'Opaque white'}
        },
        isFictionalRun(input){
          return Object.values(this.quickDemos).some(d=>Object.keys(d).every(k=>String(input[k]??'').trim()===d[k]));
        },
        reviewCsv(input){
          return 'process_channels,distinct_spots,additional_spot_hits,required,available,shortfall,spare\r\n'+this.run(input,true).join(',')+'\r\n';
        }
      }),
    entry('print-quote-crossover','Print quote crossover','两家印刷报价临界数量','Compare quote A (lower setup, higher per-copy) with B. Find where B becomes cheaper, and check any minimum order quantities. One currency; excludes tiering, tax and delivery.','比较低起版高单价和高起版低单价的两个报价，计算临界数量并检查最低起订量；不含税运及阶梯价。',
      [num('setupA','Setup cost A',20),num('unitA','Cost per copy A',1.2),num('setupB','Setup cost B',120),num('unitB','Cost per copy B',0.7),num('quantity','Planned print quantity (optional)',''),
       num('minimumA','Minimum copies for A (optional)',''),num('minimumB','Minimum copies for B (optional)','')],(x,asReview=false)=>{
        const [a,u,b,v]=['setupA','unitA','setupB','unitB'].map(key=>{
          const amount=fixedDecimal(x,key,'currency',12);
          need(amount<=10000000n*10n**12n,key+': enter a cost from 0 to 10,000,000.');
          return amount;
        });
        need(a<b&&u>v,'A must have lower setup and higher unit cost than B.');
        const setup=b-a,unit=u-v,n=setup/unit+1n;
        const roundedThousandths=(2000n*setup+unit)/(2n*unit),root=formatMillionths(roundedThousandths*1000n);
        const toCents=amount=>(amount+5000000000n)/10000000000n;
        const show=cents=>cents/100n+'.'+String(cents%100n).padStart(2,'0');
        const aa=toCents(a+u*n),bb=toCents(b+v*n);
        let comparison='Equal-price quantity: '+root+'\nFirst whole quantity where B costs less: '+n+'\nAt '+n+': A '+show(aa)+'; B '+show(bb)+
          (aa===bb?'\nDisplayed totals round to the same amount; B is cheaper before currency rounding.':'');
        const copies=(key,label)=>{
          const raw=String(x[key]??'').trim();
          const count=raw&&/^\d{1,12}$/.test(raw)?BigInt(raw):0n;
          need(!raw||(count>=1n&&count<=10000000n),label+': enter a whole number of copies from 1 to 10,000,000.');
          return count;
        };
        const planned=copies('quantity','Planned quantity'),minA=copies('minimumA','Minimum for A'),minB=copies('minimumB','Minimum for B');
        const overlap=minA>minB?minA:minB,comparable=n>overlap?n:overlap;
        if(overlap)comparison='Rate-only comparison before minimums:\n'+comparison+'\nFirst quantity where both meet entered minimums and B costs less: '+comparable+
          '. Blank minimums are not checked.';
        const pa=a+u*planned,pb=b+v*planned, ac=toCents(pa),bc=toCents(pb);
        const exact=pa===pb?'Exact tie':pa<pb?'A costs less':'B costs less';
        const eligibleA=!minA||planned>=minA,eligibleB=!minB||planned>=minB;
        const plannedStatus=eligibleA&&eligibleB?exact:!eligibleA&&!eligibleB?'Both below minimum':eligibleA?'Only A meets entered minimums':'Only B meets entered minimums';
        if(asReview){
          const decimal=value=>{
            const base=10n**12n,fraction=String(value%base).padStart(12,'0').replace(/0+$/,'');
            return String(value/base)+(fraction?'.'+fraction:'');
          };
          return [
            'quote,setup_cost,per_copy_cost,first_quantity_where_b_costs_less,planned_quantity,planned_total_exact,planned_total_rounded,comparison_before_rounding,minimum_copies,planned_minimum_check,first_comparable_quantity_where_b_costs_less,review_notes',
            ...[['A',a,u,pa,ac,minA,eligibleA],['B',b,v,pb,bc,minB,eligibleB]].map(([name,fixed,rate,total,rounded,minimum,eligible])=>
              [name,decimal(fixed),decimal(rate),n,planned||'',planned&&eligible?decimal(total):'',planned&&eligible?show(rounded):'',
               planned?plannedStatus:'',minimum||'',planned&&minimum?(eligible?'Meets entered minimum':'Below minimum'):'',overlap?comparable:'',''].join(','))
          ].join('\r\n')+'\r\n';
        }
        if(!planned)return comparison;
        if(!eligibleA||!eligibleB)return comparison+'\n\nPlanned '+planned+' copies: A '+(eligibleA?show(ac):'below minimum ('+minA+')')+
          '; B '+(eligibleB?show(bc):'below minimum ('+minB+')')+'\n'+plannedStatus+'. No like-for-like price comparison at this quantity.';
        return comparison+'\n\nPlanned '+planned+' copies: A '+show(ac)+'; B '+show(bc)+
          '\n'+(pa===pb?'The quotes tie before currency rounding.':
            (pa<pb?'A':'B')+' costs less before currency rounding.'+(ac===bc?' Both displayed totals round to the same amount.':''));
      },'Equal-price quantity: 200\nFirst whole quantity where B costs less: 201\nAt 201: A 261.20; B 260.70'),
    entry('edition-number-slips','Limited-edition numbering slips','限量版编号签生成','Enter actual edition size, starting serial and number of slips. Produces a contiguous inclusive list; does not reserve numbers or prove provenance.','填写真实版数、起始号与本次签条数，输出连续版号；不登记、防重或证明授权。',
      [num('edition','Declared edition size',50),num('start','First serial for this batch',8),num('copies','Slips to produce (max 200)',4)],x=>{const e=qty(x,'edition'),s=qty(x,'start'),n=qty(x,'copies',200);need(s+n-1<=e,'Requested batch exceeds the declared edition.');return Array.from({length:n},(_,i)=>(s+i)+' / '+e).join('\n');},'8 / 50\n9 / 50\n10 / 50\n11 / 50'),
    entry('proof-contact-sheet-index','Contact sheet proof index','摄影联系表校样索引','Map a supplied ordered filename list onto numbered proof sheets and row/column slots. Text only; no upload, thumbnails or automatic sorting.','按提供的文件顺序分配联系表的页、行、列，生成客户可读的校样对照表；不上传图片或自动排序。',
      [area('names','Proof filenames, in display order','fern.jpg\njetty.jpg\norbit.jpg\nreed.jpg\nbay.jpg'),num('columns','Columns per proof sheet',2),num('rows','Rows per proof sheet',2)],x=>{const names=lines(x,'names',200),cols=qty(x,'columns',30),rows=qty(x,'rows',30);need(new Set(names).size===names.length,'Proof names must be unique.');return names.map((name,i)=>{const slot=i%(cols*rows);return 'P'+(Math.floor(i/(cols*rows))+1)+' R'+(Math.floor(slot/cols)+1)+' C'+(slot%cols+1)+' — '+name;}).join('\n');},'P1 R1 C1 — fern.jpg\nP1 R1 C2 — jetty.jpg\nP1 R2 C1 — orbit.jpg\nP1 R2 C2 — reed.jpg\nP2 R1 C1 — bay.jpg'),
    entry('delivery-serial-audit','Delivery serial audit','交付序号断档检查','Compare observed numeric suffixes with a contracted inclusive sequence (max 500 slots). Flag missing, duplicate and unexpected numbers; one export series only.','输入同一批导出文件的数字后缀与约定范围，列出缺号、重号和范围外编号；不检查文件内容。',
      [num('start','First expected serial',101),num('end','Last expected serial',105),txt('observed','Delivered serials (comma-separated)','101,102,102,104,106')],x=>{const a=count(x,'start'),b=count(x,'end');need(b>=a&&b-a<500,'Expected range must contain 1–500 numbers.');const source=String(x.observed??'');need(source.length<=8000,'Serial list is too long.');const got=nums(source,'observed');need(got.length<=1000&&got.every(v=>Number.isSafeInteger(v)&&v>=0&&v<=1e6),'Use at most 1,000 non-negative integer serials up to 1,000,000.');const freqs=new Map();got.forEach(n=>freqs.set(n,1+(freqs.get(n)||0)));const missing=[];for(let n=a;n<=b;n++)if(!freqs.has(n))missing.push(n);const vals=[...freqs.keys()].sort((a,b)=>a-b);const list=v=>v.join(', ')||'none';return 'Missing: '+list(missing)+'\nDuplicated: '+list(vals.filter(v=>freqs.get(v)>1))+'\nOut of range: '+list(vals.filter(v=>v<a||v>b));},'Missing: 103, 105\nDuplicated: 102\nOut of range: 106'),
    entry('client-selects-reconcile','Client selects reconciliation','客户选片单核对','Match two lists of exact, case-sensitive proof IDs: client selections and final delivered edits. Identify remaining edits and extras; no extension or basename guessing.','用区分大小写的校样 ID 核对客户选片清单与已交付精修清单；列未交和多交项目，不推测文件名。',
      [area('selected','Client-selected IDs, one per line','F01\nF04\nF07'),area('delivered','Final edit IDs, one per line','F04\nF07\nF10')],x=>{const a=lines(x,'selected'),b=lines(x,'delivered');const A=new Set(a),B=new Set(b);need(A.size===a.length&&B.size===b.length,'Remove repeated IDs within each list first.');return 'Matched selections: '+a.filter(s=>B.has(s)).length+' / '+a.length+'\nStill due: '+(a.filter(s=>!B.has(s)).join(', ')||'none')+'\nExtras: '+(b.filter(s=>!A.has(s)).join(', ')||'none');},'Matched selections: 2 / 3\nStill due: F01\nExtras: F10'),
    entry('photo-gallery-upload-window','Photo gallery upload window','数字相册上传窗口估时','Estimate sequential upload from file count, average decimal MB, measured effective uplink Mbps and per-file setup time. No retries, parallelism or server processing.','按文件数、平均十进制 MB、实测有效上行及单文件开销估算串行交付时间；不含重试与远端处理。',
      [num('files','Gallery images',120),num('size','Mean image size (decimal MB)',6),num('speed','Measured effective uplink (Mb/s)',24),num('overhead','Separate setup delay per file (s)',0.5)],galleryWindow,'Payload: 720 MB\nEstimated window: 5 min 0 s'),
    entry('raw-card-exposure-budget','RAW+JPEG card exposure budget','RAW 与 JPEG 存储卡拍摄预算','Use actual free decimal GB, reserve percentage, average RAW MB and optional JPEG MB per exposure. Single card; file sizes vary.','按卡片当前可用十进制 GB、保留比例和单次 RAW/JPEG 平均 MB 计算可拍张数；不保证可用帧数。',
      [num('free','Free space (decimal GB)',32),num('reserve','Keep unused (%)',10),num('raw','Mean RAW per exposure (MB)',32),num('jpeg','Mean paired JPEG (MB; 0 if none)',4)],x=>{
        const scale=10n**12n,percent=100n*scale;
        val(x,'free');val(x,'reserve',0,100);pos(x,'raw');val(x,'jpeg');
        const free=fixedDecimal(x,'free','GB',12),reserve=fixedDecimal(x,'reserve','percentage',12);
        const size=fixedDecimal(x,'raw','MB',12)+fixedDecimal(x,'jpeg','MB',12);
        const available=free*1000n*(percent-reserve);
        const show=mb=>mb>0&&mb<0.01?Number(mb.toPrecision(3)).toString():fmt(mb);
        return 'After reserve: '+show(Number(available)/Number(percent*scale))+' MB\nPer exposure: '+show(Number(size)/Number(scale))+' MB\nEstimated whole exposures: '+available/(percent*size);
      },'After reserve: 28800 MB\nPer exposure: 36 MB\nEstimated whole exposures: 800'),
    entry('panorama-tile-budget','Flat-art mosaic tile count','平面作品横向接片数','Estimate horizontal shots to digitize flat art at a known target pixel span, equal tile width and overlap. Straight-line translation only; excludes lens distortion and stitching loss.','根据平面作品横向所需像素、单幅有效宽、相邻重叠率估算最少平移张数；不含畸变及拼接损失。',
      [num('target','Required horizontal pixel span',10000),num('tile','One usable tile width (px)',4000),num('overlap','Horizontal overlap (%)',25)],x=>{
        const span=BigInt(qty(x,'target',10000000)),w=BigInt(qty(x,'tile',10000000));
        const scale=10n**12n,percent=100n*scale,o=fixedDecimal(x,'overlap','percentage',12);
        need(o<=99n*scale,'overlap: enter a number from 0 to 99.');
        const step=w*(percent-o), remaining=(span-w)*percent;
        // Round up exact scaled pixels; round only the displayed distances.
        const additional=remaining>0n?(remaining+step-1n)/step:0n;
        const pixels=v=>fmt(Number(v)/Number(percent));
        return 'New span per additional tile: '+pixels(step)+' px\nMinimum horizontal tiles: '+(1n+additional)+'\nEstimated combined span: '+pixels(w*percent+additional*step)+' px';
      },'New span per additional tile: 3000 px\nMinimum horizontal tiles: 3\nEstimated combined span: 10000 px'),
    entry('turntable-frame-plan','Product turntable frame plan','商品转台拍摄角度表','Generate equally spaced view angles for one complete product turn. No duplicate 360° frame; preview loop duration at the playback frame rate supplied.','用选定帧数均分商品一圈视角，不重复 360 度；按播放帧率计算一圈预览时长。',
      [num('views','Views around one turn',8),num('fps','Preview frame rate (fps)',12)],x=>{
       const {views,fps,angles}=turntableViews(x);
       return 'Step: '+fmt(360/views,3)+'°\nViews: '+angles.map(v=>fmt(v,2)+'°').join(', ')+'\nOne loop: '+fmt(views/fps,3)+' s';
      },'Step: 45°\nViews: 0°, 45°, 90°, 135°, 180°, 225°, 270°, 315°\nOne loop: 0.667 s')
  ];
  function matLayout(x){
    const width=sheetMicros(x,'outerW',true),height=sheetMicros(x,'outerH',true);
    const w=width-sheetMicros(x,'windowW',true),h=height-sheetMicros(x,'windowH',true),d=sheetMicros(x,'extra');
    need(w>0n&&h>d,'Window and extra bottom must leave positive borders.');
    // Keep the doubled distances integral, even when a border ends in 0.0000005 mm.
    return {side:halfMatDimension(w),top:halfMatDimension(h-d),bottom:halfMatDimension(h+d),
      rightMark:halfMatDimension(2n*width-w),bottomMark:halfMatDimension(2n*height-h-d)};
  }
  KitPack.find(x=>x.id==='weighted-mat-borders').reviewCsv=x=>{
    const m=matLayout(x);
    return ['window_edge,measure_from,position_mm,border_mm',
      'left,left,'+m.side+','+m.side,'right,left,'+m.rightMark+','+m.side,
      'top,top,'+m.top+','+m.top,'bottom,top,'+m.bottomMark+','+m.bottom].join('\r\n')+'\r\n';
  };
  const tube=KitPack.find(x=>x.id==='poster-tube-clearance');
  const rollSample={roll:'300',dia:'40',depth:'320',bore:'50',wrap:'2'};
  tube.quickDemos={thickPads:{...rollSample,pad:'11'},exactPads:{...rollSample,pad:'10'}};
  tube.isFictionalRun=x=>Object.values(tube.quickDemos).some(sample=>
    Object.keys(sample).every(k=>String(x[k]??'').trim()===sample[k]));
  tube.reviewCsv=x=>[
    'axis,bare_roll_mm,added_each_side_mm,minimum_inside_mm,actual_inside_mm,clearance_mm,fit',
    ...tubeDimensions(x).map(({values},i)=>[i?'diameter':'length',...values].join(','))
  ].join('\r\n')+'\r\n';
  const cutSheet=KitPack.find(x=>x.id==='rectangular-sheet-imposition');
  cutSheet.plan=sheetPlan;
  cutSheet.quickDemos={hundredPieces:{pieces:'100'}};
  cutSheet.isFictionalRun=x=>cutSheet.fields.every(([k,,v])=>Number(x[k])===Number(k==='pieces'?100:v));
  KitPack.find(x=>x.id==='gallery-row-layout').reviewCsv=x=>[
    'frame,width_mm,left_from_wall_start_mm,centre_from_wall_start_mm,right_from_wall_start_mm,review_notes',
    ...galleryRowPlan(x).frames.map(row=>row.join(','))
  ].join('\r\n')+'\r\n';
  KitPack.find(x=>x.id==='paper-gsm-sample').reviewText=x=>paperGsmCheck(x).report;
  KitPack.find(x=>x.id==='paper-gsm-sample').sampleKey=x=>paperGsmCheck(x).sampleKey;
  const quote=KitPack.find(x=>x.id==='print-quote-crossover');
  quote.reviewCsv=x=>quote.run(x,true);
  KitPack.find(x=>x.id==='turntable-frame-plan').reviewCsv=x=>{
    const {fps,angles}=turntableViews(x);
    return ['frame,angle_deg,preview_start_s,source_filename,retake_notes',
      ...angles.map((angle,i)=>[i+1,fmt(angle,4),fmt(i/fps,6),'',''].join(','))].join('\r\n')+'\r\n';
  };
}
