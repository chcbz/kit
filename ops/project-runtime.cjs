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
  ]).replace(/^ +\/\/ (?:A bounded container-relative lookup\.|Attribute absence is distinct )[^\n]*\n/gm,'');
}


// Both PCB tools use the shared bounded CSV reader. The reference check
// also accepts ASCII POS, while coordinate comparison uses decimal math.
const bomId='pcb-bom-placement-designator-check';
const placementId='pcb-placement-coordinate-readback';
const pcbShared=[
  [' const bail=', ' const wooPairsHeader='],
  [' const pcbCsv=', ' const whole='],
  [' const handoffRows=', ' const labelCase='],
  [' function boundedCsvRecords(', ' const weightHeader='],
];
function bomRuntime(source){
  return projectRuntime(source,bomId,placementId,[
    ...pcbShared,
    [' const placementCsvHeader=', ' function placementDecimal('],
  ]);
}
function placementRuntime(source){
  return projectRuntime(source,placementId,{marker:' ];'},[
    ...pcbShared,
    [' const placementTsvHeader=', ' function kicadBomRows('],
    [' function kicadPlacementRecords(', ' function placementDesignators('],
    [' function placementDecimal(', ' const shippingCases='],
  ]);
}
const pcbRuntimes={
  [bomId]:['pcb-bom',bomRuntime],
  [placementId]:['pcb-placement',placementRuntime],
};

module.exports={projectRuntime,smilId,smilRuntime,pcbRuntimes};
