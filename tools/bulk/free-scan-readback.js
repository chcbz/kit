(() => {
'use strict';
const field=(k,l,v,type='text')=>[k,l,v,type];
function whole(raw,label,min=0n,max=2147483647n){
  const s=String(raw??'').trim();
  if(!/^\d{1,20}$/.test(s)||BigInt(s)<min||BigInt(s)>max)throw Error(label+' needs a whole number in '+min+'–'+max+'.');
  return BigInt(s);
}
function gcd(a,b){while(b)[a,b]=[b,a%b];return a;}
function ppi(n){
  const scaled=(n*254n+5n)/10n;
  return scaled/1000n+'.'+String(scaled%1000n).padStart(3,'0');
}
const tiffSpec='https://www.itu.int/itudoc/itu-t/com16/tiff-fx/docs/tiff6.pdf';
const tiffExample={format:'TIFF',pages:[[3,2,1],[3,2,6],[3,2,7]]};
const transforms=['none','mirror left/right','rotate 180°','mirror top/bottom','transpose',
  'rotate 90° clockwise','reflect across the anti-diagonal','rotate 90° counterclockwise'];
async function readTiffDirectoryCapture(file,canceled=()=>false,density=false){
  if(!Number.isSafeInteger(file.size)||file.size<8)throw Error('Choose a complete TIFF file.');
  async function read(start,length){
    if(canceled())throw Error('Local read canceled.');
    if(start<0n||start+BigInt(length)>BigInt(file.size))throw Error('A TIFF directory extends beyond the file.');
    const data=await file.slice(Number(start),Number(start)+length).arrayBuffer();
    if(data.byteLength!==length)throw Error('Could not read the complete TIFF directory bytes.');
    return new DataView(data);
  }
  const h=await read(0n,8),order=h.getUint16(0),little=order===0x4949;
  if(!little&&order!==0x4d4d)throw Error('Missing TIFF II/MM byte order marker.');
  const marker=h.getUint16(2,little),big=marker===43,header=big?16n:8n;
  if(marker!==42&&!big)throw Error('Expected Classic TIFF or BigTIFF, not JPEG or raw EXIF.');
  if(big&&(h.getUint16(4,little)!==8||h.getUint16(6,little)!==0))throw Error('Unsupported BigTIFF offset header.');
  const countBytes=big?8:2,entryBytes=big?20:12,offsetBytes=big?8:4;
  const uoff=(v,pos)=>big?v.getBigUint64(pos,little):BigInt(v.getUint32(pos,little));
  let offset=big?uoff(await read(8n,8),0):uoff(h,4);
  const visited=new Set(),pages=[];
  while(offset!==0n){
    if(pages.length===128)throw Error('The main IFD chain exceeds the 128-page limit; no partial report.');
    const page=pages.length+1;
    if(offset<header||visited.has(offset))throw Error('Invalid or circular main IFD link at page '+page+'.');
    visited.add(offset);
    const c=await read(offset,countBytes),count=big?c.getBigUint64(0,little):BigInt(c.getUint16(0,little));
    if(!count||count>1024n)throw Error('Page '+page+': expected 1–1,024 IFD entries.');
    const bytes=Number(count)*entryBytes;
    const table=await read(offset+BigInt(countBytes),bytes+offsetBytes),tags=new Map();
    for(let i=0;i<bytes;i+=entryBytes){
      const tag=table.getUint16(i,little);
      if(density?![282,283,296].includes(tag):![256,257,274].includes(tag))continue;
      if(tags.has(tag))throw Error('Page '+page+': duplicate '+(density?'resolution':'image dimension or Orientation')+' tag.');
      const type=table.getUint16(i+2,little),n=big?table.getBigUint64(i+4,little):BigInt(table.getUint32(i+4,little));
      const start=i+(big?12:8);
      if(density){
        if(n!==1n||type!==(tag===296?3:5))throw Error('Page '+page+': unsupported resolution field type or count.');
        if(tag===296)tags.set(tag,table.getUint16(start,little));
        else{
          const pointer=big?0n:BigInt(table.getUint32(start,little));
          if(!big&&pointer<header)throw Error('Page '+page+': invalid resolution value offset.');
          const data=big?table:await read(pointer,8),p=big?start:0;
          tags.set(tag,[data.getUint32(p,little),data.getUint32(p+4,little)]);
        }
        continue;
      }
      if(n!==1n||!(type===3||(tag!==274&&type===4)))throw Error('Page '+page+': unsupported image dimension or Orientation field type.');
      tags.set(tag,type===3?table.getUint16(start,little):table.getUint32(start,little));
    }
    if(density)pages.push([tags.get(282)??null,tags.get(283)??null,tags.get(296)??null]);
    else{
      const w=tags.get(256),height=tags.get(257),orientation=tags.get(274)??null;
      if(!w||!height||(orientation!==null&&(orientation<1||orientation>8)))throw Error('Page '+page+': missing dimensions or invalid Orientation (expected 1–8).');
      pages.push([w,height,orientation]);
    }
    offset=uoff(table,bytes);
  }
  if(!pages.length)throw Error('No main image directories were found.');
  return JSON.stringify({format:big?'BigTIFF':'TIFF',pages});
}
const readTiffOrientations=(file,canceled)=>readTiffDirectoryCapture(file,canceled);
const readTiffDensity=(file,canceled)=>readTiffDirectoryCapture(file,canceled,true);
const densityExample={format:'TIFF',pages:[[[300,1],[300,1],2],[[120,1],[100,1],3],[[1,1],[1,1],1],[null,null,null]]};
function densityReview({capture,target}){
  const min=whole(target,'Minimum tagged PPI per axis',1n,9600n);
  let data;
  try{data=JSON.parse(capture);}catch{throw Error('Open a local TIFF or load the fictional density example.');}
  if(!['TIFF','BigTIFF'].includes(data?.format)||!Array.isArray(data.pages)||!data.pages.length||data.pages.length>128)
    throw Error('Invalid resolution readback.');
  const validInt=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
  const volume=(r,unit)=>{
    const cm=unit===3;
    const n=BigInt(r[0])*(cm?127n:1n),d=BigInt(r[1])*(cm?50n:1n);
    const text=String(n*1000n/d).padStart(4,'0');
    return [text.slice(0,-3)+'.'+text.slice(-3),n<min*d];
  };
  const rows=data.pages.map((row,i)=>{
    if(!Array.isArray(row)||row.length!==3)throw Error('Invalid resolution readback row.');
    const [x,y,unit]=row;
    if(!(unit===null||validInt(unit,65535))||![x,y].every(r=>r===null||Array.isArray(r)&&r.length===2&&r.every(v=>validInt(v,4294967295))))
      throw Error('Invalid resolution readback row.');
    const codes=[];
    if(x===null)codes.push('missing_x');
    if(y===null)codes.push('missing_y');
    if(x&&(!x[0]||!x[1]))codes.push('invalid_x');
    if(y&&(!y[0]||!y[1]))codes.push('invalid_y');
    if(unit===null)codes.push('missing_unit');
    else if(unit===1)codes.push('no_absolute_unit');
    else if(unit!==2&&unit!==3)codes.push('invalid_unit');
    const value=(r,axis)=>{
      if(!r?.[0]||!r[1]||!(unit===2||unit===3))return 'unverified';
      const [text,below]=volume(r,unit);
      if(below)codes.push('below_'+axis);
      return text;
    };
    const a=value(x,'x'),b=value(y,'y');
    return {page:i+1,codes,line:'Page '+(i+1)+': X '+a+', Y '+b+'; '+(codes.join(', ')||'both tagged axes meet minimum')+'.'};
  });
  return {format:data.format,min,rows};
}
function densityReport(input){
  const {format,min,rows}=densityReview(input);
  return [format+' main IFDs: '+rows.length+'; minimum tagged PPI per axis: '+min+'.',
    ...rows.map(r=>r.line),'Tagged PPI only, shown rounded down to 3 decimals. Missing units are not inferred. Not scanner resolution or image quality.'].join('\n');
}
function densityCsv(input){
  return ['main_ifd_page,issue_code',...densityReview(input).rows.flatMap(r=>r.codes.map(c=>r.page+','+c))].join('\r\n')+'\r\n';
}
function tiffOrientationRows(capture){
  let data;
  try{data=JSON.parse(capture);}catch{throw Error('Open a local TIFF or load the fictional orientation example.');}
  if(!data||!['TIFF','BigTIFF'].includes(data.format)||!Array.isArray(data.pages)||!data.pages.length||data.pages.length>128)
    throw Error('Open a local TIFF to obtain its orientation readback.');
  const pages=data.pages.map(row=>{
    if(!Array.isArray(row)||row.length!==3)throw Error('Invalid orientation readback row.');
    const [w,h,o]=row;
    if(![w,h].every(n=>Number.isInteger(n)&&n>0&&n<=4294967295)||(o!==null&&(!Number.isInteger(o)||o<1||o>8)))
      throw Error('Invalid orientation readback row.');
    const turn=(o??1)>=5,[dw,dh]=turn?[h,w]:[w,h];
    return {w,h,o,dw,dh,transform:transforms[(o??1)-1]};
  });
  return {format:data.format,pages};
}
// For each display corner (TL, TR, BL, BR), where is it in storage?
const cornerMap=['TL TR BL BR','TR TL BR BL','BR BL TR TL','BL BR TL TR',
  'TL BL TR BR','BL TL BR TR','BR TR BL TL','TR BR TL BL'];
function tiffOrientationReport({capture}){
  const {format,pages}=tiffOrientationRows(capture);
  const lines=pages.map(({w,h,o,dw,dh,transform},i)=>
    'Page '+(i+1)+': stored '+w+' × '+h+'; Orientation '+(o??'absent (default 1)')+
    '; display '+dw+' × '+dh+'; '+transform+'. Display corners (TL TR BL BR) from storage: '+cornerMap[(o??1)-1]+'.');
  return [format+' main IFDs: '+lines.length+'.',...lines,
    'Tag-based prediction only. No image decode, sub-IFD review or target reader verification.'].join('\n');
}
function tiffOrientationCsv({capture}){
  const {pages}=tiffOrientationRows(capture);
  return ['main_ifd_page,orientation_source,orientation_tag,stored_width_px,stored_height_px,expected_display_width_px,expected_display_height_px,expected_transform',
    ...pages.map(({w,h,o,dw,dh,transform},i)=>[i+1,o===null?'default':'tag',o??'',w,h,dw,dh,transform].join(','))].join('\r\n')+'\r\n';
}
globalThis.KitPack=[
  {id:'tiff-scan-page-density-readback',title:'TIFF scan page resolution tag check',zh:'多页 TIFF 扫描分辨率标签核对',
   desc:'Review the X/Y resolution tags in each main TIFF directory. Compare explicit inch or centimetre units with a chosen minimum PPI and export page-only exceptions. No upload or pixel decoding.',
   zhDesc:'逐页读取 TIFF 主目录的横纵分辨率标签，按明确的英寸／厘米单位比对 PPI 门槛并导出页号例外。不上传文件、不解码像素。',
   evidence:[tiffSpec,'https://libtiff.gitlab.io/libtiff/specification/bigtiff.html','https://github.com/cyanfish/naps2/issues/977','https://github.com/marcinz606/NegPy/issues/939'],
   fields:[field('capture','Local TIFF resolution tags',JSON.stringify(densityExample),'area'),field('target','Minimum tagged PPI per axis','300')],
   exampleIgnoreFields:['target'],offlineInvalidFile:'tiff-density-file',readLocal:readTiffDensity,run:densityReport,reviewCsv:densityCsv,
   expected:'TIFF main IFDs: 4; minimum tagged PPI per axis: 300.\nPage 1: X 300.000, Y 300.000; both tagged axes meet minimum.\nPage 2: X 304.800, Y 254.000; below_y.\nPage 3: X unverified, Y unverified; no_absolute_unit.\nPage 4: X unverified, Y unverified; missing_x, missing_y, missing_unit.\nTagged PPI only, shown rounded down to 3 decimals. Missing units are not inferred. Not scanner resolution or image quality.'},
  {id:'tiff-scan-page-orientation-readback',title:'TIFF scan page orientation readback',zh:'多页 TIFF 扫描方向核对',
   desc:'Open a TIFF scan before PDF conversion. Compare stored and tag-oriented dimensions for each main image directory, including rotations and reflections. No upload or image decoding.',
   zhDesc:'转为 PDF 前，核对每个主图像目录的存储与标签显示尺寸、旋转及镜像。文件不上送，不解码像素。',
   evidence:[tiffSpec,'https://libtiff.gitlab.io/libtiff/specification/bigtiff.html','https://github.com/storytold/pdfcraft/issues/4997','https://github.com/opencv/opencv/pull/30638'],
   fields:[field('capture','Local TIFF orientation readback',JSON.stringify(tiffExample),'area')],
   isFictionalRun:({capture})=>capture===JSON.stringify(tiffExample)||capture===JSON.stringify({format:'TIFF',pages:cornerMap.map((_,i)=>[3,2,i+1])}),
   offlineInvalidFile:'tiff-scan-file',readLocal:readTiffOrientations,run:tiffOrientationReport,reviewCsv:tiffOrientationCsv,
   expected:'TIFF main IFDs: 3.\nPage 1: stored 3 × 2; Orientation 1; display 3 × 2; none. Display corners (TL TR BL BR) from storage: TL TR BL BR.\nPage 2: stored 3 × 2; Orientation 6; display 2 × 3; rotate 90° clockwise. Display corners (TL TR BL BR) from storage: BL TL BR TR.\nPage 3: stored 3 × 2; Orientation 7; display 2 × 3; reflect across the anti-diagonal. Display corners (TL TR BL BR) from storage: BR TR BL TL.\nTag-based prediction only. No image decode, sub-IFD review or target reader verification.'},
  {id:'png-phys-density-readback',title:'PNG pHYs pixel density readback',zh:'PNG pHYs 像素密度核对',
   desc:'Interpret PNG pHYs X and Y densities and the unit specifier. Convert metre densities to PPI, or report pixel aspect only when the unit is unknown. Does not measure print quality or set metadata.',
   zhDesc:'解读 PNG pHYs 的横纵密度与单位。米制换算 PPI，未知单位只给像素宽高比；不判断印刷质量，也不写元数据。',
   evidence:['https://www.w3.org/TR/png-3/#11pHYs'],
   fields:[field('x','Pixels per unit, X','11811'),field('y','Pixels per unit, Y','11811'),field('unit','Unit specifier (0 unknown, 1 metre)','1')],
   run({x,y,unit}){
     const a=whole(x,'X density',1n),b=whole(y,'Y density',1n),u=whole(unit,'Unit',0n,1n),g=gcd(a,b);
     return (u?'X density: '+ppi(a)+' PPI.\nY density: '+ppi(b)+' PPI.\n':'Unknown unit: no absolute PPI.\n')+
       'Pixel width to height: '+b/g+':'+a/g+'.';
   },
   expected:'X density: 299.999 PPI.\nY density: 299.999 PPI.\nPixel width to height: 1:1.'},
  {id:'tiff-first-ifd-header-readback',title:'TIFF first IFD header readback',zh:'TIFF 首图像目录头部核对',
   desc:'Paste 8–32 opening TIFF bytes as hex. Read byte order, classic TIFF or BigTIFF marker, and the first IFD byte offset, then compare the declared location with the file length. Only the prefix and size are examined, not the IFD or its contents.',
   zhDesc:'粘贴 TIFF 前 8–32 字节的十六进制，解读字节序、Classic TIFF／BigTIFF 标记及首 IFD 偏移，并比对文件长度。不检查目录内容。',
   evidence:['https://libtiff.gitlab.io/libtiff/specification/bigtiff.html'],
   fields:[field('hex','Opening bytes in hex','49 49 2b 00 08 00 00 00 10 00 00 00 01 00 00 00','area'),
     field('size','Full file length in bytes','4294967350')],
   run({hex,size}){
     const raw=String(hex??'').trim();
     if(raw.length>150)throw Error('Provide only the 8–32 opening bytes.');
     const s=raw.replace(/[ \t\r\n]/g,'');
     if(!/^(?:[0-9a-f]{2}){8,32}$/i.test(s))throw Error('Provide 8–32 opening bytes as paired hex digits.');
     const bytes=s.match(/../g).map(x=>BigInt(parseInt(x,16)));
     const length=whole(size,'File length',1n,18446744073709551615n);
     if(BigInt(bytes.length)>length)throw Error('The pasted prefix is longer than the reported file.');
     if(bytes[0]!==bytes[1]||![73n,77n].includes(bytes[0]))throw Error('Expected an II or MM byte order marker.');
     const little=bytes[0]===73n;
     function read(start,count){
       let n=0n;
       for(let i=0;i<count;i++)n=n*256n+bytes[start+(little?count-1-i:i)];
       return n;
     }
     const signature=read(2,2);
     if(![42n,43n].includes(signature))throw Error('Expected TIFF version marker 42 or 43.');
     const big=signature===43n;
     if(big&&(bytes.length<16||read(4,2)!==8n||read(6,2)!==0n))throw Error('BigTIFF requires 16 header bytes, offset width 8, and reserved word 0.');
     const off=big?read(8,8):read(4,4),header=big?16n:8n,minCount=big?8n:2n;
     const status=off===0n?'The header declares no first IFD.':off<header?'The offset points into the header.':
       off+minCount>length?'The IFD entry-count field would extend beyond EOF.':'The IFD entry-count field fits within the reported file length.';
     return (big?'BigTIFF':'Classic TIFF')+'; '+(little?'little':'big')+'-endian.\nFirst IFD offset: '+off+'.\n'+status;
   },
   expected:'BigTIFF; little-endian.\nFirst IFD offset: 4294967312.\nThe IFD entry-count field fits within the reported file length.'},
  {id:'ome-tiff-contiguous-plane-index',title:'OME-TIFF contiguous plane index',zh:'OME-TIFF 连续存储平面序号',
   desc:'Look up the zero-based TIFF IFD index for one Z/T/C plane in a single-file, contiguous OME-TIFF Pixels block with default TiffData mapping (one channel per plane). Do not use for multi-file, RGB packed channels, pyramids or explicit TiffData remaps.',
   zhDesc:'按默认 TiffData 顺序计算一个 Z/T/C 平面的零起始 IFD 序号，只适用于单文件连续存储、每平面一个通道。不处理多文件、打包 RGB、金字塔或显式重排。',
   evidence:['https://ome-model.readthedocs.io/en/stable/ome-tiff/specification.html#dimensionorder','https://ome-model.readthedocs.io/en/stable/ome-tiff/specification.html#the-tiffdata-element'],
   fields:[field('order','Pixels DimensionOrder','XYZTC'),field('counts','SizeZ, SizeT, SizeC','2,3,2'),field('indices','Zero-based Z, T, C','1,2,1')],
   run({order,counts,indices}){
     const axes=String(order??'').trim().toUpperCase();
     if(!/^XY(?:ZTC|ZCT|TZC|TCZ|CZT|CTZ)$/.test(axes))throw Error('Use XY followed by Z, T and C exactly once.');
     function parse(raw,min,label){
       const a=String(raw??'').split(',');
       if(a.length!==3)throw Error(label+' needs three comma-separated values in Z,T,C order.');
       return Object.fromEntries(a.map((v,i)=>['ZTC'[i],whole(v,label+' '+'ZTC'[i],min)]));
     }
     const dims=parse(counts,1n,'Axis size'),point=parse(indices,0n,'Plane coordinate');
     let offset=0n,stride=1n;
     for(const axis of axes.slice(2)){
       if(point[axis]>=dims[axis])throw Error(axis+' coordinate is outside its axis.');
       offset+=point[axis]*stride;
       stride*=dims[axis];
     }
     return 'Zero-based IFD index: '+offset+'.\nContiguous plane count: '+stride+'.\nFastest to slowest: '+axes.slice(2).split('').join(', ')+'.';
   },
   expected:'Zero-based IFD index: 11.\nContiguous plane count: 12.\nFastest to slowest: Z, T, C.'}
];
})();
