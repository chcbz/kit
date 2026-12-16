(() => {
'use strict';
const png='https://www.w3.org/TR/png-3/';
const field=(key,label,value,type='text')=>[key,label,value,type];
function integer(value,label,min,max){
  const s=String(value??'').trim();
  if(!/^\d{1,10}$/.test(s)||Number(s)<min||Number(s)>max)throw Error(label+' must be a whole number in '+min+'–'+max+'.');
  return Number(s);
}
const pngMax=2147483647;
const depths={0:[1,2,4,8,16],2:[8,16],3:[1,2,4,8],4:[8,16],6:[8,16]};
function gcd(a,b){while(b)[a,b]=[b,a%b];return a;}
// Read timing and sequence fields without inflating image data.
async function apngDelays(file){
  if(!file.size||file.size>8*1024*1024)throw Error('Select a nonempty APNG up to 8 MiB.');
  const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);
  if(b.length!==file.size||![137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x))throw Error('Expected a complete PNG file.');
  const pairs=[];
  let declared=0,seq=0,idat=false,afterIDAT=false,needsFdAT=false,frameData=false,chunks=0;
  for(let p=8;p<b.length;){
    if(++chunks>20000||p+12>b.length)throw Error('Truncated PNG or more than 20,000 chunks.');
    const size=v.getUint32(p),a=p+8,end=a+size;
    if(end+4>b.length)throw Error('Truncated PNG chunk.');
    const type=String.fromCharCode(...b.subarray(p+4,a));
    if(chunks===1&&(type!=='IHDR'||size!==13))throw Error('Expected a PNG header.');
    if(idat&&type!=='IDAT')afterIDAT=true;
    if(type==='acTL'||type==='fcTL'){
      if(size!==(type==='acTL'?8:26))throw Error('Wrong '+type+' length.');
      let c=-1;
      for(const byte of b.subarray(p+4,end)){
        c^=byte;
        for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);
      }
      if(((c^-1)>>>0)!==v.getUint32(end))throw Error(type+' CRC mismatch. Check the original file.');
    }
    if(type==='acTL'){
      if(declared||idat)throw Error('Expected one acTL before image data.');
      declared=v.getUint32(a);
      if(!declared||declared>500)throw Error('Use an APNG declaring 1–500 frames.');
    }else if(type==='fcTL'){
      if(!declared||(pairs.length&&!frameData))throw Error('Missing animation control or frame data.');
      if(v.getUint32(a)!==seq++)throw Error('APNG sequence gap at fcTL.');
      if(pairs.length>=500)throw Error('More than 500 frame controls.');
      pairs.push(v.getUint16(a+20)+','+v.getUint16(a+22));
      needsFdAT=idat;
      frameData=false;
    }else if(type==='IDAT'){
      if(!declared)throw Error('No acTL before image data. Select an animated PNG.');
      if(afterIDAT)throw Error('Expected consecutive IDAT chunks.');
      idat=true;
      if(pairs.length&&size)frameData=true;
    }else if(type==='fdAT'){
      if(!needsFdAT||size<4||v.getUint32(a)!==seq++)throw Error('Invalid fdAT order or sequence number.');
      if(size>4)frameData=true;
    }else if(type==='IEND'){
      if(size||end+4!==b.length||!idat)throw Error('Expected image data and a final empty IEND.');
      if(declared!==pairs.length)throw Error('acTL declares '+declared+' frame(s), but found '+pairs.length+' fcTL. No total calculated.');
      if(!frameData)throw Error('Missing data for the last animation frame.');
      return pairs.join('\n');
    }
    p=end+4;
  }
  throw Error('Missing PNG end chunk.');
}
const webpRiffSpec='https://www.rfc-editor.org/rfc/rfc9649.html';
const riffExample={size:22,reads:['524946460E00000057454250','4558494601000000','01']};
const riffHex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
const u32=(a,p)=>a[p]+256*a[p+1]+65536*a[p+2]+16777216*a[p+3];
function* webpWalk(size){
  if(!Number.isSafeInteger(size)||size<12||size>4294967294)throw Error('Choose a WebP file between 12 bytes and 4 GiB minus 2 bytes.');
  const top=yield [0,12];
  if(riffHex(top.slice(0,4))!=='52494646'||riffHex(top.slice(8))!=='57454250')throw Error('Missing RIFF/WEBP signature.');
  const limit=8+u32(top,4),stop=Math.min(size,limit),notes=[];
  if(limit<12||limit>4294967294)throw Error('RIFF length is outside WebP limits.');
  if(limit%2)notes.push('RIFF length is odd.');
  if(size<limit)notes.push((limit-size)+' byte(s) missing before the declared end.');
  if(size>limit)notes.push((size-limit)+' trailing byte(s) outside RIFF.');
  let offset=12,count=0;
  while(offset<stop){
    if(count>=1000)throw Error('More than 1,000 top-level chunks; no complete report.');
    if(stop-offset<8){notes.push('Incomplete chunk header at byte '+offset+'.');break;}
    const header=yield [offset,8];
    const length=u32(header,4),next=offset+8+length;
    count++;
    if(header.slice(0,4).some(b=>b<32||b>126))notes.push('Nonprintable chunk identifier at byte '+offset+'.');
    if(next>stop){notes.push('Chunk at byte '+offset+' crosses the readable RIFF boundary.');break;}
    if(length%2){
      if(next===stop){notes.push('Missing odd-length pad at byte '+next+'.');break;}
      const pad=yield [next,1];
      if(pad[0]!==0)notes.push('Nonzero odd-length pad at byte '+next+'. Expected 00, found '+riffHex(pad)+' (hex). Chunk header at byte '+offset+'.');
    }
    offset=next+length%2;
  }
  if(!count&&offset===stop)notes.push('No top-level chunk headers present.');
  return ['Declared file length: '+limit+' bytes; observed: '+size+' bytes.',
    'Top-level chunk headers examined: '+count+'.',...notes.slice(0,60),
    ...(notes.length>60?['Additional findings omitted: '+(notes.length-60)+'.']:[]),
    ...(notes.length?[]:['No top-level boundary or padding findings.']),
    'No image, metadata payload or nested ANMF structure validated.'].join('\n');
}
globalThis.KitPack=[
  {id:'webp-riff-padding-readback',title:'WebP RIFF chunk boundary and padding check',zh:'WebP RIFF 块边界与填充字节核对',
   desc:'Open a local WebP to tell whether the RIFF length, top-level chunk boundaries or odd-size zero padding could explain a metadata read failure. No upload, image decode, or inspection inside ANMF frames.',
   zhDesc:'打开本地 WebP，核对 RIFF 长度、顶层块边界及奇数长度的零填充。文件不上送，不解码图片，不进入 ANMF 帧。',
   evidence:[webpRiffSpec+'#section-2.3',webpRiffSpec+'#section-2.4','https://github.com/Comfy-Org/ComfyUI_frontend/pull/8527','https://github.com/phierru/SnapRescale/issues/92'],
   fields:[field('capture','Local RIFF byte readback',JSON.stringify(riffExample),'area')],
   offlineInvalidFile:'riff-webp-file',
   isFictionalRun({capture}){
     const headers=riffExample.reads.slice(0,2);
     return capture===JSON.stringify({size:22,reads:[...headers,'00']})||
       capture===JSON.stringify({size:21,reads:headers});
   },
   async readLocal(file,canceled=()=>false){
     const reads=[],walk=webpWalk(file.size);
     let step=walk.next();
     while(!step.done){
       if(canceled())throw Error('Local read canceled.');
       const [offset,n]=step.value,bytes=new Uint8Array(await file.slice(offset,offset+n).arrayBuffer());
       if(bytes.length!==n)throw Error('Could not read the expected local bytes.');
       reads.push(riffHex(bytes));step=walk.next(bytes);
     }
     return JSON.stringify({size:file.size,reads});
   },
   run({capture}){
     let record;
     try{record=JSON.parse(capture);}catch{throw Error('Open a local WebP or load the fictional RIFF example.');}
     if(!record||!Array.isArray(record.reads)||record.reads.length>2001)throw Error('Open a local WebP to build a RIFF readback.');
     const walk=webpWalk(record.size);
     let step=walk.next(),i=0;
     while(!step.done){
       const [,n]=step.value,hex=record.reads[i++];
       if(typeof hex!=='string'||hex.length!==2*n||!/^[0-9A-F]+$/.test(hex))throw Error('Incomplete local RIFF readback.');
       step=walk.next(Uint8Array.from(hex.match(/../g),b=>parseInt(b,16)));
     }
     if(i!==record.reads.length)throw Error('Extra records outside the RIFF readback.');
     return step.value;
   },
   expected:'Declared file length: 22 bytes; observed: 22 bytes.\nTop-level chunk headers examined: 1.\nNonzero odd-length pad at byte 21. Expected 00, found 01 (hex). Chunk header at byte 12.\nNo image, metadata payload or nested ANMF structure validated.'},
  {id:'png-ihdr-sample-depth-readback',title:'PNG color type and bit depth check',zh:'PNG 色彩类型与位深组合',
   desc:'Check the numeric IHDR color type and bit depth from a PNG inspector against the PNG specification. Use the reported depth, not total bits per pixel. Does not open or validate the file.',
   zhDesc:'按 PNG 规范核对检查器读出的 IHDR 色彩类型和位深组合。位深不是每像素总位数；不读取或校验文件。',
   evidence:[png+'#11IHDR'],
   fields:[field('color','IHDR color type code','3'),field('depth','IHDR bit depth','16')],
   run({color,depth}){
     const type=integer(color,'Color type',0,255), d=integer(depth,'Bit depth',0,255);
     if(!Object.hasOwn(depths,type))return 'Color type '+type+' is not defined for PNG.';
     const allowed=depths[type], count={0:1,2:3,3:1,4:2,6:4}[type];
     const bits=!allowed.includes(d)?'':type===3?
       ' Stored palette index: '+d+' bits per pixel before packing.':
       ' Stored sample bits per pixel: '+count+' × '+d+' = '+(count*d)+'.';
     return 'Type '+type+' allows '+allowed.join(', ')+'. Depth '+d+(allowed.includes(d)?' is allowed.':' is not allowed.')+
       (type===3?' Indexed PNG also requires PLTE (not checked here).':'')+bits;
   },
   expected:'Type 3 allows 1, 2, 4, 8. Depth 16 is not allowed. Indexed PNG also requires PLTE (not checked here).'},
  {id:'apng-frame-canvas-containment',title:'APNG frame canvas containment',zh:'APNG 帧画布边界核对',
   desc:'Use IHDR canvas dimensions and one fcTL frame rectangle to check whether a submitted animated PNG frame extends off the canvas. Does not check chunk order, default-image rules or decode the image.',
   zhDesc:'用 IHDR 画布和一帧 fcTL 矩形核对 APNG 帧是否超界；不核查块顺序、默认图规则，也不解码。',
   evidence:[png+'#fcTL-chunk'],
   fields:[field('canvasW','Canvas width','640'),field('canvasH','Canvas height','480'),
     field('x','Frame x offset','600'),field('y','Frame y offset','420'),field('w','Frame width','48'),field('h','Frame height','60')],
   run({canvasW,canvasH,x,y,w,h}){
     const a=integer(canvasW,'Canvas width',1,pngMax),b=integer(canvasH,'Canvas height',1,pngMax);
     const r=integer(x,'X offset',0,pngMax)+integer(w,'Frame width',1,pngMax);
     const z=integer(y,'Y offset',0,pngMax)+integer(h,'Frame height',1,pngMax);
     const line=(axis,left)=>axis+': '+(left<0?'extends '+(-left)+' px beyond canvas.':left+' px remaining.');
     return line('Right',a-r)+'\n'+line('Bottom',b-z);
   },
   expected:'Right: extends 8 px beyond canvas.\nBottom: 0 px remaining.'},
  {id:'apng-frame-delay-readback',title:'APNG frame delay total readback',zh:'APNG 帧延迟总时长核对',
   desc:'Total the declared fcTL delays for one animation play using one comma-separated numerator,denominator pair per line. A zero denominator means 100; zero numerator playback depends on the viewer. Not a playback measurement.',
   zhDesc:'按行粘贴逗号分隔的 fcTL 延迟分子、分母，汇总一次播放的声明时长。零分母按 100，零分子可能被播放器钳制；不是播放实测。',
   evidence:[png+'#fcTL-chunk'],
   fields:[field('pairs','fcTL delay pairs: numerator,denominator','3,100\n7,0\n1,3','area')],
   readLocal:apngDelays,
   isFictionalRun({pairs}){return String(pairs).replace(/\s+/g,' ').trim()==='10,100 10,100';},
   run({pairs}){
     const raw=String(pairs??'');
     if(raw.length>10000)throw Error('Use up to 10,000 characters.');
     const rows=raw.split(/\r\n?|\n/).map((line,i)=>[line.trim(),i+1]).filter(([line])=>line);
     if(!rows.length||rows.length>500)throw Error('Supply 1–500 frame delay pairs.');
     let n=0n,d=1n,zero=0;
     for(const [line,i] of rows){
       const cells=line.split(',');
       if(cells.length!==2)throw Error('Line '+i+' needs a numerator,denominator pair.');
       const a=BigInt(integer(cells[0],'Line '+i+' numerator',0,65535));
       const b=BigInt(integer(cells[1],'Line '+i+' denominator',0,65535)||100);
       if(!a)zero++;
       n=n*b+a*d;d*=b;
       const divisor=gcd(n,d);n/=divisor;d/=divisor;
     }
     const rounded=(2n*n*1000n+d)/(2n*d);
     return 'Declared delay for one play: '+rounded/1000n+'.'+String(rounded%1000n).padStart(3,'0')+' s across '+rows.length+' frame(s).'+
       (zero?'\nZero numerator: '+zero+' frame(s); actual playback time can differ.':'');
   },
   expected:'Declared delay for one play: 0.433 s across 3 frame(s).'},
  {id:'webp-vp8x-canvas-readback',title:'WebP VP8X canvas area readback',zh:'WebP VP8X 画布面积核对',
   desc:'Read the first 30 bytes of an extended WebP locally or enter the VP8X minus-one fields. Check canvas dimensions and area without decoding frames.',
   zhDesc:'本地读取扩展 WebP 的前 30 字节，或输入 VP8X 宽高减一字段，检查画布尺寸和面积上限，不解码图像帧。',
   evidence:['https://developers.google.com/speed/webp/docs/riff_container#extended_header'],
   fields:[field('wm','VP8X canvas width minus one','65535'),field('hm','VP8X canvas height minus one','65535')],
   run({wm,hm}){
     const w=integer(wm,'Width minus one',0,16777215)+1,h=integer(hm,'Height minus one',0,16777215)+1;
     const area=w*h;
     return 'Canvas: '+w+' × '+h+' px.\nArea: '+area+' px; '+(area>4294967295?'exceeds limit by '+(area-4294967295):'within limit')+' (limit 4294967295).';
   },
   expected:'Canvas: 65536 × 65536 px.\nArea: 4294967296 px; exceeds limit by 1 (limit 4294967295).'}
];
})();
