'use strict';
// Inspect a native-resolution strip, never resample pixels or decode a symbol.
function measureBarcodeStrip(bytes,width){
 const rows=[];
 for(let y=0;y<3;y++){
  let first=-1,last=-1,narrow=Infinity,run=0,bars=0;
  for(let x=0;x<width;x++){
   const i=4*(y*width+x),v=bytes[i];
   if(bytes[i+3]!==255||(v!==0&&v!==255)||bytes[i+1]!==v||bytes[i+2]!==v)
    throw Error('Use an opaque, pure black and white PNG. The middle strip contains transparency, color or gray.');
   if(v===0){
    if(first<0)first=x;
    if(!run)bars++;
    run++;last=x;
   }else if(run){narrow=Math.min(narrow,run);run=0;}
   if(y&&v!==bytes[i-4*width])throw Error('The three middle rows differ. Use upright bars without text or artwork across the center.');
  }
  if(run)narrow=Math.min(narrow,run);
  if(bars<3)throw Error('Too few black runs in the middle. Use a cropped, upright linear symbol including its blank margins.');
  rows.push({left:first,right:width-last-1,module:narrow,bars});
 }
 return rows[1];
}
if(typeof module!=='undefined')module.exports=measureBarcodeStrip;
if(typeof document!=='undefined')(()=>{
 const get=id=>document.getElementById(id);
 const file=get('barcode-png'),status=get('barcode-readout'),apply=get('barcode-apply'),preview=get('barcode-strip');
 const field=key=>get('f-'+key);
 let version=0,reading=null;
 function reset(message){
  version++;reading=null;apply.hidden=true;preview.hidden=true;preview.width=1;
  status.textContent=message;
 }
 function clear(){file.value='';reset('');}
 preview.style.width='100%';preview.style.height='48px';preview.style.imageRendering='pixelated';
 file.disabled=false;
 file.addEventListener('change',async()=>{
  const [selected]=file.files;
  reset(selected?'Reading the center strip locally…':'');
  const token=version;
  if(!selected)return;
  let bitmap;
  try{
   if(selected.size>8*1024*1024)throw Error('Choose a PNG up to 8 MiB.');
   const bytes=new Uint8Array(await selected.arrayBuffer()),view=new DataView(bytes.buffer);
   if(bytes.length<33||view.getUint32(0)!==0x89504e47||view.getUint32(4)!==0x0d0a1a0a||
     view.getUint32(8)!==13||view.getUint32(12)!==0x49484452)
    throw Error('Choose an original PNG export.');
   const width=view.getUint32(16),height=view.getUint32(20);
   if(!width||height<3||width>8192||height>8192||width*height>8000000)
    throw Error('Use a PNG at least 3 rows high, at most 8192 px per side and 8 million pixels total.');
   for(let i=8;i+12<=bytes.length;){
    const type=view.getUint32(i+4);
    if(type===0x6163544c)throw Error('Choose a still PNG, not an animation.');
    if(type===0x49444154)break;
    i+=view.getUint32(i)+12;
   }
   if(token!==version)return;
   bitmap=await createImageBitmap(selected);
   if(token!==version)return;
   if(bitmap.width!==width||bitmap.height!==height)throw Error('Export upright bars without rotation metadata.');
   const y=Math.floor(height/2)-1;
   preview.width=width;preview.height=3;
   const ctx=preview.getContext('2d');
   ctx.drawImage(bitmap,0,y,width,3,0,0,width,3);
   reading=measureBarcodeStrip(ctx.getImageData(0,0,width,3).data,width);
   preview.hidden=false;
   status.textContent=width+' × '+height+' px, rows '+(y+1)+'–'+(y+3)+' from the top. Left '+reading.left+' px; right '+reading.right+' px; narrowest black run '+reading.module+' px. Confirm this represents one module. The preview is scaled; the measurements are not.';
   apply.hidden=false;
  }catch(error){
   if(token===version)reset((error.name==='Error'?error.message:'Cannot read this PNG.')+' Calculator inputs were not changed.');
  }finally{bitmap?.close();}
 });
 apply.addEventListener('click',()=>{
  if(!reading)return;
  const values=reading;
  if(['module','left','right','uncertainty'].some(k=>field(k).value!=='')&&
     !confirm('Replace the module width and margins with pixel values and clear the measurement bound? Required counts will stay unchanged.'))return;
  const set=(key,value)=>{
   const el=field(key);el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));
  };
  set('unit','px');
  for(const key of ['module','left','right'])set(key,values[key]);
  set('uncertainty','');
  field('minLeft').focus();
  get('tool-status').textContent='Pixel measurements applied. Check both required counts against your specification, then select Run.';
 });
 get('tool-form').addEventListener('input',e=>{
  if(['f-unit','f-module','f-left','f-right'].includes(e.target.id))clear();
 });
 document.querySelector('main').addEventListener('kit:example-loaded',clear);
})();
