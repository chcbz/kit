'use strict';
// Read only box headers and selected table fields; never load media data.
globalThis.KitMp4SyncTable=async function(file,canceled=()=>false){
  if(!Number.isSafeInteger(file.size)||file.size<8)throw Error('Open an ordinary MP4 file with a complete box header.');
  const read=async(at,n)=>{
    if(canceled())throw Error('The selected file changed.');
    if(at+n>file.size)throw Error('The MP4 metadata is incomplete.');
    const bytes=await file.slice(at,at+n).arrayBuffer();
    if(bytes.byteLength!==n)throw Error('Could not read the full MP4 metadata field.');
    return new DataView(bytes);
  };
  const four=(view,i)=>String.fromCharCode(...[0,1,2,3].map(v=>view.getUint8(i+v)));
  let walked=0;
  async function boxes(parent){
    const rows=[];
    for(let offset=parent.start;offset<parent.end;){
      if(++walked>384)throw Error('Stopped after 384 box headers. No partial result.');
      if(parent.end-offset<8)throw Error('A box header is incomplete inside its parent.');
      const head=await read(offset,8),type=four(head,4),n=head.getUint32(0);
      const header=n===1?16:8;
      if(parent.end-offset<header)throw Error('A large box header is incomplete.');
      const declared=n===1?(await read(offset+8,8)).getBigUint64(0):n===0&&parent.top?BigInt(parent.end-offset):BigInt(n);
      if(declared<BigInt(header)||declared>BigInt(parent.end-offset))throw Error('A declared box does not fit inside its parent.');
      const end=offset+Number(declared);
      rows.push({type,start:offset+header,end});offset=end;
    }
    return rows;
  }
  const one=(rows,type,optional=false)=>{
    const hits=rows.filter(x=>x.type===type);
    if(hits.length>1||!hits.length&&!optional)throw Error('Expected a single '+type+' box at the required level.');
    return hits[0];
  };
  const payload=(box,n)=>{
    if(box.end-box.start<n)throw Error('The '+box.type+' box lacks its required metadata fields.');
    return read(box.start,n);
  };
  const top=await boxes({start:0,end:file.size,top:true}),movie=one(top,'moov');
  const movieChildren=await boxes(movie);
  if(top.some(x=>x.type==='moof')||movieChildren.some(x=>x.type==='mvex'))
    throw Error('Fragmented MP4 is not supported by this sample-table check.');
  const video=[];
  for(const track of movieChildren.filter(x=>x.type==='trak')){
    const media=await boxes(one(await boxes(track),'mdia'));
    const handler=await payload(one(media,'hdlr'),12);
    if(four(handler,8)==='vide')video.push(media);
  }
  if(video.length!==1)throw Error('This check requires exactly one video track.');
  const table=await boxes(one(await boxes(one(video[0],'minf')),'stbl'));
  const sizes=table.filter(x=>x.type==='stsz'||x.type==='stz2');
  if(sizes.length!==1)throw Error('Expected exactly one stsz or stz2 sample-size table in the video track.');
  const sizeTable=await payload(sizes[0],12);
  if(sizeTable.getUint32(0)!==0)throw Error('Unsupported sample-size box version or flags.');
  const count=sizeTable.getUint32(8),sync=one(table,'stss',true);
  const compact=sizes[0].type==='stz2',width=sizeTable.getUint8(7);
  if(compact&&(![4,8,16].includes(width)||sizeTable.getUint32(4)>>>8))throw Error('Unsupported compact sample-size fields.');
  const sizeBytes=compact?Math.ceil(count*width/8):sizeTable.getUint32(4)?0:count*4;
  if(sizes[0].end-sizes[0].start!==12+sizeBytes)throw Error('The sample-size count does not match its stated box length.');
  // A valid sync ordinal is bounded by the size table, but the timing
  // table offers an independent declaration of the number of samples.
  const timingBoxes=table.filter(row=>row.type==='stts');
  let timing=null,runs;
  if(timingBoxes.length){
    const t=timingBoxes[0], length=t.end-t.start;
    timing='invalid';
    if(timingBoxes.length===1&&length>=8){
      const head=await read(t.start,8), rows=head.getUint32(4);
      if(head.getUint32(0)===0&&length===8+rows*8){
        if(rows>16000)timing='limit';
        else{
          const values=await read(t.start+8,rows*8);
          runs=values;
          timing=0;
          for(let i=0;i<rows;i++){
            const n=values.getUint32(i*8);
            if(!n){timing='invalid';break;}
            timing+=n;
          }
        }
      }
    }
  }
  if(!sync)return {count,points:null,timing};
  const full=await payload(sync,8);
  if(full.getUint32(0)!==0)throw Error('Unsupported stss version or flags.');
  const entries=full.getUint32(4);
  if(sync.end-sync.start!==8+entries*4)throw Error('The stss row count does not match its stated box length.');
  if(entries>16000)throw Error('This checker reads at most 16,000 explicit sync rows.');
  const values=await read(sync.start+8,entries*4);
  const points=Array.from({length:entries},(_,i)=>values.getUint32(i*4));
  const result={count,points,timing};
  if(entries&&Number.isSafeInteger(timing)){
    // Keep the original row order even for decreasing or repeated ordinals.
    const preview=points.slice(0,5).map(()=>null);
    let prior=0,tick=0n;
    for(let offset=0;offset<runs.byteLength;offset+=8){
      const n=runs.getUint32(offset),delta=BigInt(runs.getUint32(offset+4));
      for(let i=0;i<preview.length;i++){
        const sample=points[i];
        if(sample>count||sample<=prior||sample>prior+n)continue;
        const start=tick+BigInt(sample-prior-1)*delta;
        preview[i]=[String(start),String(start+delta)];
      }
      prior+=n;
      tick+=BigInt(n)*delta;
    }
    result.preview=preview;
  }
  return result;
};
