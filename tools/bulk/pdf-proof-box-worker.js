/* Read two declared page boxes. No rendering, page actions or attachment processing. */
;(() => {
 'use strict';
 const LIMIT=12*1024*1024;
 const {PDFDocument,PDFName,PDFNumber,PDFArray,PDFDict,PDFStream,PDFString,PDFHexString}=globalThis.PDFLib;
 function value(box,i){
  const x=box.lookup(i,PDFNumber).asNumber();
  if(!Number.isFinite(x)||Math.abs(x)>99999999)throw Error('coordinate_range');
  return x;
 }
 function point(x){
  return Number(x.toFixed(6)).toFixed(6).replace(/\.?0+$/,'');
 }
 async function openDocument(bytes){
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<8||bytes.byteLength>LIMIT)throw Error('file_size');
  const header=new Uint8Array(bytes,0,5);
  if(header.join(',')!=='37,80,68,70,45')throw Error('not_pdf');
  return PDFDocument.load(bytes,{ignoreEncryption:false,throwOnInvalidObject:true,updateMetadata:false});
 }
 function boxesFromPage(page){
  const unit=page.node.lookupMaybe(PDFName.of('UserUnit'),PDFNumber);
  if(unit&&unit.asNumber()!==1)throw Error('page_scale');
  function box(name){
   const item=page.node.lookupMaybe(PDFName.of(name),PDFArray);
   if(!item||item.size()!==4)throw Error('explicit_boxes_required');
   const vals=[0,1,2,3].map(i=>value(item,i));
   if(vals[2]<=vals[0]||vals[3]<=vals[1])throw Error('box_order');
   return vals;
  }
  return {bleed:box('BleedBox'),trim:box('TrimBox')};
 }
 async function inspect(bytes,index,includeMedia=false){
  const document=await openDocument(bytes);
  const pages=document.getPageCount();
  if(!Number.isInteger(index)||index<1||index>pages)throw Error('page_number');
  const page=document.getPage(index-1),boxes=boxesFromPage(page);
  const angle=page.getRotation().angle;
  if(!Number.isSafeInteger(angle)||angle%90!==0)throw Error('rotation');
  const extra=[];
  if(includeMedia){
   const m=page.getMediaBox(),media=[m.x,m.y,m.x+m.width,m.y+m.height];
   if(![...media,...boxes.bleed,...boxes.trim].every(n=>Number.isFinite(n)&&Math.abs(n)<=10000000))throw Error('coordinate_range');
   if(media[2]<=media[0]||media[3]<=media[1])throw Error('box_order');
   extra.push('Page '+index+' MediaBox: '+media.map(point).join(' '));
  }
  return ['Page '+index+' rot: '+((angle%360+360)%360),...extra,
    'Page '+index+' BleedBox: '+boxes.bleed.map(point).join(' '),'Page '+index+' TrimBox: '+boxes.trim.map(point).join(' ')].join('\n');
 }
 const publicErrors=new Set(['file_size','not_pdf','page_number','page_scale','explicit_boxes_required','coordinate_range','box_order','rotation','page_limit','crop_outside_media']);
 async function printBoxes(bytes,index){
  const doc=await openDocument(bytes);
  if(!Number.isInteger(index)||index<1||index>doc.getPageCount())throw Error('page_number');
  const leaf=doc.getPage(index-1).node;
  const raw=name=>leaf.getInheritableAttribute(PDFName.of(name));
  function read(rawBox){
   const box=doc.context.lookup(rawBox,PDFArray);
   if(box.size()!==4)throw Error('box_order');
   const b=[0,1,2,3].map(i=>Number(point(value(box,i))));
   if(b[2]<=b[0]||b[3]<=b[1])throw Error('box_order');
   return b;
  }
  const media=read(raw('MediaBox')),definedCrop=raw('CropBox'),crop=definedCrop?read(definedCrop):media;
  if(crop[0]<media[0]||crop[1]<media[1]||crop[2]>media[2]||crop[3]>media[3])throw Error('crop_outside_media');
  const rawRotate=raw('Rotate'),rawUnit=leaf.get(PDFName.of('UserUnit'));
  const rotate=rawRotate?doc.context.lookup(rawRotate,PDFNumber).asNumber():0;
  const unit=rawUnit?doc.context.lookup(rawUnit,PDFNumber).asNumber():1;
  if(!Number.isSafeInteger(rotate)||rotate%90)throw Error('rotation');
  if(!Number.isFinite(unit)||unit>75000||Number(point(unit))<=0)throw Error('page_scale');
  return {media:media.map(point).join(' '),crop:crop.map(point).join(' '),rotate:String((rotate%360+360)%360),unit:point(unit),hasCrop:!!definedCrop};
 }
 async function scan(bytes,bound=false){
  const doc=await openDocument(bytes),pages=doc.getPageCount();
  if(pages<1||pages>150)throw Error('page_limit');
  return JSON.stringify({pages:doc.getPages().map(page=>{
   try{
    const {bleed,trim}=boxesFromPage(page),a=page.getMediaBox(),c=page.getCropBox();
    const toEdges=box=>[box.x,box.y,box.x+box.width,box.y+box.height];
    const media=toEdges(a),crop=toEdges(c);
    if([...media,...crop].some(n=>!Number.isFinite(n)||Math.abs(n)>99999999))throw Error('coordinate_range');
    if([media,crop].some(b=>b[2]<=b[0]||b[3]<=b[1]))throw Error('box_order');
    const reading={trim:trim.map(point),bleed:bleed.map(point),media:media.map(point),crop:crop.map(point)};
    if(bound){
     const angle=page.getRotation().angle;
     reading.rotation=Number.isSafeInteger(angle)&&angle%90===0?(angle%360+360)%360:null;
    }
    return reading;
   }catch(e){return {issue:publicErrors.has(e?.message)?e.message:'unreadable_page'};}
  })});
 }
 async function outputIntents(bytes){
  const doc=await openDocument(bytes),name=PDFName.of;
  const raw=doc.catalog.get(name('OutputIntents'));
  if(!raw)return JSON.stringify({intents:[]});
  const values=doc.context.lookup(raw);
  if(!(values instanceof PDFArray)||values.size()>16)throw Error('intent_count');
  const rows=[];
  for(let i=0;i<values.size();i++){
   const row=values.lookup(i);
   if(!(row instanceof PDFDict)){rows.push({issue:'invalid_dictionary'});continue;}
   const type=row.lookup(name('S')),id=row.lookup(name('OutputConditionIdentifier'));
   const profile=row.get(name('DestOutputProfile'));
   const reference=row.get(name('DestOutputProfileRef'));
   const stream=profile?doc.context.lookup(profile):null;
   const n=stream instanceof PDFStream?stream.dict.lookup(name('N')):null;
   const components=n instanceof PDFNumber?n.asNumber():null;
   const text=id instanceof PDFString||id instanceof PDFHexString?id.decodeText():null;
   rows.push({type:type instanceof PDFName?type.decodeText():null,
    identifier:text!==null&&text.length<=160&&!/[\u0000-\u001f\u007f]/u.test(text)?text:null,
    profile:profile&&reference?'conflict':profile?(stream instanceof PDFStream?'embedded':'invalid'):reference?'external':'missing',
    components:Number.isSafeInteger(components)&&components>0&&components<=15?components:null});
  }
  return JSON.stringify({intents:rows});
 }
 self.onmessage=async ({data})=>{
  try{self.postMessage({id:data.id,text:await (data.mode==='print'?printBoxes(data.bytes,data.index):data.mode==='intent'?outputIntents(data.bytes):['scan','bound'].includes(data.mode)?scan(data.bytes,data.mode==='bound'):inspect(data.bytes,data.index,data.mode==='audit'))});}
  catch(e){self.postMessage({id:data.id,error:publicErrors.has(e?.message)||e?.message==='intent_count'?e.message:'unreadable_pdf'});}
 };
 self.postMessage({ready:true});
})();
