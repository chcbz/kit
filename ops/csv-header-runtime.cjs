'use strict';

// The shared pack remains the source of truth. These CSV pages only need the
// declaration ranges below, not the rest of the delivery tools.
const id='csv-import-header-collision-review';
const catalogCaptureId='catalog-capture-product-link-review';

const {projectRuntime}=require('./project-runtime.cjs');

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

// Each export comparison has its own examples and issue codes. Only the
// dialect, exact-key join and small field helpers are shared across pages.
const identifier='csv-identifier-roundtrip-review';
const negative='csv-negative-apostrophe-roundtrip-review';
const multiline='csv-multiline-field-roundtrip-review';
const edge='csv-field-edge-space-roundtrip-review';
const csvCommon=[
  ['const rfc=','const frag='],
  ['const f=','function uint('],
  ['function dialect(','const mixedSeparators='],
  ['const csvSampleMatch=','const depotRows='],
];
const pairedCommon=[
  ...csvCommon,
  ['const identifierIssues=','const digitIdentifier='],
  ['function pairCsvExports(','function sharedIdentifierHeadings('],
];
const crm='crm-contact-import-email-overlap-check';
const width='csv-logical-record-width-review';
const repeated='csv-repeated-header-row-review';
const endings='csv-record-terminator-review';
const roundtripRuntimes={
  'ifc-revision-globalid-inventory-review':['ifc-inventory',source=>projectRuntime(source,
    'ifc-revision-globalid-inventory-review','bug-report-evidence-handoff-review',[
      ...csvCommon,['const ifcHead=','const edgeAfter='],
    ],'  ifcTool,')],
  'stripe-payout-report-scope-check':['stripe-scope',source=>projectRuntime(source,
    'stripe-payout-report-scope-check','csvw-positional-header-title-review',[
      ...csvCommon,['const payoutScopeId=','const naMarkerSample='],
    ],'  {id:payoutScopeId,')],
  [width]:['csv-width',source=>projectRuntime(source,width,repeated,[
    ...csvCommon,['const meta=','const rfc='],['function uint(','function json('],
    ['const widthExample=','const lineLocatorChars='],
  ])],
  [repeated]:['csv-repeat',source=>projectRuntime(source,repeated,'csv-record-physical-line-locator',[
    ...csvCommon,['const visidataStockBase=','const signedRangeSample='],
  ])],
  [endings]:['csv-endings',source=>projectRuntime(source,endings,'csv-multiline-field-roundtrip-review',[
    ...csvCommon,['const mixedSeparators=','const widthExample='],
  ],'  recordEndingTool,')],
  [crm]:['crm-email',source=>projectRuntime(source,crm,'csv-import-header-collision-review',[
    ...csvCommon,['const importExisting=','const idExisting='],
  ])],
  [identifier]:['csv-id',source=>projectRuntime(source,identifier,negative,[
    ...csvCommon,['const identifierBefore=','const multilineBefore='],
  ])],
  [negative]:['csv-negative',source=>projectRuntime(source,negative,{marker:'  recordEndingTool,'},[
    ...pairedCommon,['const negativeBefore=','const amountFormatLabels='],
  ])],
  [multiline]:['csv-multiline',source=>projectRuntime(source,multiline,{marker:'  amountScaleTool,'},[
    ...pairedCommon,['const multilineBefore=','const edgeBefore='],
  ])],
  [edge]:['csv-edge',source=>projectRuntime(source,edge,'csv-logical-record-width-review',[
    ...pairedCommon,['const edgeBefore=','const amountScaleFixture='],
    ['const edgeAfter=','const negativeBefore='],
  ])],
};

const sqliteId='sqlite-csv-destination-column-review';
function sqliteRuntime(source){
  return projectRuntime(source,sqliteId,{marker:'  {id:savedMapId,'},[
    ['const f=','function uint('],
    ['function json(','const mixedSeparators='],
    ['const sqliteMapId=','function csvwHeaderFindings('],
  ],'  {id:sqliteMapId,');
}

const directionId='bank-csv-amount-direction-preflight';
function directionRuntime(source){
  return projectRuntime(source,directionId,'csv-bank-date-order-preflight',[
    ...csvCommon,
    ['const amountFormatLabels=','function amountTextIssue('],
    ['const directionId=','function isCalendarDate('],
    ['function bankCentsReader(','function readMonthlyShift('],
    ['function monthShiftSigned(','const bankCutoffId='],
  ],'  {id:directionId,');
}

const copyMatchId='postgres-copy-csv-header-match-review';
const blankId='csv-blank-record-count-review';
function copyMatchRuntime(source){
  return projectRuntime(source,copyMatchId,'csv-identifier-roundtrip-review',[
    ['const f=','function uint('],
    ['function json(','const mixedSeparators='],
    ['function headerRecord(','function csvwHeaderFindings('],
    ['const copyHeaderExample=','const excelCsvDirective='],
  ]);
}
function blankRuntime(source){
  return projectRuntime(source,blankId,'pandas-csv-na-marker-review',[
    ['const rfc=','const frag='],
    ['const f=','function uint('],
    ['function dialect(','const mixedSeparators='],
    ['const blankHeaderSample=','const pandasEofSample='],
    ['const csvSampleMatch=','const depotRows='],
    ['const shortExport=','const headerExample='],
  ]);
}

module.exports={blankId,blankRuntime,copyMatchId,copyMatchRuntime,directionId,directionRuntime,sqliteId,sqliteRuntime,roundtripRuntimes,id,csvHeaderRuntime,catalogCaptureId,catalogCaptureRuntime};
