'use strict';

// The shared pack remains the source of truth. These CSV pages only need the
// declaration ranges below, not the rest of the delivery tools.
const id='csv-import-header-collision-review';
const catalogCaptureId='catalog-capture-product-link-review';

function projectRuntime(source,toolId,nextId,ranges){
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
  const definition=between("  {id:'"+toolId+"',","  {id:'"+nextId+"',")
    .trim().replace(/,$/,'');
  return "(() => {\n'use strict';\n"+ranges.map(([first,last])=>between(first,last)).join('')+
    'globalThis.KitPack = [\n'+definition+'\n];\n})();\n';
}

function csvHeaderRuntime(source){
  return projectRuntime(source,id,'ibkr-flex-section-structure-review',[
    ['const rfc=','const frag='],
    ['const f=','function uint('],
    ['function dialect(','const mixedSeparators='],
    ['const csvSampleMatch=','const depotRows='],
    ['const sectionCode=','const flexIssue='],
    ['const headerExample=','const sqliteMapId='],
    ['function headerRecord(','const headerPrefix='],
    ['const excelCsvDirective=','function stringColumn('],
  ]);
}

function catalogCaptureRuntime(source){
  return projectRuntime(source,catalogCaptureId,'shopify-product-csv-blank-overwrite-review',[
    [' const bail=',' const wooPairsHeader='],
    [' function boundedCsvRecords(',' const weightHeader='],
    [' const captureHeader=',' const skuDemo='],
    [' const captureIssues=',' const pageCaptureHeader='],
    [' function compareCapture(',' function variantCsvRows('],
  ]);
}

module.exports={id,csvHeaderRuntime,catalogCaptureId,catalogCaptureRuntime};
