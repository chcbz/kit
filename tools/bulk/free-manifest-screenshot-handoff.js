(() => {
'use strict';
const fixture='wide 1280x720\nnarrow 400x1200\n- 400x920\nnarrow 600x1200';
const repairedFixture='wide 1280x720\nnarrow 400x920\n- 400x920\nnarrow 600x1380';
const note='This is a dimension preflight only; it does not open the manifest, fetch assets, or predict the installed prompt.';
function entries(text){
  if(typeof text!=='string'||text.length>6000)throw Error('Use up to 6,000 characters.');
  const rows=[];
  for(const [index,line] of text.split(/\r\n|\n|\r/).entries()){
    if(!line.trim())continue;
    const m=/^(wide|narrow|-)[ \t]+([1-9][0-9]{0,6})[xX]([1-9][0-9]{0,6})$/.exec(line.trim());
    if(!m)throw Error('Line '+(index+1)+': use wide, narrow or - (omitted form_factor), followed by actual pixel dimensions such as 1280x720.');
    rows.push({line:index+1,form:m[1],width:Number(m[2]),height:Number(m[3])});
  }
  if(!rows.length||rows.length>60)throw Error('Enter 1 to 60 nonblank screenshot rows.');
  return rows;
}
const signature=text=>entries(text).map(({form,width,height})=>[form,width,height].join(':')).join('|');
const demos=new Set([signature(fixture),signature(repairedFixture)]);
globalThis.KitPack=[{
  id:'web-manifest-install-screenshot-dimensions',title:'Chrome install screenshot dimensions and aspect ratio check',zh:'Chrome 安装弹窗截图尺寸与宽高比核对',
  desc:'Preflight actual Web App Manifest screenshot sizes for Chrome’s desktop or Android install UI. Find screenshots outside pixel limits, a long edge over 2.3×, and conflicting aspect ratios.',
  zhDesc:'按 Chrome 桌面或 Android 安装弹窗规则核对手动记录的截图实际像素，找出尺寸超限、长短边比例超限和宽高比不一致。',
  evidence:['https://web.dev/articles/add-manifest#screenshots','https://github.com/jasonzawacki-arch/jobledger/issues/804','https://github.com/FreemapSlovakia/freemap-v3-react/issues/1006'],
  fields:[['platform','Chrome target: desktop or android','android','text'],['rows','One screenshot per line: form_factor and actual width×height',fixture,'area']],
  fixture,repairedFixture,
  isFictionalRun({rows}){try{return demos.has(signature(rows));}catch{return false;}},
  run({platform,rows}){
    const target=platform.trim().toLowerCase();
    if(target!=='desktop'&&target!=='android')throw Error('Enter desktop or android.');
    const relevant=entries(rows).filter(row=>target==='desktop'?row.form==='wide':row.form!=='wide');
    const notices=[];
    let anchor=null,fit=0;
    for(const row of relevant){
      const {line,width,height}=row,min=Math.min(width,height),max=Math.max(width,height);
      if(min<320||max>3840){notices.push('Line '+line+': both sides must be 320–3840 px.');continue;}
      if(max*10>min*23){notices.push('Line '+line+': long edge exceeds 2.3 times the short edge.');continue;}
      if(anchor&&width*anchor.height!==height*anchor.width){
        notices.push('Line '+line+': aspect ratio differs from the first size-qualified row (line '+anchor.line+').');continue;
      }
      anchor??=row;fit++;
    }
    return ['Chrome '+(target==='desktop'?'desktop':'Android')+': '+relevant.length+' applicable rows; '+fit+' fit these dimension checks.',
      ...(relevant.length?notices:['No applicable rows for this target. Use wide for desktop, or narrow / omitted for Android.']),note].join('\n');
  },
  expected:'Chrome Android: 3 applicable rows; 1 fit these dimension checks.\nLine 2: long edge exceeds 2.3 times the short edge.\nLine 4: aspect ratio differs from the first size-qualified row (line 3).\n'+note
}];
})();
