'use strict';
const PrintMath=(()=>{
 const sizes=[
   ['4 × 6 in',4,6],['5 × 7 in',5,7],['8 × 10 in',8,10],['8 × 12 in',8,12],['11 × 14 in',11,14],['12 × 16 in',12,16],['16 × 20 in',16,20],['18 × 24 in',18,24],['20 × 30 in',20,30],['24 × 36 in',24,36],['30 × 40 cm',30/2.54,40/2.54],['40 × 50 cm',40/2.54,50/2.54],['50 × 70 cm',50/2.54,70/2.54],['A4 (210 × 297 mm)',210/25.4,297/25.4],['A3 (297 × 420 mm)',297/25.4,420/25.4],['A2 (420 × 594 mm)',420/25.4,594/25.4]
 ];
 function validate(w,h,minimum) {
   if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<=0||h<=0||w>1000000||h>1000000) throw Error('Use whole-number pixel dimensions between 1 and 1,000,000.');
   if(![150,240,300].includes(minimum)) throw Error('Choose a listed resolution target.');
 }
 function measure(w,h,width,height,minimum,label) {
   const ppi=Math.min(w/width,h/height);
   const keepWidth=Math.min(1,ppi*width/w), keepHeight=Math.min(1,ppi*height/h);
   return {label,width,height,ppi,loss:100*(1-keepWidth*keepHeight),keepWidth,keepHeight,passes:ppi+1e-8>=minimum};
 }
 function report(w,h,minimum=300) {
   validate(w,h,minimum);
   return sizes.map(([label,a,b])=>{
     const [width,height]=w>h?[b,a]:[a,b];
     return measure(w,h,width,height,minimum,label);
   });
 }
 function custom(w,h,minimum,a,b,unit) {
   validate(w,h,minimum);
   const scale=unit==='in'?1:unit==='cm'?2.54:unit==='mm'?25.4:NaN;
   const width=a/scale,height=b/scale;
   if(!Number.isFinite(width)||!Number.isFinite(height)||width<0.1||height<0.1||width>240||height>240)
     throw Error('Enter an opening from 0.1 to 240 in per side, or its metric equivalent.');
   return measure(w,h,width,height,minimum,'Custom opening: '+a+' × '+b+' '+unit);
 }
 function crop(loss) {return loss<1e-7?'No crop':loss<0.1?'<0.1% cropped':loss.toFixed(1)+'% cropped';}
 function sheet(w,h,min,rows) {
   const matches=rows.filter(r=>r.passes);
   return ['Print size guide','Artwork: '+w+' × '+h+' pixels · '+(w===h?'square':w>h?'landscape':'portrait'),
     'Sizes meeting '+min+' pixels per inch, when printed edge to edge:',...matches.map(r=>r.label+' — '+Math.floor(r.ppi+1e-8)+' PPI; '+crop(r.loss)+'.'),...(!matches.length?['No listed size reaches this target.']:[]),
     '', 'Sizes below the selected resolution target are excluded. Preset sizes are named short side first. A custom opening is shown width by height. Crop is the picture area lost to match the frame shape, not printer bleed. Check important details before cropping, or ask your printer about borders. This guide assumes pixels inside the final cut lines only; it does not verify the lab’s bleed, safe areas or margins. No upscaling assumed.'].join('\n');
 }
 return {report,custom,crop,sheet};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PrintMath;
