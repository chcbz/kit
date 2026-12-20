(() => {
'use strict';
const doc='https://www.w3.org/WAI/WCAG22/Understanding/';
const f=(key,label,value,type='text')=>[key,label,value,type];
function number(value,label,small=0,big=100000){
  const s=String(value??'').trim(),n=Number(s);
  if(!/^-?(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(s)||!Number.isFinite(n)||n<small||n>big)
    throw Error(label+' requires a decimal from '+small+' to '+big+'.');
  return n;
}
const format=n=>String(Number(n.toFixed(6)));
const labelText=s=>String(s??'').trim().replace(/\s+/gu,' ').toLowerCase();
function srgbColor(value,allowAlpha=false){
  const s=String(value??'').trim();
  const invalid=()=>{throw Error(allowAlpha?'Use an sRGB ink color: #RGB[A], #RRGGBB[AA], or CSS rgb() / rgba().':'Use an opaque sRGB color: #RGB, #RRGGBB, or CSS rgb() / rgba() with full opacity.');};
  if((allowAlpha?/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i:/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i).test(s)){
    const hex=s.slice(1),words=hex.length<=4?Array.from(hex,x=>x+x):hex.match(/../g);
    const [r,g,b,a=1]=words.map(x=>parseInt(x,16)/255);
    return {rgb:[r,g,b],alpha:a};
  }
  const m=/^rgba?\(([^()\r\n]{1,128})\)$/i.exec(s);
  if(!m)return invalid();
  const inner=m[1].trim(),legacy=inner.includes(',');
  const parts=legacy?inner.split(','):inner.split('/');
  if(legacy&&(parts.length<3||parts.length>4)||!legacy&&parts.length>2)return invalid();
  const channels=legacy?parts.slice(0,3).map(x=>x.trim()):parts[0].trim().split(/[ \t]+/);
  const alphaToken=(legacy?parts[3]:parts[1])?.trim();
  let alpha=1;
  if(alphaToken!==undefined){
    if(allowAlpha)alpha=unitAlpha(alphaToken,'Ink alpha');
    else if(!/^\d+(?:\.\d{1,6})?%?$/.test(alphaToken)||Number(alphaToken.replace(/%$/,''))!==(alphaToken.endsWith('%')?100:1))
      throw Error('Alpha must be fully opaque. This check does not composite transparent text or backgrounds.');
  }
  if(channels.length!==3||channels.some(x=>!/^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})%?$/.test(x)||legacy&&x.endsWith('%')!==channels[0].endsWith('%')))return invalid();
  return {rgb:channels.map(x=>{const n=Number(x.replace(/%$/,'')),max=x.endsWith('%')?100:255;if(n>max)return invalid();return n/max;}),alpha};
}
const opaqueSrgb=value=>srgbColor(value).rgb;
function unitAlpha(value,label){
  const raw=String(value??'').trim(),scale=raw.endsWith('%')?100:1;
  if(!/^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})%?$/.test(raw))
    throw Error(label+' requires a decimal from 0 to 1 or a percentage from 0% to 100%.');
  return number(scale===100?raw.slice(0,-1):raw,label,0,scale)/scale;
}
function fromSrgb(channels){
  const c=channels.map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
  return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];
}
// OKLCH to OKLab to linear sRGB (D65), then channel clipping and 8-bit encoding.
// https://bottosson.github.io/posts/oklab/#converting-from-linear-srgb-to-oklab
function textContrastColor(value){
  const s=String(value??'').trim();
  if(!/^oklch\(/i.test(s))return {rgb:opaqueSrgb(value)};
  const m=/^oklch\(([^()\r\n]{1,128})\)$/i.exec(s);
  const parts=m?m[1].split('/'):[];
  const tokens=(parts[0]||'').trim().split(/[ \t]+/);
  if(parts.length>2||tokens.length!==3)
    throw Error('Use oklch(lightness chroma hue) with numeric values, not variables or functions.');
  if(parts.length===2&&!/^(?:1(?:\.0+)?|100(?:\.0+)?%)$/.test(parts[1].trim()))
    throw Error('Alpha must be fully opaque. Use the final color after compositing.');
  const [light,chroma,hue]=tokens;
  const L=unitAlpha(light,'OKLCH lightness');
  const C=chroma.endsWith('%')?number(chroma.slice(0,-1),'OKLCH chroma %',0,250)/250:
    number(chroma,'OKLCH chroma',0,1);
  const h=number(hue.replace(/deg$/i,''),'OKLCH hue in degrees',-36000,36000)*Math.PI/180;
  const a=C*Math.cos(h),b=C*Math.sin(h);
  const l=(L+0.3963377774*a+0.2158037573*b)**3;
  const mid=(L-0.1055613458*a-0.0638541728*b)**3;
  const short=(L-0.0894841775*a-1.291485548*b)**3;
  const linear=[4.0767416621*l-3.3077115913*mid+0.2309699292*short,
    -1.2684380046*l+2.6097574011*mid-0.3413193965*short,
    -0.0041960863*l-0.7034186147*mid+1.707614701*short];
  const bytes=linear.map(channel=>{
    const x=Math.max(0,Math.min(1,channel));
    return Math.round(255*(x<=0.0031308?12.92*x:1.055*x**(1/2.4)-0.055));
  });
  return {rgb:bytes.map(n=>n/255),hex:'#'+bytes.map(n=>n.toString(16).padStart(2,'0')).join(''),
    clipped:linear.some(n=>n < -1e-7||n > 1+1e-7)};
}
function contrastSize(value){
  const s=String(value??'').trim();
  // CSS units: 72pt = 96px. Keep the full precision for the bold boundary.
  if(/^[\d.]+pt$/i.test(s))return number(s.slice(0,-2),'Font size in pt',0.00075,768)*4/3;
  return number(/^[\d.]+px$/i.test(s)?s.slice(0,-2):s,'Font size',0.001,1024);
}
const lithosCase={text:'#ffffff',back:'#777777',size:'16px',bold:'no'};
const themeControls={
  darkError:{text:'oklch(75% 0.1 35)',back:'oklch(34% 0.08 35)',size:'14.4px',bold:'no'},
  lightError:{text:'oklch(50.5% 0.11 35)',back:'oklch(93% 0.04 35)',size:'14.4px',bold:'no'},
  fallbackError:{text:'#e03e3e',back:'#fbe4e4',size:'14.4px',bold:'no'}
};
const lithosControls={...themeControls,whiteSmall:lithosCase,blackSmall:{...lithosCase,text:'#000000'},whiteLarge:{...lithosCase,size:'24px'}};
const placeholderCase={ink:'rgba(0, 0, 0, 0.64)',back:'#ffffff',opacity:'0.5'};
const placeholderControl={...placeholderCase,opacity:'1'};
function placeholderContrast({ink,back,opacity}){
  const source=srgbColor(ink,true),surface=opaqueSrgb(back),glyph=unitAlpha(opacity,'Isolated placeholder opacity');
  return blendPlaceholder(source,surface,glyph);
}
function blendPlaceholder(source,surface,glyph){
  const effective=source.alpha*glyph;
  const blended=source.rgb.map((channel,i)=>channel*effective+surface[i]*(1-effective));
  const a=fromSrgb(blended),b=fromSrgb(surface);
  return {source,surface,glyph,effective,blended,ratio:(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)};
}
function compareOpacity(input){
  const current=placeholderContrast(input);
  if(current.ratio>=4.5)return {current};
  // Check each whole percentage; mixed channels need not vary monotonically.
  for(let percent=1;percent<=100;percent++){
    const alternative=blendPlaceholder(current.source,current.surface,percent/100);
    if(alternative.ratio>=4.5)return {current,alternative};
    if(percent===100)return current.glyph===1?{current}:{current,alternative};
  }
}
function neutralFallback(surface){
  // Look at every opaque 8-bit neutral. The first passing shade on the
  // dark side may not be the lowest passing contrast on this surface.
  let best;
  for(let byte=0;byte<=255;byte++){
    const source={rgb:Array(3).fill(byte/255),alpha:1};
    const {ratio}=blendPlaceholder(source,surface,1);
    if(ratio>=4.5&&(!best||ratio<best.ratio))best={byte,ratio};
  }
  return 'Neutral option (changes the ink and removes transparency): color: #'+best.byte.toString(16).padStart(2,'0').repeat(3)+'; opacity: 1; ('+best.ratio.toFixed(6)+':1). Lowest passing modeled contrast among 256 opaque grays on this background. Recheck the rendered field.';
}
function opacityHint(alternative,surface){
  if(alternative?.ratio>=4.5)return 'First whole-percent ::placeholder opacity at 4.5:1 or above: '+Math.round(alternative.glyph*100)+'% ('+alternative.ratio.toFixed(6)+':1). Recheck the rendered field.';
  return 'No whole-percent opacity from 0% to 100% reaches 4.5:1. Change the ink color, its alpha or the field background.\n'+neutralFallback(surface);
}
globalThis.KitPack=[
  {id:'wcag-text-contrast-size-threshold',title:'WCAG text contrast size threshold check',zh:'WCAG 文本对比度与字号核对',
   desc:'Check WCAG AA text contrast at 14pt bold, 18pt regular or a custom CSS size. Compare opaque sRGB colors against 3:1 or 4.5:1. No gradients, images or opacity.',
   zhDesc:'直接粘贴开发者工具里的不透明 sRGB 颜色和实际字号，核对 WCAG 2.2 AA 文本对比度阈值。不处理渐变、图片、透明合成或整页评估。',
   evidence:[doc+'contrast-minimum.html','https://www.w3.org/TR/WCAG22/#dfn-relative-luminance','https://www.w3.org/TR/css-color-4/#rgb-functions'],
   lithosCase,quickDemos:lithosControls,
   fields:[f('text','Text color (opaque hex, rgb or oklch)','#777777'),f('back','Background color (opaque hex, rgb or oklch)','#ffffff'),
     f('size','Rendered font size (px or pt)','16'),f('bold','Rendered face is bold','no')],
   isFictionalRun({text,back,size,bold}){
     if(bold!=='no')return false;
     // The demo replacement prompt also calls this on partial drafts.
     let a,b,px;
     try{a=textContrastColor(text).rgb;b=textContrastColor(back).rgb;px=contrastSize(size);}
     catch{return false;}
     const solid=(rgb,value)=>rgb.every(c=>c===value);
     if(px===14.4&&Object.values(themeControls).some(d=>{
       const x=textContrastColor(d.text).rgb,y=textContrastColor(d.back).rgb;
       return a.every((c,i)=>c===x[i])&&b.every((c,i)=>c===y[i]);
     }))return true;
     return (px===16&&solid(a,119/255)&&solid(b,1))||
       (solid(b,119/255)&&((px===16&&(solid(a,1)||solid(a,0)))||(px===24&&solid(a,1))));
   },
   run({text,back,size,bold}){
     const fg=textContrastColor(text),bg=textContrastColor(back);
     const a=fromSrgb(fg.rgb),b=fromSrgb(bg.rgb),px=contrastSize(size);
     const note=(color,label)=>color.hex?'\n'+label+' as 8-bit sRGB: '+color.hex+
       (color.clipped?' (out of gamut; channels clipped).':'.'):'';
     if(!['yes','no'].includes(bold))throw Error('Answer yes or no for bold.');
     const ratio=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
     const big=bold==='yes'?px*3>=56:px>=24,limit=big?3:4.5;
     return 'Measured contrast: '+ratio.toFixed(6)+':1 (display rounded).\nText threshold: '+limit+':1 ('+(big?'large':'non-large')+' text).\n'+
       (ratio>=limit?'Meets the checked text contrast threshold.':'Below the checked text contrast threshold.')+
       note(fg,'Text')+note(bg,'Background')+
       (fg.hex||bg.hex?'\nEstimate for this sRGB conversion. Check the rendered colors near the threshold.':'');
   },expected:'Measured contrast: 4.478089:1 (display rounded).\nText threshold: 4.5:1 (non-large text).\nBelow the checked text contrast threshold.'},
  {id:'wcag-placeholder-alpha-contrast-readback',title:'Placeholder contrast after opacity and color alpha',zh:'输入框占位文字透明度与对比度核对',
   desc:'Check normal-size text in one enabled input or textarea. Read the computed placeholder color and isolated opacity, combine them over the field’s solid opaque sRGB background, then compare with 4.5:1.',
   zhDesc:'核对一个启用的输入框或文本域的普通字号占位文字：把计算样式中的文字颜色 alpha 和占位伪元素 opacity 叠加到纯色背景后，再与 4.5:1 比较。',
   evidence:[doc+'contrast-minimum.html','https://www.w3.org/TR/compositing-1/#simplealphacompositing','https://github.com/mattermost/compass-design/issues/385','https://github.com/lgtm-hq/turbo-themes/issues/1395'],
   fields:[f('ink','Computed ::placeholder color',placeholderCase.ink),f('back','Opaque field background color',placeholderCase.back),f('opacity','Computed ::placeholder opacity (0–1 or %)',placeholderCase.opacity)],
   placeholderControl,compareOpacity,
   isFictionalRun(input){
     const {source,surface,glyph}=placeholderContrast(input);
     if(source.alpha===1&&source.rgb.every(n=>n===119/255)&&surface.every(n=>n===1)&&glyph===1)return true;
     return source.alpha===0.64&&source.rgb.every(n=>n===0)&&surface.every(n=>n===1)&&[0.5,1].includes(glyph);
   },
   run(input){
     const {current:{effective,blended,ratio,surface},alternative}=compareOpacity(input);
     return 'Effective ink alpha: '+format(effective)+'.\nComposited sRGB: rgb('+blended.map(n=>format(n*255)).join(' ')+').\n'+
       'Modeled contrast: '+ratio.toFixed(6)+':1 (display rounded).\n'+
       (ratio>=4.5?'Meets':'Below')+' the 4.5:1 threshold for normal text in this model.\n'+
       (ratio<4.5?opacityHint(alternative,surface)+'\n':'')+
       'One isolated ink layer on a solid opaque field. No ancestor opacity, gradients, images, filters or compliance decision.';
   },
   expected:'Effective ink alpha: 0.32.\nComposited sRGB: rgb(173.4 173.4 173.4).\nModeled contrast: 2.233884:1 (display rounded).\nBelow the 4.5:1 threshold for normal text in this model.\nFirst whole-percent ::placeholder opacity at 4.5:1 or above: 84% (4.547924:1). Recheck the rendered field.\nOne isolated ink layer on a solid opaque field. No ancestor opacity, gradients, images, filters or compliance decision.'},
  {id:'wcag-rectangular-target-spacing-check',title:'WCAG rectangular target spacing check',zh:'WCAG 矩形交互目标间距核对',
   desc:'Screen one rectangular target and nearby rectangular click zones using WCAG 2.2 AA Target Size (Minimum). The radius-12 circle of an undersized target is tested against other targets and undersized circles. Not a browser audit or a check of other exceptions.',
   zhDesc:'按 WCAG 2.2 AA 目标最小尺寸核对被测矩形与附近可点击矩形：对较小目标比较半径 12 的圆是否与其他矩形或小目标圆重叠。不执行浏览器审查或判定其他例外。',
   evidence:[doc+'target-size-minimum.html'],
   fields:[f('target','Target rectangle: x,y,width,height (CSS px)','0,0,16,16'),
     f('neighbors','Neighbor rectangles, one x,y,width,height per line','19,0,28,30\n0,36,16,16','area')],
   run({target,neighbors}){
     function box(raw,label){
       const t=String(raw??'').split(',');
       if(t.length!==4)throw Error(label+' expects x, y, width, height.');
       const [x,y,w,h]=t.map((v,i)=>number(v,label,i<2?-100000:0.001));
       return {x,y,w,h,cx:x+w/2,cy:y+h/2};
     }
     const a=box(target,'Target'),raw=String(neighbors??'').trim();
     if(raw.length>15000)throw Error('Too many nearby rectangles.');
     const rows=raw?raw.split(/\r?\n/):[];
     if(rows.length>150)throw Error('Review at most 150 nearby rectangles.');
     const near=rows.map((r,i)=>box(r,'Neighbor '+(i+1)));
     if(a.w>=24&&a.h>=24)return 'Target meets the 24 × 24 CSS px size threshold; no spacing exception is needed for this target.';
     const hits=[];
     near.forEach((b,i)=>{
       const dx=Math.max(b.x-a.cx,a.cx-(b.x+b.w),0),dy=Math.max(b.y-a.cy,a.cy-(b.y+b.h),0);
       const rectangle=Math.hypot(dx,dy)<12-1e-9;
       const circle=(b.w<24||b.h<24)&&Math.hypot(a.cx-b.cx,a.cy-b.cy)<24-1e-9;
       if(rectangle||circle)hits.push('Neighbor '+(i+1)+': The 24 px diameter circle around the target center overlaps '+(rectangle&&circle?'both the neighboring rectangle and its spacing circle':rectangle?'the neighboring rectangle':'the neighboring spacing circle')+'.');
     });
     return hits.length?'Undersized target: spacing conflict in the supplied geometry.\n'+hits.join('\n'):
       'Undersized target: no spacing overlap with the supplied rectangles. Check that all nearby targets were included.';
   },expected:'Undersized target: spacing conflict in the supplied geometry.\nNeighbor 1: The 24 px diameter circle around the target center overlaps the neighboring rectangle.'},
  {id:'wcag-visible-label-name-readback',title:'WCAG visible label vs accessible name readback',zh:'WCAG 可见标签与无障碍名称核对',
   desc:'Compare visible text with a computed accessible name. Flags matches inside longer words and matches that require ignoring punctuation. Does not compute names, segment language-specific words, or determine compliance.',
   zhDesc:'比较可见文字和计算后的无障碍名称。标出嵌在长词中或仅忽略标点才出现的匹配。不推算名称、不做特定语言分词、不判整体合规。',
   evidence:[doc+'label-in-name.html','https://www.w3.org/WAI/standards-guidelines/act/rules/2ee8b8/#failed-example-3'],
   fields:[f('label','Visible text label','First Name:'),f('name','Computed accessible name','first name')],
   isFictionalRun({label,name}){
     const a=labelText(label),b=labelText(name);
     return a==='first name:'&&b==='first name'||a==='save'&&['saved pdf','save as pdf'].includes(b);
   },
   run({label,name}){
     const a=labelText(label),b=labelText(name);
     if(!a||!b||a.length>1000||b.length>2000)throw Error('Supply both a visible text label and a short computed accessible name.');
     // Screen for adjacent word characters; only the reviewer knows the element's language.
     const wordStart=/^[\p{L}\p{M}\p{N}]/u,wordEnd=/[\p{L}\p{M}\p{N}]$/u;
     let embedded=false;
     for(let i=b.indexOf(a);i!==-1;i=b.indexOf(a,i+1)){
       const left=wordStart.test(a)&&wordEnd.test(b.slice(0,i));
       const right=wordEnd.test(a)&&wordStart.test(b.slice(i+a.length));
       if(left||right){embedded=true;continue;}
       if(i===0)return 'The supplied name begins with the visible label after case and whitespace normalization.';
       return 'The supplied name includes the visible label, but does not begin with it.';
     }
     if(embedded)return 'The visible label appears only inside a longer word or unsegmented text. Review word boundaries in the control’s language; a character substring alone is not enough.';
     const unpunct=s=>labelText(s.replace(/\p{P}+/gu,''));
     if(unpunct(a)&&unpunct(b).includes(unpunct(a)))return 'The text matches only after dropping punctuation. Confirm manually that punctuation does not change the label meaning.';
     return 'The supplied name does not contain the normalized visible label. Review the rendered control and computed name.';
   },expected:'The text matches only after dropping punctuation. Confirm manually that punctuation does not change the label meaning.'},
  {id:'wcag-text-spacing-test-value-review',title:'WCAG text spacing test value review',zh:'WCAG 文本间距覆写量核对',
   desc:'Calculate WCAG 2.2 text-spacing test values in CSS pixels from a measured font size. Compare the applied line height, paragraph spacing, letter spacing and word spacing before performing a visual loss-of-content check. Does not require these as default styles.',
   zhDesc:'用实测字号换算 WCAG 2.2 文本间距测试的 CSS 像素值，核对实际覆写后的行高、段后距、字距和词距，再人工查内容或功能损失。不要求页面默认采用这些值。',
   evidence:[doc+'text-spacing.html'],
   fields:[f('size','Font size, CSS px','16'),f('line','Applied line height, CSS px (optional)','24'),f('para','Applied spacing following paragraphs, CSS px (optional)','24'),
     f('letter','Applied letter spacing, CSS px (optional)','1.92'),f('word','Applied word spacing, CSS px (optional)','2.56')],
   run({size,line,para,letter,word}){
     const pixels=(value,label,min,max)=>number(String(value??'').trim().replace(/px$/i,''),label,min,max);
     const n=pixels(size,'Font size',0.001,1024);
     const rows=[['Line height',1.5,line],['Paragraph spacing',2,para],['Letter spacing',0.12,letter],['Word spacing',0.16,word]];
     return rows.map(([label,factor,raw])=>{
       // Six decimal places of input and two of multiplier can require eight for the target.
       const min=Number((n*factor).toFixed(8));
       const target=label+': target '+min+' px; ';
       if(!String(raw??'').trim())return target+'not measured.';
       const v=pixels(raw,label,-1000);
       return target+'measured '+format(v)+' px ('+(v>=min?'at least target':'below target')+').';
     }).join('\n')+'\nConfirm visually that content and function are not lost.';
   },expected:'Line height: target 24 px; measured 24 px (at least target).\nParagraph spacing: target 32 px; measured 24 px (below target).\nLetter spacing: target 1.92 px; measured 1.92 px (at least target).\nWord spacing: target 2.56 px; measured 2.56 px (at least target).\nConfirm visually that content and function are not lost.'},
  {id:'wcag-reflow-overflow-readback',title:'WCAG reflow cross-axis overflow readback',zh:'WCAG 重排跨轴溢出核对',
   desc:'Check a supplied viewport and measured extent of non-excepted content in the cross-scroll axis: width for vertical scrolling, height for horizontal scrolling. Flags when the test was not performed at the applicable 320 or 256 CSS px width or height. No browser inspection or conformance claim.',
   zhDesc:'核对实际测得的非例外内容跨轴范围：纵向滚动比宽度，横向滚动比高度。若测试未在对应的 320 或 256 CSS px 下进行则提示。不访问页面或判定合规。',
   evidence:[doc+'reflow.html'],
   fields:[f('flow','Main scroll direction (vertical or horizontal)','vertical'),f('viewport','Measured cross-axis viewport, CSS px','320'),
     f('content','Measured cross-axis content extent, CSS px','348')],
   run({flow,viewport,content}){
     if(!['vertical','horizontal'].includes(flow))throw Error('Direction must be vertical or horizontal.');
     const needed=flow==='vertical'?320:256,v=number(viewport,'Viewport',1),c=number(content,'Content extent');
     return 'Reference '+(flow==='vertical'?'width':'height')+': '+needed+' CSS px.\n'+(v===needed?
       'Measurement is at the reference dimension.':'Measurement was not at the reference dimension; recheck there.')+'\n'+
       (c>v?'Reported cross-axis overflow: '+format(c-v)+' CSS px.':'No cross-axis overflow in the supplied dimensions.');
   },expected:'Reference width: 320 CSS px.\nMeasurement is at the reference dimension.\nReported cross-axis overflow: 28 CSS px.'},
  {id:'wcag-focus-indicator-area-budget',title:'WCAG focus indicator comparison area budget',zh:'WCAG 焦点指示面积核对',
   desc:'Calculate the WCAG 2.2 AAA minimum focus indicator area for a rectangular or rounded rectangular perimeter, and compare supplied qualifying CSS square pixels. You must independently measure which pixels changed by at least 3:1; no image inspection, exceptions or conformance decision.',
   zhDesc:'计算矩形或圆角矩形 WCAG 2.2 AAA 焦点指示的参考最小面积，并比较已测合格像素面积。须另行测量聚焦前后对比度达到 3:1 的像素；不检查图片、例外或合规。',
   evidence:[doc+'focus-appearance.html'],
   fields:[f('width','Unfocused width, CSS px','90'),f('height','Unfocused height, CSS px','30'),f('radius','Uniform corner radius, CSS px','0'),
     f('area','Area changing by at least 3:1 (CSS px², or screenshot pixels if scale is supplied)','432'),
     f('scale','Optional uniform screenshot pixels per CSS pixel (leave blank for CSS px²)','')],
   exampleIgnoreFields:['scale'],
   run({width,height,radius,area,scale}){
     const w=number(width,'Width',0.001),h=number(height,'Height',0.001),r=number(radius,'Uniform radius',0,Math.min(w,h)/2),
       supplied=number(area,'Qualifying area',0,1e12),needed=4*(w+h)-(16-4*Math.PI)*r;
     const scaleText=String(scale??'').trim(),s=scaleText?number(scaleText,'Uniform screenshot scale',0.001,100):1;
     const a=supplied/(s*s),areaLine=scaleText?
       'Qualifying area converted at '+format(s)+' screenshot pixels per CSS pixel: '+format(a)+' CSS px².':
       'Qualifying area supplied: '+format(a)+' CSS px².';
     return 'Reference minimum area: '+format(needed)+' CSS px².\n'+areaLine+'\n'+
       (a>=needed?'Supplied area reaches the reference.':'Area shortfall: '+format(needed-a)+' CSS px².');
   },expected:'Reference minimum area: 480 CSS px².\nQualifying area supplied: 432 CSS px².\nArea shortfall: 48 CSS px².'}
];
})();
