'use strict';

// Keep a single source for each tool and its examples. Require every
// selected declaration boundary to exist exactly once in the shared pack.
function projectRuntime(source,toolId,nextId,ranges,startMarker="  {id:'"+toolId+"',"){
  function startOf(prefix){
    const marker='\n'+prefix,index=source.indexOf(marker);
    if(index<0||source.indexOf(marker,index+1)>=0)
      throw Error('Expected one boundary for '+toolId+': '+prefix);
    return index+1;
  }
  function between(first,last){
    const a=startOf(first),b=startOf(last);
    if(b<=a)throw Error('Runtime boundaries are out of order for '+toolId+': '+first);
    return source.slice(a,b);
  }
  const endMarker=typeof nextId==='string'?"  {id:'"+nextId+"',":nextId.marker;
  const definition=between(startMarker,endMarker)
    .trim().replace(/,$/,'');
  return "(() => {\n'use strict';\n"+ranges.map(([first,last])=>between(first,last)).join('')+
    'globalThis.KitPack = [\n'+definition+'\n];\n})();\n';
}

const smilId='epub-smil-audio-clip-continuity-review';
function smilRuntime(source){
  return projectRuntime(source,smilId,'epub-opf-manifest-zip-member-review',[
    ['const spec=','function rows('],
    ['const opfNS=','const navSample='],
    ['const elementChildren=','const coverFixture='],
    ['function relativeOpfMember(','function coverReport('],
    ['const smilNs=','globalThis.KitPack='],
  ]);
}

module.exports={projectRuntime,smilId,smilRuntime};
