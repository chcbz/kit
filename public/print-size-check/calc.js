'use strict';
const PrintMath=(()=>{
 const sizes=[
   ['4 × 6 in',4,6],['5 × 7 in',5,7],['8 × 10 in',8,10],['8 × 12 in',8,12],['11 × 14 in',11,14],['12 × 16 in',12,16],['16 × 20 in',16,20],['18 × 24 in',18,24],['20 × 30 in',20,30],['24 × 36 in',24,36],['30 × 40 cm',30/2.54,40/2.54],['40 × 50 cm',40/2.54,50/2.54],['50 × 70 cm',50/2.54,70/2.54],['A4 (210 × 297 mm)',210/25.4,297/25.4],['A3 (297 × 420 mm)',297/25.4,420/25.4],['A2 (420 × 594 mm)',420/25.4,594/25.4],
   ['8 × 8 in',8,8],['10 × 10 in',10,10],['12 × 12 in',12,12]
 ];
 const targetResolutions=new Set([150,240,300,360,720]);
 function validateResolution(ppi) {
   if(!targetResolutions.has(ppi))throw Error('Choose a listed image resolution target.');
 }
 function validatePixels(w,h) {
   if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<=0||h<=0||w>1000000||h>1000000) throw Error('Use whole-number pixel dimensions between 1 and 1,000,000.');
 }
 function validate(w,h,minimum) {
   validatePixels(w,h);
   validateResolution(minimum);
 }
 function measure(w,h,width,height,minimum,label,unit) {
   const ppi=Math.min(w/width,h/height);
   const keepWidth=Math.min(1,ppi*width/w), keepHeight=Math.min(1,ppi*height/h);
   return {label,width,height,unit,ppi,loss:100*(1-keepWidth*keepHeight),keepWidth,keepHeight,passes:ppi+1e-8>=minimum};
 }
 function report(w,h,minimum=300) {
   validate(w,h,minimum);
   return sizes.map(([label,a,b])=>{
     const [width,height]=w>h?[b,a]:[a,b];
     return measure(w,h,width,height,minimum,label,label.endsWith(' in')?'in':label.endsWith(' cm')?'cm':'mm');
   });
 }
 function custom(w,h,minimum,a,b,unit) {
   validate(w,h,minimum);
   const [width,height]=dimensions(a,b,unit);
   return measure(w,h,width,height,minimum,'Custom opening: '+a+' × '+b+' '+unit,unit);
 }
 function dimensions(a,b,unit) {
   const scale=unit==='in'?1:unit==='cm'?2.54:unit==='mm'?25.4:NaN;
   const width=a/scale,height=b/scale;
   if(!Number.isFinite(width)||!Number.isFinite(height)||width<0.1||height<0.1||width>240||height>240)
     throw Error('Enter dimensions from 0.1 to 240 in per side, or the metric equivalent.');
   return [width,height];
 }
 function pixelTarget(a,b,unit,ppi) {
   if(!Number.isInteger(ppi)||ppi<72||ppi>1200)
     throw Error('Enter a whole-number image resolution target from 72 to 1200 PPI.');
   const [width,height]=dimensions(a,b,unit);
   const roundUp=n=>Math.ceil(n-Number.EPSILON*n*2);
   return {width:roundUp(width*ppi),height:roundUp(height*ppi)};
 }
 // Show an optional export size only for simple, exactly specified ratios.
 function lockedTarget(a,b,minimum) {
   const x=Math.round(a*10000),y=Math.round(b*10000);
   if(x/10000!==a||y/10000!==b)return null;
   let m=x,n=y;
   while(n)[m,n]=[n,m%n];
   const wide=x/m,tall=y/m;
   if(Math.max(wide,tall)>16)return null;
   const k=Math.max(Math.ceil(minimum.width/wide),Math.ceil(minimum.height/tall));
   if(k*wide===minimum.width&&k*tall===minimum.height)return null;
   return {ratio:wide+':'+tall,width:k*wide,height:k*tall};
 }
 function pixelRounding(a,b,unit,ppi,observed) {
   const minimum=pixelTarget(a,b,unit,ppi);
   const [w,h]=dimensions(a,b,unit);
   const nearest={width:Math.round(w*ppi),height:Math.round(h*ppi)};
   const result={minimum,nearest,below:nearest.width<minimum.width||nearest.height<minimum.height};
   if(observed!==undefined){
     validatePixels(observed.width,observed.height);
     result.shortfall={
       width:Math.max(0,minimum.width-observed.width),
       height:Math.max(0,minimum.height-observed.height)
     };
     result.axisPpi={width:observed.width/w,height:observed.height/h};
     result.turnMeets=Boolean(result.shortfall.width||result.shortfall.height)&&
       observed.height>=minimum.width&&observed.width>=minimum.height;
     // Ignore shape differences explainable by at most one source pixel on either axis.
     const delta=Math.abs(observed.width*h-observed.height*w);
     if(delta>Math.max(w,h)){
       const frame=measure(observed.width,observed.height,w,h,ppi,'Finished size',unit);
       result.fillCrop=centeredCrop(observed.width,observed.height,frame);
     }
   }
   return result;
 }
 function nativePrintLimit(w,h,ppi) {
   validate(w,h,ppi);
   const display=(px,hundredthsPerInch)=>{
     const count=Math.floor(px*hundredthsPerInch/ppi);
     return count ? String(count/100) : '<0.01';
   };
   return {inches:[display(w,100),display(h,100)],centimetres:[display(w,254),display(h,254)]};
 }
 function crop(loss) {return loss<1e-7?'No crop':loss<0.1?'<0.1% cropped':loss.toFixed(1)+'% cropped';}
 function centeredCrop(w,h,r) {
   if(r.loss<1e-7)return 'No crop';
   const horizontal=r.keepWidth<r.keepHeight;
   const pixels=(horizontal?w*(1-r.keepWidth):h*(1-r.keepHeight))/2;
   const amount=pixels<0.005?'<0.01':String(Number(pixels.toFixed(2)));
   return crop(r.loss)+'; centered fill removes about '+amount+' source px from '+(horizontal?'the left and right edges':'the top and bottom edges')+', each';
 }
 function fitInside(w,h,frame) {
   const ppi=Math.max(w/frame.width,h/frame.height);
   const width=Math.min(frame.width,w/ppi),height=Math.min(frame.height,h/ppi);
   return {ppi,width,height,side:(frame.width-width)/2,top:(frame.height-height)/2};
 }
 function borders(frame,{side,top}) {
   const imperial=/ in$/.test(frame.label),unit=imperial?'in':'mm',factor=imperial?1:25.4;
   const format=n=>n*factor<.005?'<0.01':String(Number((n*factor).toFixed(2)));
   return [side>1e-8?format(side)+' '+unit+' on each side':null,
     top>1e-8?format(top)+' '+unit+' on the top and bottom, each':null].filter(Boolean).join(' and ')||'No border needed';
 }
 function fitReport(w,h,min,rows) {
   return rows.map(frame=>{
     const fit=fitInside(w,h,frame);
     return {...frame,ppi:fit.ppi,passes:fit.ppi+1e-8>=min,borders:borders(frame,fit)};
   });
 }
 function framerNote(w,h,result) {
   const opening=result.label.slice('Custom opening: '.length);
   return [
     'I am checking a visible mat opening of '+opening+' (width × height).',
     'Centered fill to the visible edges: '+crop(result.loss)+'.',
     'Keep the whole image in the visible opening: '+borders(result,fitInside(w,h,result))+'. These are visible borders, not hidden overlap.',
     'Could you confirm the actual cut opening, the mat overlap on each edge, and the full paper size to order?',
     'If the edges of the artwork must stay visible, could you suggest different dimensions or a border?'
   ].join('\n');
 }
 function fillRequirement(w,h,min,frame) {
   // Frame dimensions already reflect the chosen orientation and are in inches.
   const {width,height}=pixelTarget(frame.width,frame.height,'in',min);
   const gaps=[];
   if(width>w)gaps.push((width-w)+' px in width');
   if(height>h)gaps.push((height-h)+' px in height');
   return 'Edge-to-edge minimum at '+min+' PPI: '+width+' × '+height+' px (width × height). '+
     (gaps.length?'Short by '+gaps.join(' and ')+'.':'Enough pixels on both sides.');
 }
 function buyerFrameReply(w,h,min,frame) {
   const fit=fitInside(w,h,frame), customFrame=frame.label.startsWith('Custom opening: ');
   const {unit}=frame, scale=unit==='cm'?2.54:unit==='mm'?25.4:1;
   const format=n=>n*scale<.005?'<0.01':String(Number((n*scale).toFixed(2)));
   const size=(width,height)=>format(width)+' × '+format(height)+' '+unit;
   const resolution=ppi=>{
     const truncated=Math.floor((ppi+1e-8)*100)/100;
     return truncated+' PPI ('+(ppi+1e-8>=min?'meets':'below')+' the '+min+' PPI target)';
   };
   const opening=customFrame?frame.label.slice('Custom opening: '.length):size(frame.width,frame.height);
   return [
     'Requested size: '+opening+(customFrame?' visible opening':' print')+' (width × height) from this '+w+' × '+h+' px file:',
     'Fill edge to edge: '+resolution(frame.ppi)+'. '+centeredCrop(w,h,frame)+'.',
     fillRequirement(w,h,min,frame),
     'Keep the whole image: artwork about '+size(fit.width,fit.height)+', centered. '+borders(frame,fit)+'. '+resolution(fit.ppi)+' for the artwork itself.',
     'Please confirm the visible opening and your lab’s preview before ordering. These estimates do not include bleed, mat overlap or printer margins.'
   ].join('\n');
 }
 function sheet(w,h,min,rows,fit=false) {
   const matches=rows.filter(r=>r.passes);
   return ['Print size guide','Artwork: '+w+' × '+h+' pixels · '+(w===h?'square':w>h?'landscape':'portrait'),
     'Sizes meeting '+min+' pixels per inch, '+(fit?'fitting the whole image with no crop:':'when printed edge to edge:'),
     ...matches.map(r=>r.label+' — '+Math.floor(r.ppi+1e-8)+' PPI; '+(fit?r.borders:centeredCrop(w,h,r))+'.'),...(!matches.length?['No listed size reaches this target.']:[]),
     '', 'Sizes below the selected resolution target are excluded. Preset sizes are named short side first. A custom opening is shown width by height. '+
     (fit?'PPI applies to the fitted artwork, not the full print including borders. Confirm border placement and printer limitations before ordering. ':'Crop is the picture area lost to match the frame shape, not printer bleed. Check important details before cropping, or ask your printer about borders. ')+
     'This guide assumes pixels inside the final cut lines only; it does not verify the lab’s bleed, safe areas or margins. No upscaling assumed.'].join('\n');
 }
 return {report,custom,pixelTarget,lockedTarget,pixelRounding,nativePrintLimit,crop,centeredCrop,sheet,framerNote,fillRequirement,buyerFrameReply,fitInside,fitReport,borders};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PrintMath;
