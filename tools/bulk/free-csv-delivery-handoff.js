(() => {
'use strict';
const model='https://www.w3.org/TR/tabular-data-model/';
const meta='https://www.w3.org/TR/tabular-metadata/';
const rfc='https://www.rfc-editor.org/rfc/rfc4180.html';
const frag='https://www.rfc-editor.org/rfc/rfc7111.html';
const f=(key,label,value,type='text')=>[key,label,value,type];
function uint(raw,label,lo=1,hi=10000000){
  const s=String(raw??'').trim();
  if(!/^\d{1,12}$/.test(s)||Number(s)<lo||Number(s)>hi)throw Error(label+' expects an integer from '+lo+' through '+hi+'.');
  return Number(s);
}
function json(raw,label){
  try{return JSON.parse(String(raw??''));}catch(_){throw Error('Use JSON for '+label+'.');}
}
function array(a,label,valid,allowEmpty=false,max=1000){
  if(!Array.isArray(a)||(!allowEmpty&&!a.length)||a.length>max||!a.every(valid))throw Error('Invalid '+label+' array (up to '+max+' items).');
  return a;
}
const str=x=>typeof x==='string';
function dialect(raw){
  const d=String(raw??'').trim();
  if(!['comma','semicolon','tab'].includes(d))throw Error('Choose comma, semicolon, or tab.');
  return {comma:',',semicolon:';',tab:'\t'}[d];
}
function records(raw,d=',',capture=false,headerOnly=false,spanColumn=0,preserveBreaks=false,limit=140000,
                 {recordLimit=5000,trackBlankLines=false,trackSyntaxPosition=false,firstPhysicalLine=1,onBreak,onQuotedSeparator}={}){
  const source=String(raw??'');
  const s=firstPhysicalLine===1?source.replace(/^\ufeff/,''):source;
  if(!s.length||s.length>limit)throw Error('Paste a nonempty CSV excerpt of at most '+limit.toLocaleString('en-US')+' characters.');
  const rows=[];let start=firstPhysicalLine,line=firstPhysicalLine,fields=1,state=0,active=false,cell='',cells=[];
  let lineOffset=0,fieldLine=firstPhysicalLine,fieldColumn=1,span=null;
  const selected=Array.isArray(spanColumn)?new Set(spanColumn):null;
  let spans=selected?Object.create(null):null;
  const append=x=>{if(capture)cell+=x;};
  const field=offset=>{
    if(capture){cells.push(cell);cell='';}
    if(fields===spanColumn||selected?.has(fields)){
      const position={fromLine:fieldLine,fromColumn:fieldColumn,toLine:line,toColumn:offset-lineOffset+1};
      if(selected)spans[fields]=position;else span=position;
    }
  };
  const error=(why,inspectLine=line,quoteIndex)=>{
    const fault=Error('Physical line '+line+': '+why);
    if(trackSyntaxPosition)fault.csvSyntaxPosition={startLine:start,inspectLine,detectedLine:line};
    if(trackSyntaxPosition&&quoteIndex!==undefined){
      const prefix=s.slice(lineOffset,quoteIndex);
      fault.quotePoint={bytes:new TextEncoder().encode(prefix).length+1,characters:Array.from(prefix).length+1,bare:state===1};
    }
    throw fault;
  };
  const row=offset=>{
    field(offset);
    rows.push({start,end:line,fields,...(capture?{cells}:{}),...(capture||trackBlankLines?{blankLine:!active}:{}),
      ...(selected?{spans}:spanColumn?{span}:{})});
    cells=[];
    span=null;
    if(selected)spans=Object.create(null);
    if(rows.length>recordLimit)throw Error('Use a file or excerpt of at most '+recordLimit.toLocaleString('en-US')+' records.');
    fields=1;state=0;active=false;
  };
  for(let i=0;i<s.length;i++){
    const x=s[i],eol=x==='\r'||x==='\n';
    if(state===2){
      if(x==='"'){if(s[i+1]==='"'){append('"');i++;}else state=3;}
      else if(eol){const crlf=x==='\r'&&s[i+1]==='\n';onBreak?.(crlf?'CRLF':x==='\r'?'CR':'LF',line,rows.length+1,true);append(preserveBreaks?(crlf?'\r\n':x):'\n');if(crlf)i++;line++;lineOffset=i+1;}
      else {if(x===d)onQuotedSeparator?.(rows.length);append(x);}
      continue;
    }
    if(eol){
      onBreak?.(x==='\r'?(s[i+1]==='\n'?'CRLF':'CR'):'LF',line,rows.length+1,false);
      row(i);
      if(headerOnly)return rows;
      if(x==='\r'&&s[i+1]==='\n')i++;
      line++;start=line;lineOffset=i+1;fieldLine=line;fieldColumn=1;continue;
    }
    active=true;
    if(x===d){field(i);fields++;fieldLine=line;fieldColumn=i-lineOffset+2;state=0;continue;}
    if(state===3)error('Unexpected text after a closing quote.',line,i-1);
    if(x==='"'){
      if(state===1)error('Quote inside an unquoted field.',line,i);
      state=2;continue;
    }
    append(x);state=1;
  }
  if(state===2)error('Quoted field is not closed in the excerpt.',fieldLine);
  if(active)row(s.length);
  return rows;
}
const mixedSeparators='key,note\n1,"alpha\nbeta"\r\n2,gamma\r\n3,delta';
const consistentSeparators='key,note\r\n1,"alpha\nbeta"\r\n2,gamma\r\n3,delta';
function auditSeparators({data,delimiter='comma',expectedEnding='CRLF'}){
  const src=String(data??'');
  if(!src.replace(/^\ufeff/,'').length||src.includes('\0'))throw Error('Open a nonempty UTF-8 CSV file.');
  if(!['CRLF','LF','CR'].includes(expectedEnding))throw Error('Choose CRLF, LF, or CR as the required record ending.');
  const outer={CRLF:0,LF:0,CR:0},inner={CRLF:0,LF:0,CR:0},findings=[];
  const rows=records(src,dialect(delimiter),false,false,0,false,140000,{
    onBreak(kind,line,record,quoted){
      (quoted?inner:outer)[kind]++;
      if(!quoted&&kind!==expectedEnding)findings.push([record,line,kind,expectedEnding]);
    }
  });
  return {outer,inner,findings,records:rows.length,unterminated:Number(!/[\r\n]$/.test(src))};
}
const recordEndingTool={
  id:'csv-record-terminator-review',title:'CSV record line-ending check',zh:'CSV 记录行尾核对',
  desc:'Find CSV record endings that differ from the importer’s required style. Separate line breaks inside quoted values from record endings. Open the original file locally; no changes or uploads.',
  zhDesc:'定位与导入要求不符的 CSV 记录行尾，区分引号字段内部换行和记录分隔。原始文件只在本机读取，不修改、不上传。',
  evidence:[rfc+'#section-2','https://github.com/imicroseq/portal-ui/issues/521','https://github.com/sonata-project/exporter/pull/720'],
  fields:[f('data','Original file preview (line endings are not displayed)',mixedSeparators,'area'),
    f('delimiter','Field separator','comma'),f('expectedEnding','Required record ending','CRLF')],
  rawCsvFields:['data'],requiresRawCsv:()=>true,
  rawCsvExample:{data:mixedSeparators},rawCsvMissingMessage:'Open the original CSV from this device or load the fictional example. Pasted text cannot preserve the original line endings.',
  holdFailedFileInputs:true,discardPriorOnFile:true,
  validateCsvFile(_key,text){if(!text.length||text.length>140000||text.includes('\0'))throw Error('Open UTF-8 CSV of at most 140,000 characters.');},
  isFictionalRun:({data})=>[mixedSeparators,consistentSeparators].includes(String(data??'').replace(/^\ufeff/,'')),
  consistentSeparators,
  run(input){
    const {outer,inner,findings,records,unterminated}=auditSeparators(input);
    const counts=x=>['CRLF','LF','CR'].map(k=>k+' '+x[k]).join(' · ');
    return ['Logical records (including header if present): '+records+'.','Record endings: '+counts(outer)+'.',
      'Inside quoted fields (not record endings): '+counts(inner)+'.',
      'Final record without a terminator: '+(unterminated?'yes (not counted as a mismatch)':'no')+'.',
      'Mismatched record endings: '+findings.length+'.',
      ...findings.slice(0,100).map(([n,line,seen,wanted])=>'Record '+n+' ends on physical line '+line+': '+seen+'; expected '+wanted+'.'),
      ...(findings.length>100?['Showing first 100 mismatches. The CSV includes all positions.']:[])].join('\n');
  },
  reviewCsv(input){return ['record,physical_end_line,observed,expected',...auditSeparators(input).findings.map(x=>x.join(','))].join('\r\n')+'\r\n';},
  expected:'Logical records (including header if present): 4.\nRecord endings: CRLF 2 · LF 1 · CR 0.\nInside quoted fields (not record endings): CRLF 0 · LF 1 · CR 0.\nFinal record without a terminator: yes (not counted as a mismatch).\nMismatched record endings: 1.\nRecord 1 ends on physical line 1: LF; expected CRLF.'
};
const widthExample='id,note,units\nA,ready,1\nB,"first\nsecond",2,extra\nC,hold';
const oneColumnExercise='id;name;note\nA;box;\nB;bag\nC;basket;ok';
function widthAlternatives(data,delimiter){
  const hints=[];
  for(const mode of ['comma','semicolon','tab']){
    if(mode===delimiter||!data.includes(dialect(mode)))continue;
    let alternate;
    try{alternate=records(data,dialect(mode));}catch{continue;}
    const first=alternate[0].fields;
    if(first===1||alternate.length<2)continue;
    const different=alternate.filter(row=>row.fields!==first);
    const row=different[0];
    hints.push(mode[0].toUpperCase()+mode.slice(1)+' instead: '+first+' fields in record 1.'+
      (row?'\n  Different widths vs record 1: '+different.length+'.\n  First difference: record '+(alternate.indexOf(row)+1)+
       ' (line '+row.start+'): '+row.fields+(row.fields===1?' field.':' fields.'):'\n  All '+alternate.length+' records have that width.'));
  }
  if(!hints.length)return '';
  return '\nEach record has one field with the selected separator.\n'+hints.join('\n')+
    '\nConfirm the separator with the exporter.\nSelect it and run again to update the exceptions CSV.';
}
const quotedTask='task,start,end,days,progress\n"Draft, revise",2027-02-01,2027-02-03,2,60\nPrint,2027-02-04,2027-02-05,1,25';
const unquotedTask=quotedTask.replaceAll('"','');
const quotedHeading='"plan; region\ncode",visits,orders\nA,12,3\nB,16,4';
const quotedMemo='code,memo\n7,"pack; seal;\nlabel; weigh;\nscan; ship;"\n8,done';
function widthSeparatorHints(data,selected,wanted){
  const hints=[];
  for(const mode of ['comma','semicolon','tab']){
    const separator=dialect(mode);
    if(separator===selected||!String(data).includes(separator))continue;
    let other;
    try{other=records(data,separator);}catch{continue;}
    const width=other[0]?.fields;
    if(other.length<2||width<2||other.some(r=>r.fields!==width))continue;
    if(String(wanted??'').trim()&&Number(wanted)!==width)continue;
    hints.push(mode[0].toUpperCase()+mode.slice(1)+' gives '+width+' fields in each of '+other.length+' logical records.');
  }
  return hints;
}
function widthReview({data,delimiter,wanted}){
  const selected=dialect(delimiter),inside=[];
  let rows;
  try{
    rows=records(data,selected,false,false,0,false,140000,{
      trackSyntaxPosition:true,
      onQuotedSeparator(i){inside[i]=(inside[i]||0)+1;}
    });
  }catch(error){
    // Keep the chosen dialect authoritative. A failed parse never becomes an export.
    if(!error.csvSyntaxPosition)throw error;
    const hints=widthSeparatorHints(data,selected,wanted);
    if(hints.length===1)error.message+=' '+hints[0]+' Confirm the separator with the exporter, then select it and run again.';
    throw error;
  }
  const expected=String(wanted??'').trim()?uint(wanted,'Expected fields',1,100000):rows[0].fields;
  const findings=rows.flatMap(({start,end,fields},i)=>fields===expected?[]:[{record:i+1,start,end,fields}]);
  // A literal split is comparable to a whole record only on one physical line.
  const affected=rows.flatMap((r,i)=>inside[i]&&r.start===r.end?[i]:[]);
  const first=affected[0],sample=rows[first];
  const splitHint=sample?'\nSingle-line records with quoted separators: '+affected.length+
    '. First: record '+(first+1)+' (line '+sample.start+'). Parsed fields: '+sample.fields+
    '; splitting on every separator gives '+(sample.fields+inside[first])+'. Use a quote-aware reader.':'';
  return {total:rows.length,expected,findings,splitHint,allSingle:rows.every(row=>row.fields===1)};
}
const lineLocatorChars=1000000, lineLocatorRecords=50000;
function recordAtPhysicalLine(rows,line){
  // Records are in ascending physical order, with no overlapping spans.
  let lo=0,hi=rows.length;
  while(lo<hi){
    const mid=Math.floor((lo+hi)/2);
    if(rows[mid].end<line)lo=mid+1;
    else hi=mid;
  }
  return lo<rows.length&&rows[lo].start<=line?lo:-1;
}
function locateRecords({data,where,delimiter='comma',firstOriginalLine}){
  const raw=String(data??''),mode=String(delimiter??'');
  if(raw.includes('\0'))throw Error('Use UTF-8 CSV text, not a spreadsheet or binary file.');
  if(raw.length-Number(raw.startsWith('\ufeff'))>lineLocatorChars)throw Error('Paste a nonempty CSV excerpt of at most 1,000,000 characters.');
  const lookup=String(where??'').trim();
  // A parser may number logical records instead of physical lines.
  // Keep both interpretations explicit; never extract numbers from arbitrary logs.
  const pair=/^([0-9]{1,7})$/i.exec(lookup);
  const diagnostic=/^(?:(?:pandas\.errors\.)?ParserError: )?(?:Error tokenizing data\. C error: )?Expected [0-9]{1,7} fields? in line ([0-9]{1,7}), saw [0-9]{1,7}\.?$/i.exec(lookup);
  const fastCsv=/^Record ([0-9]{1,7}) has [0-9]{1,7} fields?, but first record had [0-9]{1,7} fields?\.?$/i.exec(lookup);
  // Go encoding/csv ErrFieldCount identifies the physical start of the record.
  const goWidth=/^record on line ([0-9]{1,7}): wrong number of fields$/.exec(lookup);
  const goQuote=/^(?:record on line ([1-9]\d{0,6}); )?parse error on line ([1-9]\d{0,6}), column ([1-9]\d{0,6}): (bare " in non-quoted-field|extraneous or missing " in quoted-field)$/.exec(lookup);
  if(goQuote?.[1]&&Number(goQuote[1])>=Number(goQuote[2]))throw Error('The Go record start must precede the cited error line.');
  const compare=pair||diagnostic||fastCsv;
  // An EOF tokenization diagnostic is a request to inspect the quoting,
  // not a one-based lookup. A multiline field can put the opener on a later line.
  const eof=/^(?:(?:pandas\.errors\.)?ParserError: )?(?:Error tokenizing data\. C error: )?EOF inside string starting at row [0-9]{1,12}\.?$/i.test(lookup)||
    /^(?:(?:(?:pandas\.errors\.)?ParserError|_?csv\.Error): )?unexpected end of data$/i.test(lookup);
  const queries=eof||goQuote?[]:goWidth?['line='+goWidth[1]]:compare?['line='+compare[1],'record='+compare[1]]:
    lookup?lookup.split(/[,\r\n]+/).map(s=>s.trim()):[];
  if(queries.length>100)throw Error('Look up at most 100 positions at a time.');
  const positions=queries.map(query=>{
    const m=/^(record|line|data|nonblank-data)=(\d{1,7})$/.exec(query);
    if(!m)throw Error('Use record=N, line=N, data=N or nonblank-data=N with a positive integer. Enter one number alone to compare line and record. Separate positions with commas or newlines.');
    return [m[1],uint(m[2],'Lookup position')];
  });
  const headerExcluded=positions.some(([kind])=>kind==='data'||kind==='nonblank-data');
  const first=String(firstOriginalLine??'').trim();
  const offset=first?uint(first,'First original line',2,9999999)-1:0;
  if(offset&&(headerExcluded||mode.startsWith('excel-')))
    throw Error('For an excerpt starting after line 1, use line=N or record=N and a plain separator. A header or Excel sep= declaration cannot be inferred.');
  const plainSeparatorDirective=!mode.startsWith('excel-')&&leadingExcelCsvDirective.test(raw);
  if(headerExcluded&&plainSeparatorDirective){
    throw Error('The first line looks like an Excel sep= directive. For header-relative lookups, choose the matching “Allow leading Excel sep=” mode. If it is a literal header, quote the sep= field.');
  }
  const layout=mode.startsWith('excel-')?csvHeaderLayout(raw,mode,true):{data:raw,sep:mode==='pipe'?'|':dialect(mode),lineOffset:0};
  let a;
  try{
    a=records(layout.data,layout.sep,false,false,0,false,lineLocatorChars,
      {recordLimit:lineLocatorRecords,trackBlankLines:true,trackSyntaxPosition:true,firstPhysicalLine:layout.lineOffset+1});
  }catch(error){
    if(goQuote&&error.csvSyntaxPosition){
      const {startLine,detectedLine}=error.csvSyntaxPosition,q=error.quotePoint;
      const same=q&&q.bare===goQuote[4].startsWith('bare')&&q.bytes===Number(goQuote[3])&&
        detectedLine+offset===Number(goQuote[2])&&startLine+offset===Number(goQuote[1]||goQuote[2]);
      const point=q?'Local quote: UTF-8 byte column '+q.bytes+', Unicode code point '+q.characters+' (both 1-based). ':'';
      error.message=(same?'Go quote position matches. ':'Go position not confirmed. ')+point+error.message;
    }
    if(eof&&error.csvSyntaxPosition)error.message='Checked CSV quoting independently of parser row numbers. '+error.message;
    if(offset&&error.csvSyntaxPosition)error.message='In the excerpt: '+error.message;
    throw error;
  }
  if(offset+(a.at(-1)?.end??0)>9999999)throw Error('The last original line must be at most 9,999,999.');
  if(headerExcluded&&a[0]?.blankLine)throw Error('Header-relative lookups require the header in source record 1, not a leading blank line.');
  const nonblank=positions.some(([kind])=>kind==='nonblank-data')?a.flatMap((row,i)=>i>0&&!row.blankLine?[i]:[]):[];
  const results=positions.map(([kind,n])=>{
    const i=kind==='record'?n-1:kind==='data'?n:kind==='nonblank-data'?(nonblank[n-1]??-1):recordAtPhysicalLine(a,n-offset);
    return {kind,n,record:i+1,row:a[i]};
  });
  const blanks=a.reduce((n,row)=>n+Number(row.blankLine),0);
  const multiline=a.reduce((n,row)=>n+Number(row.end>row.start),0);
  const summary=(offset?'Excerpt':'Source')+' records: '+a.length+'; physically blank records: '+blanks+'. '+
    (offset?'Header-relative count unavailable in an excerpt starting after line 1.':
      plainSeparatorDirective?'Header-relative count unavailable: the first line looks like an Excel sep= declaration. Choose the matching “Allow leading Excel sep=” mode, or quote the sep= field if it is a literal header.':
      a[0]?.blankLine?'Header-relative count unavailable: source record 1 is blank.':
      'If record 1 is the header: '+(a.length-1)+' data records ('+(a.length-1-blanks)+' excluding physically blank records).')+
    ' Physical lines: '+(a.at(-1)?.end??0)+'; records spanning multiple lines: '+multiline+'.'+
    (layout.lineOffset?' Physical line 1 is the Excel sep= declaration, not a CSV record.':'')+
    (offset?' Original physical lines covered: '+(offset+1)+'–'+(offset+a.at(-1).end)+'. Record numbers are relative to the excerpt.':'');
  return {results,summary:goQuote?'No quote error found with this separator. Check excerpt boundaries and Go reader settings. No position confirmed.\n'+summary:eof?'No unclosed field found in this input with the selected separator. Check the original file, excerpt boundaries and parser settings. No parser row number was used as a physical line.\n'+summary:summary,hasDirective:layout.lineOffset===1,offset};
}
const blankHeaderSample='\nid,qty\nA,3';
const blankRecordSample='id,notes\na,"start\n\nend"\n\n,\n"",""\n ,  \nb,done';
const pandasEofSample='id,note,status\n1,"top\nbottom",done\n2,"left\nright","open\n3,done,ok';
const pandasEofFixed=pandasEofSample.replace('"open\n','"open"\n');
const copyEndSample='day,notes\n1,"top\nbottom"\n2,"done\nlate",extra';
const lineLocatorSample='day,notes\n1,"top\nbottom"\n2,done';
const offsetLocatorSample='2401,plain row\n2402,another row\n2403,"note starts here\ndiagnostic line inside the note\nnote ends here"\n2406,following row';
const lineLocatorPipeSample='sep=|\nid|note\n1|"Blue|green\ncontinued"\n2|done';
const lineLocatorExcelSample='sep=;\nid;memo\n1;"Example note\ncontinued"\n2;done';
const messageLocatorSample='guid,text,earlier_text\nfiction-01,"Morning, Ada!\n\nHe said ""ready"".","First draft\nSecond draft\nEnd of draft"\nfiction-02,All set,';
const rustLocatorSample='id,notes\n6,"a\n\nb"\n8,ready';
const rapidcsvLocatorSample='id,notes\n1,"top\n\nbottom"\n\n2,top\\nbottom';
const boundaryLocatorSample='id,note,tag\n1,"said ""hi""\ncontinued",\n2,"",done\n3,plain,';
const visidataStockBase='sku,bin,count\nT-11,"notes\nsku,bin,count",5';
const visidataStockRows=visidataStockBase+'\n"sku","bin","count"\nT-12,B-02,0\ncount,sku,bin\nT-13,B-03,2';
const visidataStockControl=visidataStockBase+'\nT-12,B-02,0\nT-13,B-03,2';
const signedAmountSample='date,description,amount\n2026-01-03,"Groceries\ncredit",12.50\n2026-01-04,Bus,bad\n2026-01-05,Refund,-1.234\n2026-01-06,Parking,"5,25"';
const signedRangeSample='amount\n9999999999.99\n-9999999999.99\n10000000000.00\n-10000000000.00\n000000000001.23';
const splitAmountSample='memo,debit,credit\n"Coffee\nmeeting",4.25,0\nAdjustment,1.00,2.00\nPending,0.00,\nRefund,,5.00\nBuy,-1.00,';
const signedFrenchAmountSample='memo;amount\n"Fictional\nexpense";-1\u202f234,56\nRefund;2\u00a0345,67\nBad group;12 34,56\nWrong decimal;1 234.56';
const splitFrenchAmountSample='memo;debit;credit\n"Fictional\nexpense";1\u202f234,56;0,00\nRefund;;2\u00a0345,67\nBad group;12 34,56;\nConflicting;1 234,56;2,00';
const bankDateSample='memo;posted\n"Fictional\npurchase";13/04/2026\nAmbiguous;03/04/2026\nOpposite;04/13/2026\nImpossible;31/04/2026\nMixed;2026-04-14\nSymmetric;04/04/2026';
const bankDateMonthlySample='memo;posted;amount\nFictional deposit;04/10/2026;780.00\nFictional refund;06/10/2026;-125.00';
const lateAnchor='posted;memo\n04/07/2026;First\n19/04/2026;"Second\npayment"';
const mixedAnchors=lateAnchor+'\n04/19/2026;Third';
const statementDateControl='Date,Description,Amount,Balance\n04/07/2026,Fictional deposit,25.00,125.00\n04/19/2026,Fictional fee,-7.00,118.00';
const statementDateInvalid=statementDateControl+'\n31/04/2026,Fictional placeholder,0.00,118.00';
// Exact bytes (apart from normal CSV line endings) of the public rejection exercise.
const bankDateRejectSample='Date,Description,Amount,Reference\n04/19/2026,Fictional control,5.00,DEMO-A\n31/04/2026,"Fictional memo\ncontinued",77.31,DEMO-B\n04/07/2026,Fictional ambiguous,55.19,DEMO-C';
const csvSampleMatch=(raw,...samples)=>samples.includes(String(raw??'').replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').replace(/\n$/,''));
const depotRows={
  '#depot-key-edition-a':'section,local_code,rate_usd\nNorth,001,10.00\nNorth,002,5.00\nSouth,001,20.00\nSouth,002,7.00',
  '#depot-key-edition-b':'section,local_code,rate_usd\nSouth,002,7.00\nSouth,001,18.00\nNorth,002,5.00\nNorth,001,12.00'
};
const quoteImportCase='book,author,source_id,quote\nNorth Notes,Example Author,B-01,"Keep the comma,\nthen the break."\nSouth Notes,Example Author,B-02,"Keep the comma,\nthen the break."\nNorth Notes,Example Author,B-01,"Keep the comma,\nthen the break."';
const quoteIssues={within_source:'same wording in the same source',across_sources:'same wording also appears in a different source',
 source_unknown:'source missing; no identity inferred',blank_quote:'quote is blank'};
function quoteImportReview({data,source,delimiter}){
 if(String(data??'').includes('\0'))throw Error('Use UTF-8 delimited text, not a spreadsheet or binary file.');
 if(!['book-author','source-id'].includes(source))throw Error('Choose a source identity rule.');
 const [header,...rows]=records(data,dialect(delimiter),true);
 if(!header||header.blankLine)throw Error('Use exact column headings in the first record.');
 const columns=(source==='source-id'?['quote','source_id']:['quote','book','author']).map(name=>{
  const found=header.cells.flatMap((h,i)=>h===name?[i]:[]);
  if(found.length!==1)throw Error('Expected exactly one '+name+' column.');
  return found[0];
 });
 const wording=new Map(),findings=[];
 let count=0,repeats=0,cross=0,unverified=0,blank=0;
 for(const row of rows){
  if(row.blankLine)continue;
  count++;
  if(row.fields!==header.fields)throw Error('Physical line '+row.start+': field count differs from the header.');
  const [text,...identity]=columns.map(i=>row.cells[i]),pos=[row.start,row.end];
  if(!text.trim()){blank++;findings.push([...pos,'','blank_quote']);continue;}
  if(identity.some(x=>!x.trim())){unverified++;findings.push([...pos,'','source_unknown']);continue;}
  const key=JSON.stringify(identity);
  if(!wording.has(text))wording.set(text,new Map());
  const group=wording.get(text);
  if(!group.has(key))group.set(key,[]);
  group.get(key).push(pos);
 }
 for(const groups of wording.values()){
  if(groups.size>1)cross++;
  const first=groups.values().next().value[0][0];
  for(const members of groups.values()){
   if(members.length>1){
    repeats++;
    for(const pos of members)findings.push([...pos,members[0][0],'within_source']);
   }
   if(groups.size>1)for(const pos of members)findings.push([...pos,first,'across_sources']);
  }
 }
 findings.sort((a,b)=>a[0]-b[0]||a[3].localeCompare(b[3],'en'));
 return {count,repeats,cross,unverified,blank,findings};
}
const flexEvidence='https://github.com/wrench7/broker-export-formats/blob/39660291dd9677c8638a13b728281995489e84c5/samples/ibkr/flex.csv';
const flexCase='HEADER,STFU,CurrencyPrimary,Date,Amount\nDATA,STFU,XTS,20300101,2\nHEADER,TRNT,CurrencyPrimary,TransactionID,TradePrice\nDATA,TRNT,XTS,DEMO-17,4\nHEADER,CORP,CurrencyPrimary,ActionID\nDATA,CORP,XTS,DEMO-19';
const flexChecklist='section,field\nSTFU,Balance\nTRNT,TradeID\nTRNT,IBCommissionCurrency';
const sectionCode=x=>/^[A-Z][A-Z0-9_]{0,15}$/.test(x);
const flexIssue={
 duplicate_header:'exact duplicate heading in this block',blank_header:'blank heading in this block',
 requirement_missing:'checklist field missing in this block',section_missing:'checklist section not observed',
 width_mismatch:'record width differs from its block header',empty_block:'section block has no data rows',
 unframed:'record is not a supported HEADER or DATA row',without_header:'DATA has no matching current section header',
 missing_columns:'section header has no columns after framing'
};
function reviewFlex({data,checklist}){
 if(String(data??'').includes('\0')||String(checklist??'').includes('\0'))throw Error('Use UTF-8 CSV text, not binary data.');
 const needs=new Map(),requirements=String(checklist??'').trimEnd();
 if(requirements.trim()){
  if(requirements.length>24000)throw Error('Checklist is limited to 24,000 characters.');
  const [head,...want]=records(requirements,',',true);
  if(head.fields!==2||head.cells[0]!=='section'||head.cells[1]!=='field'||want.length>200)
   throw Error('Use checklist header section,field and at most 200 rows.');
  for(const row of want){
   if(row.blankLine)continue;
   const [section,field]=row.cells;
   if(row.fields!==2||!sectionCode(section)||!field?.trim()||/[\u0000-\u001f\u007f]/.test(field))
    throw Error('Checklist line '+row.start+': expected a section code and one exact heading.');
   if(!needs.has(section))needs.set(section,new Map());
   if(needs.get(section).has(field))throw Error('Checklist line '+row.start+': repeated requirement.');
   needs.get(section).set(field,row.start);
  }
 }
 const blocks=[],findings=[],seen=new Set();
 let current=null,dataRecords=0;
 const issue=(code,row,block=null,column='',first='',required='')=>findings.push({
  code,start:row?.start??'',end:row?.end??'',header:block?.start??'',column,first,required
 });
 for(const row of records(data,',',true)){
  if(row.blankLine)continue;
  const [kind,section,...cells]=row.cells;
  if(!['HEADER','DATA'].includes(kind)||!sectionCode(section)){
   issue('unframed',row);current=null;continue;
  }
  if(kind==='HEADER'){
   if(blocks.length>=200)throw Error('Use a CSV excerpt with at most 200 header blocks.');
   seen.add(section);
   const b={section,start:row.start,end:row.end,width:cells.length,rows:0},first=new Map();
   blocks.push(b);current=b;
   if(!cells.length)issue('missing_columns',row,b);
   for(const [i,cell] of cells.entries()){
    const pos=i+3;
    if(!cell.trim())issue('blank_header',row,b,pos);
    else if(first.has(cell))issue('duplicate_header',row,b,pos,first.get(cell));
    else first.set(cell,pos);
   }
   for(const [field,required] of needs.get(section)??[])if(!first.has(field))issue('requirement_missing',row,b,'','',required);
   continue;
  }
  dataRecords++;
  if(!current||section!==current.section){issue('without_header',row);continue;}
  current.rows++;
  if(cells.length!==current.width)issue('width_mismatch',row,current);
 }
 if(!blocks.length)throw Error('No supported HEADER,section row found. Use the framed Activity Flex CSV format shown in the example.');
 for(const b of blocks)if(!b.rows)issue('empty_block',b,b);
 for(const [section,fields] of needs)if(!seen.has(section))for(const required of fields.values())issue('section_missing',null,null,'','',required);
 return {blocks,dataRecords,findings};
}
const aliasKeyCase={format:'comma',width:'2',columns:'iso_country\nlocal_code',
 rows:'iso_country,local_code,ident\nXZ,DEMO7,SRC-001\nXZ,DEMO7,SRC-002'};
const aliasHeaders='namespace,alias,target_id\n';
const aliasBefore=aliasHeaders+'country-XZ,DEMO7,SRC-001\ncountry-XZ,OLD,SRC-004\ncountry-XZ,SHIFT,SRC-010\ncountry-XZ,STAY,SRC-008';
const aliasAfter=aliasHeaders+'country-XZ,DEMO7,SRC-001\ncountry-XZ,DEMO7,SRC-002\ncountry-XZ,SHIFT,SRC-011\ncountry-XZ,STAY,SRC-008\ncountry-XZ,NEW,SRC-006';
const aliasCodes={alias_added:'alias added',alias_removed:'alias removed',alias_retargeted:'unique target changed',
 alias_ambiguous:'multiple distinct targets in at least one snapshot; no change inferred',target_missing:'missing target in at least one snapshot; no change inferred'};
function aliasSnapshot(raw,side,separator){
 if(String(raw??'').includes('\0'))throw Error(side+': choose UTF-8 delimited text, not a workbook or binary file.');
 const [header,...data]=records(raw,separator,true);
 if(!header||header.blankLine)throw Error(side+': use a header in the first record.');
 const [ns,a,id]=['namespace','alias','target_id'].map(key=>{
  const indices=header.cells.flatMap((h,i)=>h===key?[i]:[]);
  if(indices.length!==1)throw Error(side+': use exactly one '+key+' column.');
  return indices[0];
 });
 const tuples=new Map();let blanks=0;
 for(const row of data){
  if(row.blankLine)continue;
  if(row.fields!==header.fields)throw Error(side+' line '+row.start+': field count differs from the header.');
  const [namespace,alias,target]=[ns,a,id].map(i=>row.cells[i]);
  if(!alias.trim()){blanks++;continue;}
  if(!namespace.trim())throw Error(side+' line '+row.start+': a populated alias needs a namespace.');
  const tuple=JSON.stringify([namespace,alias]);
  if(!tuples.has(tuple))tuples.set(tuple,{rows:[],ids:new Set(),missing:false});
  const group=tuples.get(tuple);
  group.rows.push(row.start===row.end?String(row.start):row.start+'–'+row.end);
  if(!target.trim())group.missing=true;else group.ids.add(target);
 }
 return {tuples,blanks};
}
function aliasDrift({before,after,delimiter}){
 const separator=dialect(delimiter),a=aliasSnapshot(before,'Before',separator),b=aliasSnapshot(after,'After',separator);
 const findings=[];let unchanged=0;
 for(const key of new Set([...a.tuples.keys(),...b.tuples.keys()])){
  const x=a.tuples.get(key),y=b.tuples.get(key);
  const code=x?.missing||y?.missing?'target_missing':(x?.ids.size??0)>1||(y?.ids.size??0)>1?'alias_ambiguous':
   !x?'alias_added':!y?'alias_removed':x.ids.values().next().value!==y.ids.values().next().value?'alias_retargeted':'';
  if(!code){unchanged++;continue;}
  findings.push({x,y,code});
 }
 return {a,b,unchanged,findings};
}
const evalintPrompt='One line; then\n"another; quoted"';
const evalintRows=[
  ['item_id','system','score','prompt'],['a','baseline','1',evalintPrompt],['a','candidate','0',evalintPrompt],
  ['b','baseline','0','Two'],['b','candidate','1','Two']
];
const evalintLine=fields=>fields.map(v=>/[;"\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v).join(';');
const evalintOverwide=[...evalintRows,['c','candidate','1','Final\nline','extra']].map(evalintLine).join('\n');
const evalintValid=[...evalintRows,['c','candidate','1','Final']].map(evalintLine).join('\n');
const wgerCsv='day,exercise,sets,reps,notes\nA,Squat,3,oops,"Top set, then\nback-off"\nB,Row,3,8,"Keep ROM"';
const wgerExample={data:wgerCsv,where:'line=3',column:'4',delimiter:'comma'};
const quotedTabControls=[',','\t'].map(separator=>[
  ['id','note'],['0007','"part\t5, rev 2"'],['0042','"plain"']
].map(row=>row.join(separator)).join('\n'));
const routineLabels={width_mismatch:'field count differs from header; no fields checked',required_count_blank:'required count is blank',
 count_not_positive_integer:'count must be a positive ASCII whole number'};
function routineReview({data,delimiter}){
 if(String(data??'').includes('\0'))throw Error('Choose UTF-8 delimited text, not a workbook or binary file.');
 const d=dialect(delimiter),header=records(data,d,true,true)[0];
 if(!header||header.blankLine)throw Error('Put the header in the first record.');
 const selected=['sets','reps'].map(name=>{
  const found=header.cells.flatMap((h,i)=>h===name?[i+1]:[]);
  if(found.length!==1)throw Error('Use exactly one lowercase '+name+' heading, with no extra spaces.');
  return [name,found[0]];
 });
 const issues=[];let checked=0,skipped=0,nonblank=0;
 for(const [i,row] of records(data,d,true,false,selected.map(([,col])=>col)).entries()){
  if(!i)continue;
  if(row.blankLine){skipped++;continue;}
  const prefix=[++nonblank,i+1,row.start,row.end];
  if(row.fields!==header.fields){issues.push([...prefix,'','','','','','','width_mismatch']);continue;}
  checked++;
  for(const [name,column] of selected){
   const value=row.cells[column-1];
   const code=value===''?'required_count_blank':/^0*[1-9][0-9]*$/.test(value)?'':'count_not_positive_integer';
   if(!code)continue;
   const {fromLine,fromColumn,toLine,toColumn}=row.spans[column];
   issues.push([...prefix,name,column,fromLine,fromColumn,toLine,toColumn,code]);
  }
 }
 if(!nonblank)throw Error('Add at least one data record below the header.');
 return {checked,skipped,issues};
}
const spanNote='Positions are 1-based UTF-16 code units after an optional UTF-8 BOM; tabs count as one. The end is exclusive. No field text is shown.';
const catalogSource="source,sku,Image Src,title,alt\nsupplier,00105,https://example.invalid/front.jpg,Mug,Front view\nstore,105,https://example.invalid/front.jpg,Cup,Blue cup\nsupplier,00105,https://example.invalid/back.jpg,Mug,Rear view\nstore,00105,https://example.invalid/front.jpg,Café mug,\nsupplier,105,https://example.invalid/front.jpg,Old cup,Old blue\nstore,00105,https://example.invalid/back.jpg,Café mug,Maker mark\nstore,0007,https://example.invalid/side.jpg,,Side view\nsupplier,7,https://example.invalid/side.jpg,Bowl,Profile\nsupplier,0007,https://example.invalid/side.jpg,\"Plate, small\",Supplier side\nstore,7,https://example.invalid/side.jpg,Bowl,\nsupplier,9007199254740993,https://example.invalid/large.jpg,Tray,Large tray\nstore,9007199254740993,https://example.invalid/large.jpg,Serving tray,";
const catalogMerged="sku,Image Src,title,alt\n00105,https://example.invalid/front.jpg,Café mug,Front view\n105,https://example.invalid/front.jpg,Cup,Blue cup\n00105,https://example.invalid/back.jpg,Café mug,Maker mark\n0007,https://example.invalid/side.jpg,\"Plate, small\",Side view\n7,https://example.invalid/side.jpg,Bowl,Profile\n9007199254740993,https://example.invalid/large.jpg,Serving tray,Large tray";
const integerKeyFixture='account,item_id\nnorth,0007\nnorth,7\nsouth,0007';
const integerKeyNote='Models exact signed ASCII integer coercion on one key component, not an importer’s range, null, whitespace, or rounding rules. No keys are shown or rewritten.';
function integerKeyReview({data,scope,identifier,delimiter}){
  if(String(data??'').includes('\0'))throw Error('Choose UTF-8 delimited text, not a workbook or binary file.');
  if(!scope?.trim()||!identifier?.trim()||scope===identifier)throw Error('Enter two different exact header values.');
  const parsed=records(data,dialect(delimiter),true),header=parsed.shift();
  if(!header||header.blankLine)throw Error('The first source record must be the header.');
  const [a,b]=[scope,identifier].map(name=>{
    const found=header.cells.flatMap((v,i)=>v===name?[i]:[]);
    if(found.length!==1)throw Error('Each selected header must occur exactly once, with matching case and spaces.');
    return found[0];
  });
  const exact=new Map(),converted=new Map(),skipped=[],append=(map,k,row)=>{
    if(!map.has(k))map.set(k,[]);
    map.get(k).push(row);
  };
  let seen=0;
  for(const [i,r] of parsed.entries()){
    if(r.blankLine)continue;
    const row={record:i+2,start:r.start,end:r.end},skip=code=>skipped.push({...row,code});
    seen++;
    if(r.fields!==header.fields){skip('record_width');continue;}
    const account=r.cells[a],value=r.cells[b];
    if(!account.trim()||!value.trim()){skip('blank_component');continue;}
    row.exact=JSON.stringify([account,value]);append(exact,row.exact,row);
    if(!/^[+-]?\d{1,128}$/.test(value)||/[^0-9+-]/.test(value)){skip('not_modeled_integer');continue;}
    append(converted,JSON.stringify([account,BigInt(value).toString()]),row);
  }
  if(!seen)throw Error('Add at least one data record below the header.');
  return {seen,skipped,duplicates:[...exact.values()].filter(x=>x.length>1),
    collisions:[...converted.values()].filter(rows=>new Set(rows.map(x=>x.exact)).size>1)};
}
function locateField({data,where,column,delimiter}){
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 text, not a spreadsheet or binary file.');
  const m=/^(record|line)=(\d{1,7})$/.exec(String(where??'').trim());
  if(!m)throw Error('Use record=N or line=N with a positive integer.');
  const n=uint(m[2],'Lookup position'),field=uint(column,'Field number',1,140000);
  const all=records(data,dialect(delimiter),false,false,field);
  const i=m[1]==='record'?n-1:all.findIndex(row=>row.start<=n&&row.end>=n);
  return {row:all[i],record:i+1,field};
}
const identifierBefore='row_key,code,note\nalpha,0007,"sample\nline"\nbeta,000,zero\ngamma,0015,same';
const renamedIds={before:'row_key,code\nA,0042\nB,42',after:'SKU,Reference\n42,B\n42,A',
  key:'row_key',code:'code',afterKey:'Reference',afterCode:'SKU',delimiter:'comma',afterDelimiter:'same'};
const identifierAfter='code,note,row_key\n0015,same,gamma\n0,zero,beta\n7,sample,alpha';
const identifierCollisionBefore=identifierBefore.replace('beta,000,zero','beta,7,already unpadded');
const identifierCollisionAfter=identifierAfter.replace('0,zero,beta','7,already unpadded,beta');
const dbtSeedBefore='row_key,code\nrow_a,0007\nrow_b,7\nrow_c,0012';
const dbtSeedTyped='row_key,code\nrow_c,0012\nrow_b,7\nrow_a,0007';
const dbtSeedInferred='row_key,code\nrow_c,12\nrow_b,7\nrow_a,7';
const pandasAppendBefore='key\tcode\tnote\nA\t001\tNA';
const pandasAppendDefault='key\tcode\tnote\nA\t1\t\nB\t002\tnew';
const pandasAppendText='key\tcode\tnote\nA\t001\tNA\nB\t002\tnew';
const notationBefore='row_key,code\na,00012300\nb,9007199254740993\nc,1234567890123456';
const notationAfter='row_key,code\nc,1234567890123450\nb,9.007199254740992E+15\na,1.23E+4';
const wasmIdBefore='row_key,id\nA,001234\nB,123456789012345678';
const wasmIdAfter='row_key,id\nB,123456789012345000\nA,1234';
const identifierSampleField=(key,text)=>key==='before'
  ?csvSampleMatch(text,renamedIds.before,identifierBefore,identifierCollisionBefore,dbtSeedBefore,pandasAppendBefore,notationBefore,wasmIdBefore)
  :key==='after'&&csvSampleMatch(text,renamedIds.after,identifierAfter,identifierCollisionAfter,dbtSeedInferred,dbtSeedTyped,pandasAppendDefault,pandasAppendText,notationAfter,wasmIdAfter);
function identifierChangeHint(original,saved){
  const wanted=unpadIdentifier(original);
  const match=/^\+?(\d+)(?:\.(\d+))?[eE]([+-]?)(\d+)$/.exec(saved);
  if(match){
    const [,whole,fraction='',sign,power]=match;
    const digits=unpadIdentifier(whole+fraction),exp=unpadIdentifier(power);
    // Compare decimal position and significant digits, never expanding the supplied exponent.
    const width=Math.max(digits.length,wanted.length);
    const same=digits==='0'?wanted==='0':
      (sign==='-'&&exp!=='0'?'-':'')+exp===String(wanted.length-digits.length+fraction.length)
      &&digits.padEnd(width,'0')===wanted.padEnd(width,'0');
    return same?' — Scientific notation: same numeric value, different identifier text':' — Scientific notation: numeric value changed';
  }
  if(wanted.length>15&&saved.length===original.length&&digitIdentifier(saved)){
    const cut=original.length-wanted.length+15;
    if(original.slice(0,cut)===saved.slice(0,cut)&&/^0+$/.test(saved.slice(cut)))
      return ' — Digits after the first 15 significant digits are now zero; check the original text';
  }
  return '';
}
const identifierIssues={leading_zero_loss:'Leading zeros removed',identifier_changed:'Other identifier change',identifier_blank_after:'Identifier blank after export',non_digit_identifier_before:'Original identifier is not digit-only',invalid_key:'Stable key is blank or multiline',ambiguous_key:'Stable key is not unique across the two files',only_before:'Key occurs only before export',only_after:'Key occurs only after export',new_identifier_collision:'Different original identifiers now share one value'};
const digitIdentifier=value=>value.length>0&&!/[^0-9]/.test(value);
const unpadIdentifier=value=>value.replace(/^0+(?=\d)/,'');
function identifierAfterSeparator({delimiter,afterDelimiter='same'}){
  return dialect(afterDelimiter==='same'?delimiter:afterDelimiter);
}
function pairCsvExports({before,after,delimiter,key},column,preserveBreaks=false,afterSeparator,beforeSeparator,afterNames){
  if(!String(key??'').trim()||!String(column??'').trim()||key===column||/[\r\n]/.test(key+column))throw Error('Choose two different, nonblank single-line headers.');
  const separator=beforeSeparator??dialect(delimiter),findings=[];
  const add=(issue,a,b)=>findings.push({issue,a,b,group:0});
  function collect(text,side,sep,names=[key,column]){
    if(String(text??'').includes('\0'))throw Error(side+': use UTF-8 delimited text, not a workbook or binary file.');
    const rows=records(text,sep,true,false,0,preserveBreaks),h=rows.shift();
    if(!h||h.blankLine)throw Error(side+': the first record must be the header.');
    const positions=names.map(name=>h.cells.flatMap((value,i)=>value===name?[i]:[]));
    if(positions.some(matches=>matches.length!==1))throw Error(side+': each selected header must occur exactly once.');
    const [[k],[c]]=positions,m=new Map();
    rows.forEach((row,i)=>{
      if(row.blankLine)return;
      if(row.fields!==h.fields)throw Error(side+', physical line '+row.start+': record width differs from the header.');
      const id=row.cells[k],item={record:i+2,start:row.start,end:row.end,value:row.cells[c]};
      if(!id.trim()||/[\r\n]/.test(id)){
        if(side==='Before')add('invalid_key',item,null);else add('invalid_key',null,item);
        return;
      }
      if(!m.has(id))m.set(id,[]);
      m.get(id).push(item);
    });
    return m;
  }
  const old=collect(before,'Before',separator),next=collect(after,'After',afterSeparator??separator,afterNames);
  let paired=0;
  const ordered=[];
  for(const name of new Set([...old.keys(),...next.keys()])){
    const a=old.get(name)||[],b=next.get(name)||[];
    if(a.length>1||b.length>1){
      for(const row of a)ordered.push({issue:'ambiguous_key',a:row,b:null,group:0});
      for(const row of b)ordered.push({issue:'ambiguous_key',a:null,b:row,group:0});
      continue;
    }
    if(!a.length||!b.length){ordered.push({issue:a.length?'only_before':'only_after',a:a[0],b:b[0],group:0});continue;}
    paired++;ordered.push({a:a[0],b:b[0]});
  }
  return {paired,ordered:[...findings,...ordered]};
}
function sharedIdentifierHeadings(input){
  function counts(text,separator){
    if(String(text??'').includes('\0'))throw Error('Use UTF-8 text, not a workbook or binary file.');
    const [header]=records(text,separator,true,true);
    if(!header||header.blankLine)throw Error('Start both exports with a header record.');
    const names=new Map();
    for(const name of header.cells)names.set(name,(names.get(name)||0)+1);
    return names;
  }
  const left=counts(input.before,dialect(input.delimiter)),right=counts(input.after,identifierAfterSeparator(input));
  return [...left].filter(([name,n])=>n===1&&right.get(name)===1&&name.trim()&&!/[\r\n]/.test(name)).map(([name])=>name);
}
function identifierRoundtrip(input){
  const names=[input.afterKey||input.key,input.afterCode||input.code];
  if(names[0]===names[1]||names.some(name=>typeof name!=='string'||!name.trim()||/[\r\n]/.test(name)))
    throw Error('Choose two different, nonblank single-line headers for the export.');
  const {paired,ordered}=pairCsvExports(input,input.code,false,identifierAfterSeparator(input),undefined,names),findings=[];
  if(!ordered.length)throw Error('Neither CSV contains data records. Re-export the rows as well as the headers before comparing identifiers.');
  let unchanged=0;
  const byAfterIdentifier=new Map(),add=(issue,a,b,group=0)=>findings.push({issue,a,b,group});
  for(const item of ordered){
    if(item.issue){findings.push(item);continue;}
    const {a,b}=item;
    const x=a.value,y=b.value;
    if(digitIdentifier(x)&&digitIdentifier(y)){
      if(!byAfterIdentifier.has(y))byAfterIdentifier.set(y,[]);
      byAfterIdentifier.get(y).push([a,b]);
    }
    if(!digitIdentifier(x))add('non_digit_identifier_before',a,b);
    else if(x===y)unchanged++;
    else if(y==='')add('identifier_blank_after',a,b);
    else if(digitIdentifier(y)&&x.length>y.length&&unpadIdentifier(x)===unpadIdentifier(y))add('leading_zero_loss',a,b);
    else add('identifier_changed',a,b);
  }
  let collisionGroups=0;
  for(const pairs of byAfterIdentifier.values()){
    if(new Set(pairs.map(([row])=>row.value)).size<2)continue;
    collisionGroups++;
    for(const [a,b] of pairs)add('new_identifier_collision',a,b,collisionGroups);
  }
  return {paired,unchanged,findings,collisionGroups};
}
function identifierReport(input){
  const {paired,unchanged,findings,collisionGroups}=identifierRoundtrip(input);
  const location=(side,row)=>side+' record '+row.record+' (line '+row.start+(row.start===row.end?'':'–'+row.end)+')';
  const examples=findings.slice(0,50).map(({issue,a,b,group})=>[identifierIssues[issue]+(issue==='identifier_changed'?identifierChangeHint(a.value,b.value):'')+(group?' (group '+group+')':''),...(a?[location('before',a)]:[]),...(b?[location('after',b)]:[])].join(' · '));
  return ['Exact unique key pairs: '+paired+'; unchanged digit identifiers: '+unchanged+'.',
    ...(!paired?['No identifiers were compared: there are no exact, unique key pairs. Check both exports and the selected stable-key heading.']:[]),
    'Findings: '+findings.length+'.',...(collisionGroups?['New shared-identifier groups among matched rows: '+collisionGroups+'.']:[]),
    ...examples,...(findings.length>50?['First 50 shown. Download all finding positions.']:[])].join('\n');
}
const multilineBefore='row_key,notes\na,"dock, east\ncall ahead"\nb,"leave\n\nat reception"\nc,single line';
const multilineAfter='notes,row_key\n"leave\n\nat reception",b\n"dock, east",a\nsingle line,c';
const multilineExactBefore='row_key,notes\r\na,"موعد, ""east""\ncall ahead"\r\n';
const multilineExactAfter='notes,row_key\n"موعد, ""east""\r\ncall ahead",a\n';
const multilineExactControl='notes,row_key\n"موعد, ""east""\ncall ahead",a\n';
const multilineExactBareCR=multilineExactControl.replace('\ncall ahead','\rcall ahead');
// All downloadable parser controls are fictional, including the one lost break.
const parserPackSamples=[',',';','\t','|'].map(d=>
  'row_key'+d+'notes\na'+d+'"café; east | ""gate"",\ncall\tahead"\nb'+d+'single');
parserPackSamples.push(parserPackSamples[3].replace('\ncall',' call'));
const multilineSemi='row_key;notes\r\na;"dock; east | ""gate""\ncall ahead"\r\nb;single\r\n';
 const multilinePipe='notes|row_key\nsingle|b\n"dock; east | ""gate""\ncall ahead"|a\n';
 const multilineSeparator=value=>value==='pipe'?'|':dialect(value);
 const multilineIssues={...identifierIssues,line_breaks_removed:'All embedded line breaks removed',
  line_breaks_added:'Embedded line breaks added to a single-line field',
  break_encoding_changed:'Embedded line-ending spelling changed (same text and layout)',
  break_layout_changed:'Embedded line breaks changed (other characters unchanged)',
  multiline_value_changed:'Text changed in a multiline comparison'};
function multilineRoundtrip(input){
  const exact=input.lineEndings==='exact';
  const normalize=s=>s.replace(/\r\n?/g,'\n');
  const before=multilineSeparator(input.delimiter);
   const after=multilineSeparator((input.afterDelimiter??'same')==='same'?input.delimiter:input.afterDelimiter);
   const {paired,ordered}=pairCsvExports(input,input.notes,exact,after,before),findings=[];
  let checked=0,preserved=0;
  for(const item of ordered){
    if(item.issue){findings.push(item);continue;}
    const x=item.a.value,y=item.b.value,nx=normalize(x),ny=normalize(y),prev=nx.includes('\n'),next=ny.includes('\n');
    if(!prev&&!next)continue;
    checked++;
    if(x===y){preserved++;continue;}
    const issue=prev&&!next?'line_breaks_removed':!prev&&next?'line_breaks_added':
      nx===ny?'break_encoding_changed':
      nx.replaceAll('\n','')===ny.replaceAll('\n','')?'break_layout_changed':'multiline_value_changed';
    findings.push({...item,issue});
  }
  return {paired,checked,preserved,findings};
}
function multilineReport(input){
  const {paired,checked,preserved,findings}=multilineRoundtrip(input);
  const at=(side,r)=>side+' record '+r.record+' (line '+r.start+(r.start===r.end?'':'–'+r.end)+')';
  return ['Exact unique key pairs: '+paired+'; pairs with a multiline field on either side: '+checked+'; preserved: '+preserved+'.',
    'Findings: '+findings.length+'.',
    ...(!checked?['No matched pair contains a multiline field; this does not verify preservation.']:[]),
    ...findings.slice(0,50).map(({issue,a,b})=>[multilineIssues[issue],...(a?[at('before',a)]:[]),...(b?[at('after',b)]:[])].join(' · ')),
    ...(findings.length>50?['First 50 shown. Download all finding positions.']:[])].join('\n');
}
const edgeBefore='row_key,reference\na," 001"\nb,400 \nc," kept "\nd,"  "';
const amountScaleFixture='decimal_places,source_amount,observed_integer\n0,500,50000\n3,1.005,1005\n2,-14.20,1420\n2,0.001,0\n3,-2.500,-2500';
const amountScaleHeader='decimal_places,source_amount,observed_integer';
const amountScaleTab=amountScaleFixture.replaceAll(',','\t');
const amountScaleLocale=amountScaleFixture.replaceAll(',',';').replaceAll('.',',');
const amountScaleCombined=amountScaleHeader+'\n3,1.250,-1250000\n3,-1.000,-1\n2,-1.00,100\n2,0.00,0';
const amountScaleEight=amountScaleHeader+'\n8,1.23456789,123456789\n8,"1,23456789",123456789\n8,0.000000001,0';
const amountScaleMissing=amountScaleHeader+'\n2,0,0\n2,0,\n2,,0\n2,0,NA\n2,,\n,0,0';
const amountScaleCases={opposite_sign:'Equal magnitude but opposite sign',different:'Observed integer differs',
  source_precision:'Source cannot be represented exactly at this scale; not rounded',
  missing_scale:'Decimal places missing; check the receiving contract',
  missing_source_amount:'Original amount missing; check the source export',
  missing_observed_integer:'Stored integer missing; obtain the actual readback',
  missing_both_amounts:'Original amount and stored integer both missing',
  invalid_scale:'Decimal places must be 0–8',invalid_amount:'Use an ungrouped signed decimal and a signed integer',
  invalid_width:'Expected exactly three fields'};
function amountScaleCase(code){
  const m=/^factor_(\d+)_(high|low)(?:_(opposite_sign))?$/.exec(code);
  if(!m)return amountScaleCases[code];
  return 'Observed magnitude is '+(m[2]==='high'?m[1]+'× expected':'1/'+m[1]+' of expected')+
    ', with '+(m[3]?'the opposite sign':'the same sign');
}
function compareIntegerAmount({data,separator='comma',decimal='dot'}){
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 delimited text.');
  if(!['dot','comma'].includes(decimal))throw Error('Choose dot or comma decimal notation.');
  const [header,...all]=records(data,dialect(separator),true);
  if(header.cells.join(',')!==amountScaleHeader||header.cells.length!==3)
    throw Error('Use the three headings decimal_places, source_amount, observed_integer with the selected field separator.');
  const checked=all.map((row,i)=>({...row,record:i+2})).filter(row=>!row.blankLine);
  if(!checked.length)throw Error('Include at least one amount below the header.');
  const out=[];
  let matched=0, mismatched=0, unchecked=0;
  for(const row of checked){
    const [scale,x,y]=row.cells.map(s=>s.trim());
    const note=(status,issue)=>{out.push([row.record,row.start,row.end,status,issue]);if(status==='unchecked')unchecked++;else mismatched++;};
    if(row.fields!==3){note('unchecked','invalid_width');continue;}
    if(!x||!y){note('unchecked',!x&&!y?'missing_both_amounts':!x?'missing_source_amount':'missing_observed_integer');continue;}
    if(!scale){note('unchecked','missing_scale');continue;}
    if(!/^[0-8]$/.test(scale)){note('unchecked','invalid_scale');continue;}
    const m=(decimal==='comma'?/^([+-]?)([0-9]{1,32})(?:,([0-9]{1,32}))?$/:/^([+-]?)([0-9]{1,32})(?:\.([0-9]{1,32}))?$/).exec(x);
    if(!m||!(/^[+-]?[0-9]{1,40}$/).test(y)){note('unchecked','invalid_amount');continue;}
    const n=Number(scale), frac=m[3]||'';
    if(/[1-9]/.test(frac.slice(n))){note('unchecked','source_precision');continue;}
    const a=BigInt(m[1]+m[2]+frac.slice(0,n).padEnd(n,'0')), b=BigInt(y);
    if(a===b){matched++;continue;}
    let issue='different';
    if(a===-b)issue='opposite_sign';
    else if(a!==0n&&b!==0n){
      const ax=a<0n?-a:a,bx=b<0n?-b:b,sign=(a<0n)!==(b<0n)?'_opposite_sign':'';
      for(let f=10n;f<=1000000n;f*=10n){
        if(bx===ax*f){issue='factor_'+f+'_high'+sign;break;}
        if(ax===bx*f){issue='factor_'+f+'_low'+sign;break;}
      }
    }
    note('mismatch',issue);
  }
  return {seen:checked.length,matched,mismatched,unchecked,out};
}
const amountScaleTool={id:'csv-money-integer-scale-readback',title:'CSV decimal-to-integer money readback',zh:'金额小数转整数单位核对',
  desc:'Compare an original signed amount with the stored integer using documented decimal places. Flag exact power-of-ten differences, including when the sign also flips, and values that would require rounding.',
  zhDesc:'按每行已确认的小数位数，核对原始带符号金额与实际保存的整数。区分符号、十的整次幂差异和不能精确转换，允许同时标记倍率与反号；不猜币种规则。',
  evidence:['https://github.com/hchristinasmith/divvy-codebase/issues/192','https://github.com/InvoicePlane/InvoicePlane/issues/1677','https://docs.stripe.com/currencies#minor-units'],
  fields:[f('data','Three columns: decimal places, original amount, stored integer',amountScaleFixture,'area'),
    f('separator','Field separator','comma'),f('decimal','Source decimal mark','dot')],
  tabFixture:amountScaleTab,localeFixture:amountScaleLocale,scaleSignFixture:amountScaleCombined,eightPlaceFixture:amountScaleEight,missingFixture:amountScaleMissing,blankHeader:amountScaleHeader,
  validateCsvFile(_key,text){if(text.length>140000||text.includes('\0'))throw Error('Use UTF-8 CSV or TSV up to 140,000 characters.');},
  holdFailedFileInputs:true,failedFileLabels:{data:'amount data'},
  isFictionalRun:({data})=>csvSampleMatch(data,amountScaleFixture,amountScaleTab,amountScaleLocale,amountScaleCombined,amountScaleEight,amountScaleMissing),
  run(input){
    const {seen,matched,mismatched,unchecked,out}=compareIntegerAmount(input);
    return ['Rows: '+seen+'. Matched: '+matched+'. Different: '+mismatched+'. Not checked: '+unchecked+'.',
      ...out.slice(0,50).map(([record,start,end,status,issue])=>'Record '+record+' (line '+start+(start===end?'':'–'+end)+') '+status+': '+amountScaleCase(issue)+'.'),
      ...(out.length>50?['First 50 shown. Download all positions.']:[])].join('\n');
  },
  reviewCsv(input){return ['record,start_line,end_line,status,issue',...compareIntegerAmount(input).out.map(row=>row.join(','))].join('\r\n')+'\r\n';},
  expected:'Rows: 5. Matched: 2. Different: 2. Not checked: 1.\nRecord 2 (line 2) mismatch: Observed magnitude is 100× expected, with the same sign.\nRecord 4 (line 4) mismatch: Equal magnitude but opposite sign.\nRecord 5 (line 5) unchecked: Source cannot be represented exactly at this scale; not rounded.'};
const ifcHead='authoring_key,ifc_entity,global_id,expected_revision_state';
const ifcCsv=rows=>[ifcHead,...rows.map(([key,entity,tail,state])=>[key,'Ifc'+entity,'0'.repeat(21)+tail,state].join(','))].join('\n');
const ifcBefore=ifcCsv([['A','Wall',1,'unchanged'],['B','Slab',2,'unchanged'],['C','Wall',3,'unconfirmed'],['D','Door',4,'unchanged']]);
const ifcAfter=ifcCsv([['A','Wall',1,'unchanged'],['B','Slab',5,'unchanged'],['D','Door',4,'unchanged'],['E','Door',4,'unconfirmed'],['F','Wall',6,'unconfirmed']]);
function ifcInventory(raw,label){
  const [head,...list]=records(raw,',',true);
  if(head.fields!==4||head.cells.join(',')!==ifcHead)throw Error(label+': use the four exact headings from the template.');
  const keys=new Map(),ids=new Map();
  list.forEach((r,i)=>{
    if(r.blankLine)return;
    const [key,type,id,state]=r.cells;
    const reject=why=>{throw Error(label+': invalid inventory fields at data row '+(i+1)+'. '+why);};
    if(r.fields!==4)reject('Expected four columns. Check the comma delimiter and quote commas inside fields.');
    if(!key||key!==key.trim()||/[\u0000-\u001f\u007f]/.test(key)||key.length>128)
      reject('authoring_key needs 1 to 128 characters without control characters or outer whitespace.');
    if(!/^Ifc[A-Za-z0-9]{1,80}$/.test(type))
      reject('ifc_entity must start with Ifc followed by 1 to 80 ASCII letters or digits, for example IfcWall.');
    if(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
      reject('global_id looks like a UUID. Export the compressed 22-character IFC GlobalId instead; do not truncate the UUID.');
    if(!/^[0-3][0-9A-Za-z_$]{21}$/.test(id))
      reject('global_id needs 22 characters starting with 0 to 3. Keep leading zeros and use only ASCII letters, digits, _ or $.');
    if(!['unchanged','unconfirmed'].includes(state))
      reject('expected_revision_state must be unchanged or unconfirmed. Use unconfirmed if unsure.');
    if(!keys.has(key))keys.set(key,[]);
    keys.get(key).push({row:i+1,id,type,state});
    ids.set(id,(ids.get(id)||0)+1);
  });
  return {keys,ids};
}
function compareIfcInventories({before,after}){
  if((csvSampleMatch(before,ifcBefore,ifcAfter)||csvSampleMatch(after,ifcBefore,ifcAfter))&&
      !(csvSampleMatch(before,ifcBefore)&&csvSampleMatch(after,ifcAfter)))
    throw Error('Do not compare a fictional inventory against another file or reverse the sample pair. Open the corresponding fictional files or supply both of your own.');
  const a=ifcInventory(before,'Before'),b=ifcInventory(after,'After');
  const keys=new Set([...a.keys.keys(),...b.keys.keys()]),out=[];
  if(!keys.size)throw Error('Provide at least one selected element across the two inventories.');
  let stable=0;
  for(const key of keys){
    const x=a.keys.get(key)||[],y=b.keys.get(key)||[];
    if(x.length>1||y.length>1){
      for(const v of x)out.push([v.row,'','ambiguous_authoring_key']);
      for(const v of y)out.push(['',v.row,'ambiguous_authoring_key']);
      continue;
    }
    const [l]=x,[r]=y;
    const add=issue=>out.push([l?.row??'',r?.row??'',issue]);
    const da=l&&a.ids.get(l.id)>1,db=r&&b.ids.get(r.id)>1;
    if(da||db)add(da&&db?'ambiguous_duplicate_both':da?'ambiguous_duplicate_before':'ambiguous_duplicate_after');
    else if(!r)add('before_only_unconfirmed');
    else if(!l)add('after_only_unconfirmed');
    else if(l.type!==r.type)add('entity_type_changed');
    else if(l.id===r.id)stable++;
    else add(l.state==='unchanged'&&r.state==='unchanged'?'changed_id_for_unchanged_key':'changed_id_review_scope');
  }
  return {stable,out};
}
const ifcNotes={ambiguous_authoring_key:'Independent key repeats; no pair chosen',
  ambiguous_duplicate_both:'GlobalId is duplicated in both inventories',ambiguous_duplicate_before:'GlobalId is duplicated before',
  ambiguous_duplicate_after:'GlobalId is duplicated after',before_only_unconfirmed:'Before only; check the revision register',
  after_only_unconfirmed:'After only; check the revision register',entity_type_changed:'Entity type changed; confirm the correspondence',
  changed_id_for_unchanged_key:'ID changed for an element marked unchanged',changed_id_review_scope:'ID changed; intended revision not confirmed'};
const ifcReport=({stable,out})=>['Stable ID pairs: '+stable+'. Findings: '+out.length+'.',
  ...out.slice(0,40).map(([l,r,code])=>[...(l?['before data row '+l]:[]),...(r?['after data row '+r]:[])].join(' / ')+' — '+ifcNotes[code]+'.'),
  ...(out.length>40?['First 40 findings shown. Download all positions.']:[]),
  'Inventory only. No IFC model, geometry or revision completeness checked.'].join('\n');
const ifcTool={id:'ifc-revision-globalid-inventory-review',title:'IFC revision GlobalId inventory check',zh:'IFC 修订构件 GlobalId 清单核对',
  desc:'Compare two selected element inventories by independently confirmed authoring keys. Distinguish changed GlobalIds, duplicates and one-sided rows without parsing or editing an IFC model.',
  zhDesc:'按独立核实的原生键比较两份构件清单，区分换号、重复和单边待核。不读取或修改 IFC 模型。',
  evidence:['https://github.com/chopinregis/CreaBIM/issues/173','https://github.com/IfcOpenShell/IfcOpenShell/issues/2563','https://www.freelancer.com/projects/3d-cad/Three-large-IFC-BIM-models'],
  fields:[f('before','Before revision inventory CSV',ifcBefore,'area'),f('after','After revision inventory CSV',ifcAfter,'area')],
  isFictionalRun:({before,after})=>csvSampleMatch(before,ifcBefore)&&csvSampleMatch(after,ifcAfter),
  isFictionalField:(key,text)=>csvSampleMatch(text,key==='before'?ifcBefore:ifcAfter),
  clearExamplePeersWhen:(key,text)=>['before','after'].includes(key)&&!csvSampleMatch(text,key==='before'?ifcBefore:ifcAfter),
  clearExamplePeersOnCsv:true,
  preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
  holdFailedFileInputs:true,failedFileLabels:{before:'Before',after:'After'},
  validateCsvFile(key,text){ifcInventory(text,key==='before'?'Before':'After');},
  run(input){return ifcReport(compareIfcInventories(input));},
  reviewCsv(input){return ['before_data_row,after_data_row,issue',...compareIfcInventories(input).out.map(x=>x.join(','))].join('\r\n')+'\r\n';},
  expected:ifcReport(compareIfcInventories({before:ifcBefore,after:ifcAfter}))};
const edgeAfter='reference,row_key\n400,b\n" kept ",c\n001,a\n,d';
const edgeControl='reference,row_key\n"400 ",b\n" kept ",c\n" 001",a\n"  ",d';
const edgeTrial=(prefix,replacement)=>({
  before:'row_key,reference\nx,"'+prefix+'A"',after:'row_key,reference\nx,'+replacement,
  key:'row_key',valueColumn:'reference',delimiter:'comma'
});
const edgeTrials={mixedEdit:edgeTrial(' ','B'),trimOnly:edgeTrial(' ','A'),noBreak:edgeTrial('\u00a0','A')};
function edgeDetail(x,y,prev,next){
  // Diagnose these characters only at the edges. Do not normalize IDs or join keys.
  const parts=s=>{
    const space=c=>c===' '||c==='\t'||c==='\u00a0'||c==='\u202f';
    let start=0,end=s.length;
    while(start<end&&space(s[start]))start++;
    while(end>start&&space(s[end-1]))end--;
    return {core:s.slice(start,end),edge:s.slice(0,start)+s.slice(end)};
  };
  const a=parts(x),b=parts(y);
  if(a.core===b.core){
    const both=a.edge+b.edge;
    const codes=[['\u00a0','U+00A0'],['\u202f','U+202F']].filter(([ch])=>both.includes(ch)).map(([,code])=>code);
    return 'Nonbreaking space at an edge ('+codes.join(', ')+'). The text matches only after also ignoring these spaces.';
  }
  if(prev.head!==next.head||prev.tail!==next.tail)return 'Edge spacing and the remaining text both changed.';
  return '';
}
const edgeIssues={...identifierIssues,edge_removed:'Only leading or trailing spaces/tabs removed',
  whitespace_only_cleared:'Spaces/tabs-only field became empty',edge_changed:'Only edge spaces/tabs changed, not a pure trim',
  other_value_changed:'Other text change; not an edge-only change'};
const edgeNote='Only ASCII spaces and tabs count as edge whitespace. Matched field line endings compare as equivalent. No import is simulated and no files are changed.';
function edgeParts(value){
  let start=0,end=value.length;
  const white=char=>char===' '||char==='\t';
  while(start<end&&white(value[start]))start++;
  while(end>start&&white(value[end-1]))end--;
  return {head:value.slice(0,start),tail:value.slice(end),core:value.slice(start,end)};
}
function edgeRoundtrip(input){
  const {paired,ordered}=pairCsvExports(input,input.valueColumn),findings=[];
  let unchanged=0,edgeChanges=0;
  for(const item of ordered){
    if(item.issue){findings.push(item);continue;}
    const {a,b}=item,x=a.value,y=b.value;
    if(x===y){unchanged++;continue;}
    const prev=edgeParts(x),next=edgeParts(y);
    const issue=prev.core!==next.core?'other_value_changed':!prev.core&&y===''?'whitespace_only_cleared':
      prev.head.endsWith(next.head)&&prev.tail.startsWith(next.tail)?'edge_removed':'edge_changed';
    if(issue!=='other_value_changed')edgeChanges++;
    findings.push({a,b,issue,detail:issue==='other_value_changed'&&findings.length<50?edgeDetail(x,y,prev,next):''});
  }
  return {paired,unchanged,edgeChanges,findings};
}
function edgeReport(input){
  const {paired,unchanged,edgeChanges,findings}=edgeRoundtrip(input);
  const at=(side,r)=>side+' record '+r.record+' (line '+r.start+(r.start===r.end?'':'–'+r.end)+')';
  return ['Exact unique key pairs: '+paired+'; unchanged selected fields: '+unchanged+'.',
    'Edge-only changes: '+edgeChanges+'; all findings: '+findings.length+'.',
    ...findings.slice(0,50).map(({issue,a,b,detail})=>[edgeIssues[issue],...(detail?[detail]:[]),...(a?[at('before',a)]:[]),...(b?[at('after',b)]:[])].join(' · ')),
    ...(findings.length>50?['First 50 shown. Download all finding positions.']:[]),edgeNote].join('\n');
}
const negativeBefore='row_key,amount,note\na,-5.20,"worksheet\ncheck"\nb,"-1,240.20",grouped\nc,unavailable,not numeric\nd,"\'-3.30",already prefixed';
const negativeAfter='amount,row_key,note\n"-1,240.20",b,grouped\n"\'-5.20",a,same digits\nunavailable,c,not numeric\n"\'-3.30",d,already prefixed';
const negativeRepaired=negativeAfter.replace('"\'-5.20"','-5.20');
const negativeSpelling={dot:/^-(?:\d+|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?(?![\s\S])/,
  comma:/^-(?:\d+|[1-9]\d{0,2}(?:\.\d{3})+)(?:,\d+)?(?![\s\S])/};
const commaTrial=value=>({before:'entry;value\nq7;-5,20',after:"entry;value\nq7;'-5,"+value,
  key:'entry',amount:'value',delimiter:'semicolon',numberStyle:'comma'});
const commaTrials={changedDigits:commaTrial('21'),sameDigits:commaTrial('20')};
const negativeIssues={...identifierIssues,prefix_added:'Apostrophe added; the negative spelling is otherwise identical',
  prefix_added_spelling_changed:'Apostrophe added and the negative spelling also changed'};
function negativeRoundtrip(input){
  const format=negativeSpelling[input.numberStyle];
  if(!Object.hasOwn(negativeSpelling,input.numberStyle))throw Error('Choose dot or comma decimals.');
  const {paired,ordered}=pairCsvExports(input,input.amount),findings=[];
  let baseline=0;
  for(const item of ordered){
    if(item.issue){findings.push(item);continue;}
    const x=item.a.value,y=item.b.value;
    if(!format.test(x))continue;
    baseline++;
    if(y.startsWith("'")&&format.test(y.slice(1)))
      findings.push({...item,issue:x===y.slice(1)?'prefix_added':'prefix_added_spelling_changed'});
  }
  return {paired,baseline,findings};
}
function negativeReport(input){
  const {paired,baseline,findings}=negativeRoundtrip(input);
  const at=(side,r)=>side+' record '+r.record+' (line '+r.start+(r.start===r.end?'':'–'+r.end)+')';
  return ['Exact unique key pairs: '+paired+'; pairs with a plain negative in the original: '+baseline+'.',
    'New negative-number apostrophes: '+findings.filter(({issue})=>issue.startsWith('prefix_added')).length+'; all findings: '+findings.length+'.',
    ...(!baseline?['No eligible original negatives; this is not a pass.']:[]),
    ...findings.slice(0,50).map(({issue,a,b})=>[negativeIssues[issue],...(a?[at('before',a)]:[]),...(b?[at('after',b)]:[])].join(' · ')),
    ...(findings.length>50?['First 50 shown. Download all finding positions.']:[]),
    'Checks this prefix regression only. It does not compare numeric totals, edit output, or assess formula safety.'].join('\n');
}
const amountFormatLabels={row_width:'record width differs from the header',missing_amount:'amount is blank',invalid_amount_syntax:'amount is not a decimal in the selected format',bad_grouping:'amount has malformed or mixed thousands groups',wrong_decimal_separator:'amount contains a nonselected separator',too_many_fraction_digits:'amount exceeds the chosen fractional digits',too_many_whole_digits:'amount exceeds the chosen whole-part digit capacity'};
function amountTextIssue(value,format,max,signed=true,wholeMax=null){
  const tooWide=part=>wholeMax!==null&&part.replace(/[ \u00a0\u202f]/g,'').replace(/^0+/,'').length>wholeMax;
  if(!signed&&/^[+-]/.test(value))return 'invalid_amount_syntax';
  if(format==='fr-grouped'&&/[ \u00a0\u202f]/.test(value)){
    const grouped=(signed?/^[+-]?([1-9][0-9]{0,2}([ \u00a0\u202f])[0-9]{3}(?:\2[0-9]{3})*)(?:([.,])([0-9]+))?$/:/^([1-9][0-9]{0,2}([ \u00a0\u202f])[0-9]{3}(?:\2[0-9]{3})*)(?:([.,])([0-9]+))?$/).exec(value);
    if(!grouped||grouped[0]!==value)return 'bad_grouping';
    if(grouped[3]&&grouped[3]!==',')return 'wrong_decimal_separator';
    if(grouped[4]?.length>max)return 'too_many_fraction_digits';
    if(tooWide(grouped[1]))return 'too_many_whole_digits';
    return;
  }
  const m=(signed?/^[+-]?[0-9]+(?:([.,])([0-9]+))?$/:/^[0-9]+(?:([.,])([0-9]+))?$/).exec(value);
  if(!m||m[0]!==value)return 'invalid_amount_syntax';
  if(m[1]&&m[1]!==(format==='dot'?'.':','))return 'wrong_decimal_separator';
  if(m[2]?.length>max)return 'too_many_fraction_digits';
  if(wholeMax!==null&&tooWide(value.replace(/^[+-]/,'').split(/[.,]/,1)[0]))return 'too_many_whole_digits';
}
function signedAmountFormat({data,column,delimiter='comma',decimal='dot',scale='2',whole=''}){
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 CSV text, not a spreadsheet or binary file.');
  const max=uint(scale,'Maximum fractional digits',0,9);
  const wholeDigits=String(whole??'').trim();
  const wholeMax=wholeDigits===''?null:uint(wholeDigits,'Maximum whole digits',0,38);
  if(!['dot','comma','fr-grouped'].includes(decimal))throw Error('Choose a supported decimal format.');
  const [header,...rows]=records(data,dialect(delimiter),true);
  if(!header||header.blankLine||typeof column!=='string'||!column.trim())throw Error('Supply a first-record header and one exact amount column name.');
  const columns=header.cells.flatMap((cell,i)=>cell===column?[i]:[]);
  if(columns.length!==1)throw Error('The chosen amount heading must occur exactly once in the first source record.');
  const findings=[];let checked=0,skipped=0;
  rows.forEach((row,i)=>{
    if(row.blankLine){skipped++;return;}
    checked++;
    let issue;
    if(row.fields!==header.fields)issue='row_width';
    else{
      const value=row.cells[columns[0]];
      issue=value===''?'missing_amount':amountTextIssue(value,decimal,max,true,wholeMax);
    }
    if(issue)findings.push([i+2,row.start,row.end,issue]);
  });
  if(!checked)throw Error('Supply at least one data record after the header.');
  return {checked,skipped,findings};
}
function splitAmountFormat({data,debit,credit,delimiter='comma',decimal='dot',scale='2'}){
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 CSV text, not a spreadsheet or binary file.');
  const max=uint(scale,'Maximum fractional digits',0,9);
  if(!['dot','comma','fr-grouped'].includes(decimal))throw Error('Choose a supported decimal format.');
  if(!debit?.trim()||!credit?.trim()||debit===credit)throw Error('Supply two different exact column headings.');
  const [header,...rows]=records(data,dialect(delimiter),true);
  if(!header||header.blankLine)throw Error('The first source record must be the header.');
  const indexes=[debit,credit].map(name=>{
    const hits=header.cells.flatMap((cell,i)=>cell===name?[i]:[]);
    if(hits.length!==1)throw Error('Both selected headings must occur exactly once in the first source record.');
    return hits[0];
  });
  const findings=[];let checked=0,skipped=0;
  rows.forEach((row,i)=>{
    if(row.blankLine){skipped++;return;}
    checked++;
    const add=(side,issue)=>findings.push([i+2,row.start,row.end,side,issue]);
    if(row.fields!==header.fields){add('row','row_width');return;}
    const values=indexes.map(index=>row.cells[index]);
    const issues=values.map(v=>v===''?undefined:amountTextIssue(v,decimal,max,false));
    issues.forEach((issue,j)=>{if(issue)add(j===0?'debit':'credit',issue);});
    if(issues.some(Boolean))return;
    const active=values.filter(v=>/[1-9]/.test(v)).length;
    if(active!==1)add('row',active===2?'both_sides_nonzero':'neither_side_nonzero');
  });
  if(!checked)throw Error('Supply at least one data record after the header.');
  return {checked,skipped,findings};
}
const directionId='bank-csv-amount-direction-preflight';
const directionSample='memo;amount;type\n"Fictional\npurchase";42,33;Debit\nFictional deposit;1200,00;Credit';
const directionFixtureInput={data:directionSample,amount:'amount',direction:'type',outflow:'Debit',inflow:'Credit',
  delimiter:'semicolon',decimal:'comma',mode:'magnitude'};
const signedDirectionInput={...directionFixtureInput,mode:'signed',data:directionSample.replace(';42,33;Debit',';-42,33;Debit')};
const directionLabels={...amountFormatLabels,unknown_direction:'direction is not one of the configured labels',
  missing_direction:'direction is blank',signed_magnitude:'magnitude-only input must not have a plus or minus sign',
  conflicting_sign:'amount sign disagrees with the configured direction'};
function directionAmounts({data,amount='amount',direction='type',outflow='Debit',inflow='Credit',delimiter='semicolon',decimal='comma',mode='magnitude'}){
  if(!['magnitude','signed'].includes(mode))throw Error('Choose unsigned magnitudes or already signed amounts.');
  if([outflow,inflow].some(v=>typeof v!=='string'||!v.trim()||/[\x00-\x1f\x7f]/.test(v))||outflow===inflow)
    throw Error('Select two different nonblank direction labels.');
  if(!amount?.trim()||!direction?.trim()||amount===direction)throw Error('Select two different exact column headings.');
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 CSV, not a spreadsheet or binary file.');
  const cents=bankCentsReader(decimal);
  const [header,...rows]=records(data,dialect(delimiter),true);
  const [a,d]=[amount,direction].map(name=>{
    const hits=header.cells.flatMap((cell,i)=>cell===name?[i]:[]);
    if(header.blankLine||hits.length!==1)throw Error('Both chosen headings must appear exactly once in the first logical record.');
    return hits[0];
  });
  let checked=0,skipped=0,net=0n,asWritten=0n;
  const findings=[],signedRows=[];
  rows.forEach((row,i)=>{
    if(row.blankLine){skipped++;return;}
    checked++;
    const issue=code=>findings.push([i+2,row.start,row.end,code]);
    if(row.fields!==header.fields){issue('row_width');return;}
    const value=row.cells[a],label=row.cells[d];
    const multiplier=label===outflow?-1n:label===inflow?1n:0n;
    if(!multiplier){issue(label===''?'missing_direction':'unknown_direction');return;}
    const parsed=cents(value);
    if(parsed===undefined){issue(value===''?'missing_amount':'invalid_amount_syntax');return;}
    if(mode==='magnitude'&&/^[+-]/.test(value)){issue('signed_magnitude');return;}
    if(mode==='signed'&&parsed*multiplier<0n){issue('conflicting_sign');return;}
    asWritten+=parsed;
    net+=mode==='signed'?parsed:parsed*multiplier;
    if(mode==='magnitude'&&parsed>0n&&multiplier===-1n)signedRows.push([i+2,row.start,row.end]);
  });
  if(!checked)throw Error('Supply at least one data record after the header.');
  return {checked,skipped,net,asWritten,findings,signedRows};
}
function isCalendarDate(year,month,day){
  if(year<1||month<1||month>12||day<1)return false;
  const leap=year%4===0&&(year%100!==0||year%400===0);
  return day<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
}
function slashDateClass(value){
  const m=/^([0-9]{2})\/([0-9]{2})\/([0-9]{4})$/.exec(value);
  if(!m||m[0]!==value)return '';
  const a=Number(m[1]),b=Number(m[2]),year=Number(m[3]);
  const dmy=isCalendarDate(year,b,a),mdy=isCalendarDate(year,a,b);
  if(dmy&&mdy)return a===b?'same':'ambiguous';
  return dmy?'dmy':mdy?'mdy':'invalid';
}
function bankDateIssue(value,format,slash){
  if(!value)return 'missing_date';
  if(format==='iso'){
    const m=/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value);
    if(!m||m[0]!==value)return 'format_mismatch';
    return isCalendarDate(Number(m[1]),Number(m[2]),Number(m[3]))?undefined:'invalid_calendar_date';
  }
  if(!slash)return 'format_mismatch';
  if(slash==='invalid')return 'invalid_calendar_date';
  if(slash==='ambiguous')return 'ambiguous_day_month';
  if(slash!=='same'&&slash!==format)return 'opposite_order_only';
}
const bankDateLabels={row_width:'record width differs from the header',missing_date:'date is blank',format_mismatch:'date does not match the selected text format',invalid_calendar_date:'not a valid calendar date',opposite_order_only:'invalid in this order; only the opposite slash order is valid',ambiguous_day_month:'valid in both slash orders, with different dates'};
function bankDateReview({data,column,delimiter='semicolon',format='dmy'}){
  const positions=[],first={};
  const codes={dmy:'day_first_only',mdy:'month_first_only',ambiguous:'ambiguous_day_month',same:'same_either_way',invalid:'invalid_calendar_date'};
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 CSV text, not a spreadsheet or binary file.');
  if(!['iso','dmy','mdy'].includes(format))throw Error('Choose one supported date format.');
  const [header,...rows]=records(data,dialect(delimiter),true);
  if(!header||header.blankLine||typeof column!=='string'||!column.trim())throw Error('Supply a first-record header and one exact date column name.');
  const matching=header.cells.flatMap((cell,i)=>cell===column?[i]:[]);
  if(matching.length!==1)throw Error('The selected date heading must occur exactly once in the first source record.');
  const findings=[], evidence={dmy:0,mdy:0,ambiguous:0,same:0};let checked=0,skipped=0,warnings=0;
  rows.forEach((row,i)=>{
    if(row.blankLine){skipped++;return;}
    checked++;
    const validWidth=row.fields===header.fields;
    const value=validWidth?row.cells[matching[0]]:'';
    const slash=slashDateClass(value);
    if(Object.hasOwn(evidence,slash))evidence[slash]++;
    const code=!validWidth?'row_width':!value?'missing_date':codes[slash]??'not_slash_format';
    positions.push([i+2,row.start,row.end,code]);
    if((slash==='dmy'||slash==='mdy')&&!first[slash])
      first[slash]=row.start===row.end?'line '+row.start:'lines '+row.start+'–'+row.end;
    const issue=validWidth?bankDateIssue(value,format,slash):'row_width';
    if(!issue)return;
    const level=issue==='ambiguous_day_month'?'warning':'error';
    if(level==='warning')warnings++;
    findings.push([i+2,row.start,row.end,level,issue]);
  });
  if(!checked)throw Error('Supply at least one data record after the header.');
  return {checked,skipped,warnings,findings,evidence,positions,first};
}
function bankDateEvidenceSummary({dmy,mdy,ambiguous,same},format){
  if(format==='iso'&&!dmy&&!mdy&&!ambiguous&&!same)return [];
  return ['Slash-date evidence: DD/MM only '+dmy+'; MM/DD only '+mdy+'; meaning changes if swapped '+ambiguous+'; same either way '+same+'.',
    dmy&&mdy?'The evidence conflicts across rows; no single slash order fits every valid slash date. Confirm the source before importing.':dmy||mdy?
      (dmy?'DD/MM':'MM/DD')+' has the only order-specific evidence here; confirm the source before applying it to ambiguous rows.':
      'No order-specific date evidence; confirm the source rather than guessing.'];
}
const bankMonthShiftId='bank-csv-monthly-date-shift-review';
const monthShiftLabels={row_width:'record width differs from the header',missing_date:'date is blank',format_mismatch:'expected zero-padded slash date',invalid_calendar_date:'not a valid calendar date in either order',dmy_only:'valid only when day-first',mdy_only:'valid only when month-first',invalid_amount:'expected a signed decimal amount with no grouping and at most two decimal places'};
function bankCentsReader(decimal){
  if(!['dot','comma'].includes(decimal))throw Error('Choose dot or comma as the amount decimal mark.');
  const pattern=decimal==='dot'?/^([+-]?)([0-9]{1,16})(?:\.([0-9]{1,2}))?$/:/^([+-]?)([0-9]{1,16})(?:,([0-9]{1,2}))?$/;
  return text=>{
    const m=pattern.exec(text);
    if(!m||m[0]!==text)return;
    return (BigInt(m[2])*100n+BigInt((m[3]??'').padEnd(2,'0')))*(m[1]==='-'?-1n:1n);
  };
}
const monthTrial=(amount)=>({data:'posted;amount\n04/05/2026;25.00\n05/04/2026;'+amount,
  dateColumn:'posted',amountColumn:'amount',delimiter:'semicolon',decimal:'dot'});
const monthTrials={equalSwap:monthTrial('25.00'),centSwap:monthTrial('25.01')};
function readMonthlyShift({data,dateColumn,amountColumn,delimiter='semicolon',decimal='dot'}){
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 CSV text, not a spreadsheet or binary file.');
  const readCents=bankCentsReader(decimal);
  if(dateColumn===amountColumn)throw Error('Choose different headings for the date and amount.');
  const [header,...rows]=records(data,dialect(delimiter),true);
  const locate=heading=>{
    const matches=header?.cells.flatMap((cell,i)=>cell===heading?[i]:[])??[];
    if(!header||header.blankLine||typeof heading!=='string'||!heading.trim()||matches.length!==1)
      throw Error('Each selected heading must occur exactly once in the first record.');
    return matches[0];
  };
  const dateIndex=locate(dateColumn),amountIndex=locate(amountColumn);
  const groups=new Map(),findings=[];
  let checked=0,excluded=0,skipped=0,moved=0,net=0n;
  const add=(year,month,side,cents,row,changesMonth)=>{
    const key=year+'-'+month;
    if(!groups.has(key))groups.set(key,{count:[0,0],net:[0n,0n],out:0,lines:[]});
    const group=groups.get(key);
    group.count[side]++;group.net[side]+=cents;
    if(changesMonth&&side===0){
      group.out++;
      if(group.lines.length<5)group.lines.push(row.start===row.end?String(row.start):row.start+'–'+row.end);
    }
  };
  rows.forEach((row,i)=>{
    if(row.blankLine){skipped++;return;}
    checked++;
    const recordIssue=issue=>findings.push([i+2,row.start,row.end,issue]);
    if(row.fields!==header.fields){excluded++;recordIssue('row_width');return;}
    const date=row.cells[dateIndex],slash=slashDateClass(date),cents=readCents(row.cells[amountIndex]);
    const dateIssue=!date?'missing_date':!slash?'format_mismatch':slash==='invalid'?'invalid_calendar_date':slash==='dmy'||slash==='mdy'?slash+'_only':'';
    const validAmount=cents!==undefined;
    if(dateIssue)recordIssue(dateIssue);
    if(!validAmount)recordIssue('invalid_amount');
    if(dateIssue||!validAmount){excluded++;return;}
    const [first,second,year]=date.split('/');
    if(first!==second)moved++;
    net+=cents;
    add(year,second,0,cents,row,first!==second);add(year,first,1,cents,row,false);
  });
  if(!checked)throw Error('Supply at least one data record after the header.');
  return {groups,findings,checked,excluded,skipped,moved,net};
}
function monthShiftSigned(cents){
  const absolute=cents<0n?-cents:cents;
  return (cents<0n?'-':cents>0n?'+':'')+(absolute/100n)+'.'+String(absolute%100n).padStart(2,'0');
}
const bankCutoffId='bank-csv-posted-date-cutoff-review';
const bankCutoffSample='purchase_date,posted_date,amount,memo\n2026-12-29,2026-12-30,-40.00,In both\n2026-12-31,2027-01-02,-90.00,Debit across cutoff\n2026-12-31,2027-01-03,+90.00,Credit across cutoff\n2027-01-01,2027-01-02,-20.00,Outside both';
const refundCutoffSample='refund_id,order_date,refund_processed_date,refund_amount,currency\nDEMO-1,2026-12-04,2026-12-09,25.00,USD\nDEMO-2,2026-12-31,2027-01-03,75.00,USD\nDEMO-3,2026-11-28,2026-12-02,75.00,USD\nDEMO-4,2026-11-27,2026-11-30,10.00,USD';
const bankCutoffLabels={row_width:'record width differs from the header',invalid_transaction_date:'transaction date is missing or not a valid YYYY-MM-DD date',invalid_posted_date:'posted date is missing or not a valid YYYY-MM-DD date',invalid_amount:monthShiftLabels.invalid_amount,transaction_only:'in period by transaction date only',posted_only:'in period by posted date only'};
const validIsoBankDate=text=>typeof text==='string'&&bankDateIssue(text,'iso')===undefined;
function bankCutoff({data,transactionColumn,postedColumn,amountColumn,startDate,endDate,delimiter='comma',decimal='dot'}){
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 CSV text, not a spreadsheet or binary file.');
  if(!validIsoBankDate(startDate)||!validIsoBankDate(endDate)||startDate>endDate)
    throw Error('Choose a valid inclusive start and end date in YYYY-MM-DD order.');
  const headings=[transactionColumn,postedColumn,amountColumn];
  if(new Set(headings).size!==3)throw Error('Choose three different headings.');
  const readCents=bankCentsReader(decimal);
  const [header,...rows]=records(data,dialect(delimiter),true);
  const indices=headings.map(heading=>{
    const matches=header?.cells.flatMap((cell,i)=>cell===heading?[i]:[])??[];
    if(!header||header.blankLine||typeof heading!=='string'||!heading.trim()||matches.length!==1)
      throw Error('Each selected heading must occur exactly once in the first record.');
    return matches[0];
  });
  const groups=Object.fromEntries(['both','transaction_only','posted_only','neither'].map(key=>[key,{rows:0,net:0n}]));
  const findings=[];let checked=0,skipped=0,blocked=0;
  const inScope=date=>date>=startDate&&date<=endDate;
  rows.forEach((row,i)=>{
    if(row.blankLine){skipped++;return;}
    checked++;
    const record=issue=>findings.push([i+2,row.start,row.end,issue]);
    if(row.fields!==header.fields){blocked++;record('row_width');return;}
    const [transaction,posted,amount]=indices.map(j=>row.cells[j]), cents=readCents(amount);
    const okT=validIsoBankDate(transaction),okP=validIsoBankDate(posted);
    if(!okT)record('invalid_transaction_date');
    if(!okP)record('invalid_posted_date');
    if(cents===undefined)record('invalid_amount');
    if(!okT||!okP||cents===undefined){blocked++;return;}
    const t=inScope(transaction),p=inScope(posted);
    const key=t?(p?'both':'transaction_only'):(p?'posted_only':'neither');
    groups[key].rows++;groups[key].net+=cents;
    if(t!==p)record(key);
  });
  if(!checked)throw Error('Supply at least one data record after the header.');
  return {checked,skipped,blocked,findings,groups};
}
const bankIdPriorSample='ref,memo\n001,"Fictional\nprior purchase"\n002,Same payment amount\n005,Other prior purchase';
const bankIdNewSample='transaction_id,memo\n001,Same ID across exports\n004,Same payment amount\n004,Repeated in incoming\n,No ID';
const bankIdPriorComparison='ref,amount,memo\n001,-125.40,"Fictional\nprior amount"\n002,-25.10,Same amount\n003,-8.75,Incomplete pair\n004,-12.25,Repeated incoming ID';
const bankIdNewComparison='transaction_id,posted_amount,memo\n001,-125.75,Amount text changed\n002,-25.10,Same amount\n003,,Missing value\n004,-12.25,First occurrence\n004,-12.25,Second occurrence';
const bankIdOverlapId='bank-csv-transaction-id-overlap-check';
const countPrior='ref\nTEST-A\nTEST-A\nTEST-B',countIncoming='transaction_id\nTEST-A\nTEST-B\nTEST-B';
const bankIdExclusionLabels={missing_id:'missing ID',row_width:'wrong field count',id_outer_whitespace:'outer whitespace',id_control_character:'control character'};
const bankIdFindingLabels={...bankIdExclusionLabels,cross_file_id:'same ID in both files',cross_file_with_repetition:'same ID in both files, repeated within one or both',repeated_within_file:'ID repeated within this file',selected_field_differs:'same ID, different selected field text',selected_field_empty:'same ID, blank selected field in at least one file'};
function bankIdOverlap({prior,incoming,priorId,incomingId,delimiter='comma',priorField='',incomingField=''}){
  const groups=new Map(),findings=[],checked={prior:0,incoming:0},usable={prior:0,incoming:0};
  const sep=dialect(delimiter);
  const compare=Boolean(priorField||incomingField);
  if(compare&&(typeof priorField!=='string'||typeof incomingField!=='string'||!priorField.trim()||!incomingField.trim()))
    throw Error('Enter both comparison headings, or leave both blank.');
  const fieldReview=compare?{same:0,different:0,blank:0,repeated:0}:null;
  for(const [side,text,heading,field] of [['prior',prior,priorId,priorField],['incoming',incoming,incomingId,incomingField]]){
    if(String(text??'').includes('\0'))throw Error(side+': use UTF-8 CSV, not a spreadsheet or binary file.');
    let rows;
    try{rows=records(text,sep,true);}
    catch(error){throw Error(side+': '+error.message);}
    const [header,...body]=rows;
    const indices=header?.cells.flatMap((cell,i)=>cell===heading?[i]:[])??[];
    if(!header||header.blankLine||typeof heading!=='string'||!heading.trim()||indices.length!==1)
      throw Error(side+': the exact ID heading must occur once in the first record.');
    const fieldIndices=compare?header.cells.flatMap((cell,i)=>cell===field?[i]:[]):[];
    if(compare&&(fieldIndices.length!==1||fieldIndices[0]===indices[0]))
      throw Error(side+': the comparison heading must occur once and must differ from the ID heading.');
    body.forEach((row,i)=>{
      if(row.blankLine)return;
      checked[side]++;
      const position=[side,i+2,row.start,row.end];
      const id=row.cells[indices[0]];
      if(row.fields!==header.fields){findings.push([...position,'','row_width']);return;}
      if(!id?.trim()){findings.push([...position,'','missing_id']);return;}
      if(id!==id.trim()){findings.push([...position,'','id_outer_whitespace']);return;}
      if(/[\u0000-\u001f\u007f]/.test(id)){findings.push([...position,'','id_control_character']);return;}
      usable[side]++;
      if(!groups.has(id))groups.set(id,{prior:[],incoming:[]});
      groups.get(id)[side].push({position,field:row.cells[fieldIndices[0]]});
    });
    if(!checked[side])throw Error(side+': supply at least one nonblank data record.');
  }
  const imbalances=[];
  let overlap=0,repeatedPrior=0,repeatedIncoming=0,group=0;
  for(const {prior,incoming} of groups.values()){
    const cross=prior.length>0&&incoming.length>0,repeat=prior.length>1||incoming.length>1;
    if(cross)overlap++;
    if(prior.length>1)repeatedPrior++;
    if(incoming.length>1)repeatedIncoming++;
    if(!cross&&!repeat)continue;
    group++;
    if(cross&&prior.length!==incoming.length)imbalances.push([group,prior.length,incoming.length]);
    let issue=cross?(repeat?'cross_file_with_repetition':'cross_file_id'):'repeated_within_file';
    if(cross&&fieldReview){
      if(repeat)fieldReview.repeated++;
      else if(!prior[0].field.trim()||!incoming[0].field.trim()){
        fieldReview.blank++;
        issue='selected_field_empty';
      }else if(prior[0].field!==incoming[0].field){
        fieldReview.different++;
        issue='selected_field_differs';
      }else fieldReview.same++;
    }
    for(const {position} of [...prior,...incoming])findings.push([...position,group,issue]);
  }
  findings.sort((a,b)=>a[0]===b[0]?a[1]-b[1]:a[0]==='prior'?-1:1);
  return {imbalances,checked,usable,overlap,repeatedPrior,repeatedIncoming,findings,fieldReview};
}
function bankIdCoverage(findings){
  const counts={prior:{},incoming:{}};
  for(const [side,,,,,issue] of findings)if(Object.hasOwn(bankIdExclusionLabels,issue))counts[side][issue]=(counts[side][issue]??0)+1;
  return ['prior','incoming'].flatMap(side=>{
    const reasons=Object.entries(bankIdExclusionLabels).flatMap(([code,label])=>counts[side][code]?[label+' '+counts[side][code]]:[]);
    return reasons.length?[(side==='prior'?'Prior':'Incoming')+' exclusions: '+reasons.join('; ')+'.']:[];
  });
}
const bankMultiplicityId='bank-csv-payment-multiplicity-review';
const bankMultiplicityBefore='posted,amount,memo\n2026-12-05,-25.10,"Fictional\nstationery"\n2026-12-05,-25.10,"Fictional\nstationery"\n2026-12-06,-10.00,Fictional taxi';
const bankMultiplicityAfter='posted,amount,memo\n2026-12-05,-25.1,"Fictional\nstationery"\n2026-12-06,-10,Fictional taxi\n2026-12-06,-10.00,Fictional taxi';
const bankMultiplicitySpellingOnly=bankMultiplicityBefore.replace('-25.10','-25.1');
const bankSpellingMixBefore=['-25.10','-25.10','-25.1'].reduce((csv,value)=>
  csv+'\n2026-12-05,'+value+',Fictional supplies','posted,amount,memo');
const bankSpellingMixAfter=bankSpellingMixBefore.replace('-25.10,Fictional supplies','-25.1,Fictional supplies');
const bankMultiplicityAfterMapped='Description;Net;Booking date\n"Fictional\nstationery";-25,10;2026-12-05\nFictional taxi;-10,0;2026-12-06\nFictional taxi;-10,00;2026-12-06';
const bankMultiplicityAfterSplit='Description;Debit;Credit;Booking date\n"Fictional\nstationery";25,10;;2026-12-05\nFictional taxi;10,0;0;2026-12-06\nFictional taxi;10,00;;2026-12-06';
const bankCentCollisionSource='Date,Description,Amount\n2026-03-12,Fixture debit,-90071992547409.90\n2026-03-12,Fixture debit,-90071992547409.91\n2026-03-12,Ordinary control,-12.34\n2026-03-12,Ordinary control,-12.35';
const bankCentCollisionReadback=bankCentCollisionSource.replace('-90071992547409.90','-90071992547409.91');
const bankBatchSplit='Date,Description,Amount\n2026-11-04,Synthetic payment,-12.50';
const bankBatchCombined=bankBatchSplit+'\n2026-11-04,Synthetic payment,-12.50';
const bankUnicodeHeader='Date,Description,Amount';
const bankUnicodeCoffee='2026-11-21,サンプル珈琲,-12.50',bankUnicodeBooks='2026-11-21,サンプル書店,-12.50';
const bankUnicodeReadback=[bankUnicodeHeader,bankUnicodeCoffee].join('\n');
const bankUnicodeSource=[bankUnicodeHeader,bankUnicodeCoffee,bankUnicodeBooks].join('\n');
const bankUnicodeReordered=[bankUnicodeHeader,bankUnicodeBooks,bankUnicodeCoffee].join('\n');
const bankMultiplicityExampleField=(key,text)=>key==='before'
  ?csvSampleMatch(text,bankMultiplicityBefore,bankCentCollisionSource,bankBatchCombined,bankUnicodeSource,bankSpellingMixBefore)
  :key==='after'&&csvSampleMatch(text,bankMultiplicityAfter,bankMultiplicitySpellingOnly,bankMultiplicityAfterMapped,bankMultiplicityAfterSplit,bankCentCollisionReadback,bankBatchSplit,bankUnicodeReadback,bankUnicodeReordered,bankSpellingMixAfter);
const multiplicityLabels={invalid_row_width:'wrong field count',invalid_date:'missing or invalid YYYY-MM-DD date',invalid_amount:'missing or invalid signed decimal amount',invalid_split_amount:'expected unsigned debit and credit cells with exactly one nonzero amount',missing_memo:'memo is blank',lower_after:'group has fewer occurrences after',higher_after:'group has more occurrences after'};
function bankMultiplicity({before,after,dateColumn,amountColumn,memoColumn,delimiter='comma',decimal='dot',
  afterDateColumn='',afterAmountColumn='',afterMemoColumn='',afterDelimiter='same',afterDecimal='same',
  beforeDebitColumn='',beforeCreditColumn='',afterDebitColumn='',afterCreditColumn=''}){
  const groups=new Map(),rows={before:0,after:0},bad={before:0,after:0},findings=[];
  const compareSpelling=!beforeDebitColumn&&!beforeCreditColumn&&!afterDebitColumn&&!afterCreditColumn&&
    (afterDecimal==='same'||afterDecimal===decimal);
  const baseHeadings=[dateColumn,amountColumn,memoColumn];
  for(const [side,text,layout,selectedSeparator,selectedDecimal,debit,credit] of [
    ['before',before,baseHeadings,delimiter,decimal,beforeDebitColumn,beforeCreditColumn],
    ['after',after,[afterDateColumn||dateColumn,afterAmountColumn||amountColumn,afterMemoColumn||memoColumn],
      afterDelimiter==='same'?delimiter:afterDelimiter,afterDecimal==='same'?decimal:afterDecimal,afterDebitColumn,afterCreditColumn]
  ]){
    const split=Boolean(debit||credit);
    if(split&&(!debit||!credit))throw Error(side+': select both debit and credit headings, or leave both blank.');
    const headings=split?[layout[0],debit,layout[2],credit]:layout;
    if(new Set(headings).size!==headings.length)throw Error(side+': choose '+(split?'four':'three')+' different headings.');
    const sep=dialect(selectedSeparator),readCents=bankCentsReader(selectedDecimal);
    const unsigned=cell=>cell===''?0n:/^[0-9]/.test(cell)?readCents(cell):undefined;
    if(String(text??'').includes('\0'))throw Error(side+': use UTF-8 CSV, not a spreadsheet or binary file.');
    let parsed;
    try{parsed=records(text,sep,true);}
    catch(error){throw Error(side+': '+error.message);}
    const [header,...body]=parsed;
    const indices=headings.map(heading=>{
      const matches=header?.cells.flatMap((cell,i)=>cell===heading?[i]:[])??[];
      if(!header||header.blankLine||typeof heading!=='string'||!heading.trim()||matches.length!==1)
        throw Error(side+': each selected heading must occur exactly once in the first record.');
      return matches[0];
    });
    body.forEach((row,i)=>{
      if(row.blankLine)return;
      rows[side]++;
      const pos=[side,i+2,row.start,row.end];
      if(row.fields!==header.fields){bad[side]++;findings.push([...pos,'','','','invalid_row_width']);return;}
      const [date,amount,memo,inflow]=indices.map(index=>row.cells[index]);
      let cents;
      if(split){
        const debitCents=unsigned(amount),creditCents=unsigned(inflow);
        if(debitCents!==undefined&&creditCents!==undefined&&(debitCents===0n)!==(creditCents===0n))
          cents=creditCents-debitCents;
      }else cents=readCents(amount);
      const issue=!validIsoBankDate(date)?'invalid_date':cents===undefined?(split?'invalid_split_amount':'invalid_amount'):!memo.trim()?'missing_memo':'';
      if(issue){bad[side]++;findings.push([...pos,'','','',issue]);return;}
      const key=JSON.stringify([date,String(cents),memo]);
      if(!groups.has(key))groups.set(key,{before:[],after:[]});
      const bucket=groups.get(key);
      bucket[side].push(pos);
      if(compareSpelling){
        const counts=bucket[side+'Text']??=new Map();
        counts.set(amount,(counts.get(amount)??0)+1);
      }
    });
  }
  if(rows.before+rows.after===0)throw Error('Supply at least one data record across the two exports.');
  if(bad.before+bad.after)return {rows,bad,findings};
  let lower=0,higher=0,equalRepeated=0,group=0,spellingDifferences=0,spellingOnly=0;
  for(const {before:b,after:a,beforeText,afterText} of groups.values()){
    if(beforeText&&afterText&&(beforeText.size!==afterText.size||
       [...beforeText].some(([value,count])=>!afterText.has(value)||
         (b.length===a.length&&afterText.get(value)!==count)))){
      spellingDifferences++;
      if(b.length===a.length)spellingOnly++;
    }
    if(b.length===a.length){if(b.length>1)equalRepeated++;continue;}
    const issue=a.length<b.length?'lower_after':'higher_after';
    if(a.length<b.length)lower++;else higher++;
    group++;
    for(const pos of [...b,...a])findings.push([...pos,group,b.length,a.length,issue]);
  }
  findings.sort((a,b)=>a[0]===b[0]?a[1]-b[1]:a[0]==='before'?-1:1);
  return {rows,bad,findings,lower,higher,equalRepeated,spellingDifferences,spellingOnly};
}
const payoutScopeId='stripe-payout-report-scope-check';
const payoutSingle='automatic_payout_id,balance_transaction_id,currency,gross,fee,net\npo_ExampleA,txn_ExampleA,usd,10.00,0.50,9.50';
const payoutScopeSample='automatic_payout_id,balance_transaction_id,currency\npo_KitDemo,txn_KitA,usd\npo_KitOther,txn_KitB,usd\npo_KitDemo,txn_KitC,eur\n,txn_KitD,usd\npo_KitDemo,txn_KitE,usd\npo_KitOther,txn_KitE,usd';
const payoutCleanSample='automatic_payout_id,balance_transaction_id,currency,gross,fee,net\npo_KitDemo,txn_KitA,usd,100.00,3.00,96.00\npo_KitOther,txn_KitB,usd,500.00,4.00,496.00\npo_KitDemo,txn_KitC,usd,-20.00,-1.25,-18.75';
const payoutChannelSample='automatic_payout_id,balance_transaction_id,currency,gross,fee,net,merchant_tour,merchant_channel\npo_KitDemo,txn_KitTourA,usd,1000.00,30.00,970.00,A,Web\npo_KitDemo,txn_KitTourARefund,usd,-200.00,0.00,-200.00,A,Web\npo_KitDemo,txn_KitTourB,usd,800.00,20.00,780.00,B,Messenger\npo_KitOther,txn_KitNext,usd,50.00,2.00,48.00,B,Messenger';
const payoutAmountNames=['gross','fee','net'];
const stripeId=(value,prefix)=>typeof value==='string'&&value.trim()===value&&value.length<=96&&value.startsWith(prefix)&&/^[A-Za-z0-9_]+$/.test(value.slice(prefix.length));
const isCurrency=value=>/^[A-Za-z]{3}$/.test(value)&&value.trim()===value;
function payoutScope({report,payout,currency}){
 if(!stripeId(payout,'po_')||typeof currency!=='string'||!isCurrency(currency))
  throw Error('Supply one exact automatic payout ID and a three-letter settlement currency.');
 if(String(report??'').includes('\0'))throw Error('Use a UTF-8 comma CSV report, not a spreadsheet or binary file.');
 const [header,...rows]=records(report,',',true);
 const names=['automatic_payout_id','balance_transaction_id','currency'];
 if(!header||!rows.length||names.some(name=>header.cells.filter(cell=>cell===name).length!==1))
  throw Error('Use an itemized report with automatic_payout_id, balance_transaction_id and currency exactly once; not a summary report.');
 const columns=names.map(name=>header.cells.indexOf(name));
 const amountColumns=payoutAmountNames.map(name=>header.cells.filter(cell=>cell===name).length===1?header.cells.indexOf(name):-1);
 const seen=new Map(),lines=[],selected=[];
 for(const row of rows){
  if(row.blankLine)continue;
  if(row.fields!==header.fields)throw Error('Physical line '+row.start+': record width differs from the header.');
  const [owner,txn,code]=columns.map(column=>row.cells[column]);
  lines.push({owner,txn,code,start:row.start,end:row.end});
  if(owner===payout)selected.push([row.start,amountColumns.map(column=>row.cells[column])]);
  if(stripeId(txn,'txn_'))seen.set(txn,(seen.get(txn)||0)+1);
 }
 if(!lines.length)throw Error('No data records in the supplied report.');
 const findings=[];let clean=0,target=0,other=0,unknown=0;
 for(const row of lines){
  const add=issue=>findings.push([row.start,row.end,issue]);
  if(row.owner!==payout){
   if(stripeId(row.owner,'po_'))other++;
   else{unknown++;add(row.owner===''?'no_automatic_assignment':'invalid_payout_id');}
   continue;
  }
  target++;
  const before=findings.length;
  if(!stripeId(row.txn,'txn_'))add('missing_or_invalid_transaction_id');
  else if(seen.get(row.txn)!==1)add('transaction_id_repeated_in_report');
  if(!isCurrency(row.code))add('missing_or_invalid_currency');
  else if(row.code.toLowerCase()!==currency.toLowerCase())add('different_settlement_currency');
  if(findings.length===before)clean++;
 }
 return {clean,target,other,unknown,findings,selected,hasAmountColumns:!amountColumns.includes(-1)};
}
function privatePayoutTsv(input){
 const r=payoutScope(input);
 if(!r.target||r.clean!==r.target||r.unknown)throw Error('Resolve payout scope findings and select a payout with rows before preparing the TSV.');
 if(!['usd','eur','gbp','cad','aud','nzd','chf'].includes(input.currency.toLowerCase()))
  throw Error('Private TSV supports USD, EUR, GBP, CAD, AUD, NZD and CHF only. The scope check still works for other currencies.');
 if(!r.hasAmountColumns)throw Error('Include gross, fee and net exactly once in the original CSV header.');
 if(r.target>2000)throw Error('The bank tie-out accepts up to 2,000 rows. Do not treat a partial payout as complete.');
 const lines=r.selected.map(([line,amounts])=>{
  for(const [i,amount] of amounts.entries()){
   if(!/^-?\d{1,11}(?:\.\d{1,2})?$/.test(amount)||/[\r\n]/.test(amount))
    throw Error('Physical line '+line+': '+payoutAmountNames[i]+' must be a signed decimal amount without spaces or separators (up to 11 whole digits and 2 decimals).');
  }
  return ['row_'+line,...amounts].join('\t');
 });
 return ['row_id\tgross\tfee\treported_net',...lines].join('\n')+'\n';
}
const naMarkerSample='id,market\n001,NA\n002,"NA"\n003,NULL\n004,\n005,missing\n006," NA "\n007,na';
const pandas233Na=new Set(['-1.#IND','1.#QNAN','1.#IND','-1.#QNAN','#N/A N/A','#N/A','N/A','n/a','NA','<NA>','#NA','NULL','null','NaN','-NaN','nan','-nan','','None']);
function pandasMarkerAudit({data,delimiter='comma',column,markers}){
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 CSV text, not a spreadsheet or binary file.');
  const position=uint(column,'Column position',1,2000);
  const selected=new Set(array(json(markers,'explicit markers'),'explicit markers',
    x=>str(x)&&x.length<=200&&!/[\x00\r\n]/.test(x),true,100));
  const all=records(data,dialect(delimiter),true);
  const nonblank=all.flatMap((record,i)=>record.blankLine?[]:[{...record,index:i+1}]);
  const [header,...rows]=nonblank;
  if(!header||!rows.length)throw Error('Provide a header and at least one data record.');
  if(position>header.fields)throw Error('Column position is outside the header width. Check the separator and column number.');
  let defaults=0,explicit=0;
  const findings=[];
  for(const {index,start,end,cells,fields} of rows){
    if(fields!==header.fields)throw Error('Physical line '+start+': record width differs from the header. Fix the structure before comparing markers.');
    const value=cells[position-1],a=pandas233Na.has(value),b=selected.has(value);
    defaults+=Number(a);explicit+=Number(b);
    if(a||b)findings.push([index,start,end,position,a&&b?'both_lists':a?'pandas_default_only':'explicit_list_only']);
  }
  return {rows:rows.length,defaults,explicit,findings,changed:2*findings.length-defaults-explicit,skipped:all.length-nonblank.length};
}
const mergeNullId='pandas-merge-null-key-preview';
const mergeNullDemo={left:'key,order\n,101\nNA,102\n001,103',right:'key,label\nNULL,north\n,west\n002,east'};
const mergeNullRightAlt='lookup_code,label\nNULL,north\n,west\n002,east';
const normalizeFixture=value=>String(value??'').replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'');
const mergeCases=Object.fromEntries(Object.entries({
  unmatchedNull:'K1,north',matchedNull:',west',repeatedNull:',west\n,east'
}).map(([name,rows])=>[name,{left:'key,order\n,101\n,102',right:'key,label\n'+rows,key:'key',markers:'default',rightKey:'',rightMarkers:''}]));
const mergeNullFictional=(key,raw)=>Object.hasOwn(mergeNullDemo,key)&&
  (Object.values(mergeCases).some(sample=>normalizeFixture(raw)===sample[key])||normalizeFixture(raw)===mergeNullDemo[key]||key==='right'&&normalizeFixture(raw)===mergeNullRightAlt);
function mergeNullReview({left,right,key,markers,rightKey='',rightMarkers=''}){
  const markerList=value=>value==='default'?pandas233Na:new Set(array(json(value,'missing markers'),
    'missing markers',x=>str(x)&&x.length<=200&&!/[\r\n\0]/.test(x),true,100));
  const missing=markerList(markers);
  let rightMissing=missing;
  if(rightMarkers!==''){
    try{rightMissing=markerList(rightMarkers);}
    catch(error){throw Error('Right CSV rule: '+error.message);}
  }
  const side=(raw,label,heading,missing)=>{
    if(typeof heading!=='string'||!heading.trim()||heading.length>160||/[\r\n\0]/.test(heading))
      throw Error(label+': enter the exact key column heading.');
    if(String(raw??'').includes('\0'))throw Error(label+': use a UTF-8 CSV, not a spreadsheet or binary file.');
    const [header,...body]=records(raw,',',true).filter(row=>!row.blankLine);
    const matches=header?.cells.flatMap((cell,i)=>cell===heading?[i]:[])||[];
    if(matches.length!==1)throw Error(label+': the specified key heading must occur exactly once.');
    const found=[];
    for(const {start,end,fields,cells} of body){
      if(fields!==header.fields)throw Error(label+' physical line '+start+': record width differs from the header.');
      if(missing.has(cells[matches[0]]))found.push([start,end]);
    }
    return {count:body.length,found};
  };
  const a=side(left,'Left CSV',key,missing),b=side(right,'Right CSV',rightKey===''?key:rightKey,rightMissing);
  const l=a.found.length,r=b.found.length,pairs=l*r;
  return {a,b,pairs,leftCount:pairs||l,rightCount:pairs||r,outerCount:pairs||(l+r)};
}
const shortExport='id,note\n101,"two\nlines"\n102,done';
const fullExport=shortExport+'\n103,done';
function compareSourceCount(raw,actual){
  const text=String(raw??'').trim();
  if(!text)return [];
  if(!/^[0-9]{1,15}$/.test(text))throw Error('Enter the source total as 1–15 digits without separators, or leave it blank.');
  const expected=Number(text),gap=expected-actual;
  return ['Source total: '+expected+'; exported data records before dropping blanks: '+actual+'.',
    gap===0?'Counts match. Equal totals cannot rule out missing or duplicated records.':
      'Export has '+Math.abs(gap)+' '+(gap>0?'fewer':'extra')+' record'+(Math.abs(gap)===1?'':'s')+'. Check the header, blank rows, filters, snapshot time and export limits.'];
}
const blankTypes=['blank_physical_line','empty_fields','space_or_tab_only'];
function blankRecordAudit({data,delimiter='comma',header='yes'}){
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 CSV text, not a spreadsheet or binary file.');
  if(!['yes','no'].includes(header))throw Error('Choose whether to exclude the first record as a header.');
  const all=records(data,dialect(delimiter),true,false,0,false,1000000,{recordLimit:25000}), findings=[];
  const counts=[0,0,0],skip=header==='yes'?1:0;
  for(let i=skip;i<all.length;i++){
    const {blankLine,cells,start,end,fields}=all[i];
    const kind=blankLine?0:cells.every(cell=>cell==='')?1:cells.every(cell=>/^[ \t]*$/.test(cell))?2:-1;
    if(kind<0)continue;
    counts[kind]++;
    findings.push([i+1,start,end,fields,blankTypes[kind]]);
  }
  const notes=[];
  if(skip&&all[0].blankLine){
    const next=all.findIndex(r=>!r.blankLine);
    notes.push('Header warning: record 1 is a blank physical line. The counts above exclude it as the header.');
    notes.push(next<0?'Skipping blank lines first leaves no header candidate.':
      'Skip blank physical lines first, then use record '+(next+1)+' (starts on line '+all[next].start+') as the header: '+(all.length-counts[0]-2)+' data row'+(all.length-counts[0]===3?'':'s')+'. Check that this is the intended header.');
    findings.unshift([1,1,1,all[0].fields,'blank_header']);
  }
  return {count:all.length-skip,counts,findings,notes};
}
const headerExample='order_id,"Product, title",price,"price",';
const rHeaders=(data,observed)=>({data,observed,delimiter:'comma',matching:'exact',observedDelimiter:'source'});
const rAmountSource='sku,Amount,Amount,Amount.1';
const rAmountOutput='sku,Amount,Amount.2,Amount.1';
const rRepairs={
  rAmount:rHeaders(rAmountSource,rAmountOutput),
  rLiteral:rHeaders(rAmountSource,rAmountSource),
  rBase:rHeaders('x,x','x,x.1'),
  rReadr:rHeaders('x,x','x...1,x...2')
};
const oneHotRaw='sales_us_east,sales_west,sales_us_east,sales_us_west';
const oneHotReload='sales_us_east,sales_west,sales_us_east.1,sales_us_west';
const oneHotControl='region_us_east,region_west,office_east,office_west';
const importerHeaderExample='order_id,"Product, title",price,price.1,Unnamed: 4';
const reportTsvHeader='seller-sku\tfulfillable-quantity\t FULFILLABLE-QUANTITY \tnew-field';
const reportTsvExample=reportTsvHeader+'\nDEMO-001\t7\t0\texample';
const normalizedHeaderExample='SKU," sku ",sku,Amount';
const wordRunHeader='Channel 1,Channel_1,Channel-1,Aux,Aux+';
const sqliteMapId='sqlite-csv-destination-column-review';
const sqliteOrderDemo={data:'retail_price,sku',columns:'["sku","retail_price"]'};
const sqliteMapExample='Name,name,Postal,Étage,étage,';
const sqliteMapDest='["name","postal_code","Étage","étage"]';
const sqliteFold=name=>name.replace(/[A-Z]/g,c=>c.toLowerCase());
const datasetteCase={data:'PK,pk,state,legacy_state',columns:JSON.stringify({ok:true,
  rows:['pk','created','planet_int','on_earth','state','_city_id','_neighborhood','tags','complex_array','distinct_some_null','n']
    .map((name,cid)=>({cid,name,hidden:0})),truncated:false},null,2)};
function sqliteTargetMetadata(columns){
  if(String(columns??'').length>160000)throw Error('Use a metadata capture of at most 160,000 characters.');
  // SQLite preserves quoted identifier whitespace; do not normalize schema names.
  const validName=name=>str(name)&&name.length<=500&&!name.includes('\0');
  let source=json(columns,'destination columns'),envelope=false;
  if(source&&!Array.isArray(source)&&typeof source==='object'){
    if(source.ok!==true||source.truncated!==false||!Array.isArray(source.rows)||!source.rows.length||source.rows.length>2000)
      throw Error('Use a successful, non-truncated Datasette JSON response with 1–2,000 metadata rows.');
    envelope=true;
    if(source.rows.some(Array.isArray)){
      const headings=source.columns,required=['cid','name','hidden'];
      if(!Array.isArray(headings)||headings.length>256||!required.every(k=>headings.filter(v=>v===k).length===1))
        throw Error('Datasette row arrays need exactly one cid, name and hidden heading each.');
      const indexes=required.map(k=>headings.indexOf(k));
      source=source.rows.map(row=>{
        if(!Array.isArray(row)||row.length!==headings.length)throw Error('Inconsistent Datasette JSON row width.');
        return Object.fromEntries(required.map((key,index)=>[key,row[indexes[index]]]));
      });
    }else source=source.rows;
  }
  const metadata=envelope||Array.isArray(source)&&source.some(item=>item!==null&&typeof item==='object');
  let names, excluded=new Set();
  if(metadata){
    const ordered=array(source,'table_xinfo rows',item=>item&&!Array.isArray(item)&&typeof item==='object'&&
      validName(item.name)&&Number.isInteger(item.cid)&&item.cid>=0&&item.cid<=100000&&
      [0,1,2,3].includes(item.hidden),false,2000).slice().sort((a,b)=>a.cid-b.cid);
    if(new Set(ordered.map(item=>item.cid)).size!==ordered.length||
      new Set(ordered.map(item=>sqliteFold(item.name))).size!==ordered.length)
      throw Error('Duplicate column ID or SQLite identifier in table_xinfo rows. Use metadata from exactly one table.');
    excluded=new Set(ordered.filter(item=>item.hidden!==0).map(item=>sqliteFold(item.name)));
    names=ordered.filter(item=>item.hidden===0).map(item=>item.name);
    if(!names.length)throw Error('The metadata has no ordinary columns with hidden = 0.');
  }else names=array(source,'destination columns',validName,false,2000);
  const dest=new Map();
  names.forEach((name,i)=>{
    const key=sqliteFold(name);
    if(dest.has(key))throw Error('Destination positions '+dest.get(key).pos+' and '+(i+1)+' are the same SQLite identifier.');
    dest.set(key,{pos:i+1,name});
  });
  return {names,excluded,dest,metadata};
}
function sqliteColumnMap({data,columns}){
  const raw=String(data??'');
  if(raw.length>65536||raw.includes('\0'))throw Error('Use one UTF-8 comma CSV header of at most 65,536 characters, without NUL.');
  const row=records(raw,',',true,true)[0];
  if(!row||row.fields>2000||!row.cells.some(name=>name.length))
    throw Error('Provide one nonblank CSV header with at most 2,000 columns.');
  const {names,excluded,dest,metadata}=sqliteTargetMetadata(columns);
  const first=new Map(),rows=[];
  row.cells.forEach((name,i)=>{
    const pos=i+1;
    if(name===''){rows.push([pos,'','','blank_source_header']);return;}
    const key=sqliteFold(name),target=dest.get(key),prior=first.get(key);
    if(prior)rows.push([pos,target?.pos??'',prior.pos,prior.name===name?'duplicate_source_exact':'duplicate_source_ascii_case']);
    else first.set(key,{pos,name});
    rows.push([pos,target?.pos??'','',target?(target.name===name?'exact_destination_name':'ascii_case_destination_name'):
      excluded.has(key)?'excluded_destination_name':'no_destination_name']);
  });
  return {source:row.fields,dest:names.length,excluded:excluded.size,metadata,rows,
    blankWithEmptyDestination:(dest.has('')||excluded.has(''))&&row.cells.includes('')};
}
function headerRecord(bytes,truncated,encoding='utf-8',keepBom=false){
  const width=encoding==='utf-8'?1:2;
  const unit=i=>width===1?bytes[i]:encoding==='utf-16le'?bytes[i]+256*bytes[i+1]:256*bytes[i]+bytes[i+1];
  let quoted=false,end=0;
  for(;end+width<=bytes.length;end+=width){
    const code=unit(end);
    if(code===34)quoted=!quoted;
    else if(!quoted&&(code===10||code===13))break;
  }
  const hasBreak=end+width<=bytes.length;
  if(!hasBreak&&truncated)throw Error('The first CSV record does not end within 64 KiB. Paste its complete header as text instead.');
  const next=hasBreak?end+width+(unit(end)===13&&unit(end+width)===10?width:0):bytes.length;
  try{return {text:new TextDecoder(encoding,{fatal:true,ignoreBOM:keepBom}).decode(bytes.subarray(0,hasBreak?end:bytes.length)),next};}
  catch{throw Error('The first record is not valid '+encoding.toUpperCase()+'.');}
}
const headerPrefix=(bytes,truncated,keepBom=false)=>headerRecord(bytes,truncated,'utf-8',keepBom).text;
function csvwHeaderFindings({observed,aliases}){
  const a=array(json(observed,'observed header'),'header cells',str,false,500),b=array(json(aliases,'expected titles'),'expected titles',
    x=>str(x)||Array.isArray(x)&&x.length>0&&x.length<=40&&x.every(str),false,500);
  const bad=[];
  for(let i=0;i<Math.max(a.length,b.length);i++){
    const z=b[i],code=i>=b.length?'extra_column':i>=a.length?'missing_column':!(Array.isArray(z)?z:[z]).includes(a[i])?'title_mismatch':'';
    if(code)bad.push([i+1,code]);
  }
  return {a,b,bad};
}
const savedMapId='csv-saved-mapping-header-review';
const savedMapHeader='display_title,subject,legacy_ref,legacy_ref';
const savedMapExample='[["old_title","Title"],["subject","Topic"],["legacy_ref","Ref"]]';
const bagistoNames=['sku','attribute_family_code','type'];
const bagistoRepair=bagistoNames.join(',');
const bagistoDemo={
  data:'sku,attribute_family,type',
  mapping:JSON.stringify(bagistoNames.map(name=>[name,name])),
  required:'attribute_family_code',
  targets:JSON.stringify(bagistoNames)
};
function mixedMappingSample({data,mapping,required,targets}){
  if(normalizeFixture(data).trimEnd()!==savedMapHeader||required!=='Title'||targets!=='')return false;
  try{return JSON.stringify(JSON.parse(mapping))===bagistoDemo.mapping;}catch{return false;}
}
function savedMappingHeader(data){
  const raw=String(data??'');
  if(raw.length>65536||raw.includes('\0'))throw Error('Use a UTF-8 CSV header of at most 65,536 characters, without NUL.');
  const header=records(raw,',',true,true)[0];
  if(!header||header.fields>2000||!header.cells.some(name=>name.trim()))
    throw Error('Provide a nonblank CSV header with at most 2,000 columns.');
  return header;
}
function savedMappingDefinition({mapping,required,targets=''}){
  const name=value=>str(value)&&value.length<=500&&value.trim()&&!/[\0]/.test(value);
  if(required!==''&&!name(required))throw Error('Enter an exact required target name, or leave it blank.');
  const rows=array(json(mapping,'saved mapping'),'saved mapping',pair=>Array.isArray(pair)&&pair.length===2&&
    pair.every(name),true,1000);
  let currentTargets=null;
  if(String(targets).trim()!==''){
    const list=array(json(targets,'current destination fields'),'current destination fields',name,true,2000);
    currentTargets=new Set(list);
    if(currentTargets.size!==list.length)throw Error('Current destination fields must have unique names.');
  }
  return {rows,currentTargets,required};
}
function savedMappingAudit(input){
  return checkSavedMapping(savedMappingHeader(input.data),savedMappingDefinition(input));
}
function checkSavedMapping(header,{rows,currentTargets,required}){
  const bySource=new Map(),byTarget=new Map();
  header.cells.forEach((value,i)=>{
    if(!bySource.has(value))bySource.set(value,{columns:[],mappings:[]});
    bySource.get(value).columns.push(i+1);
  });
  rows.forEach(([source,target],i)=>{
    bySource.get(source)?.mappings.push(i+1);
    if(!byTarget.has(target))byTarget.set(target,[]);
    byTarget.get(target).push(i+1);
  });
  let usable=0,requiredUsable=false;
  const findings=rows.map(([source,target],i)=>{
    const match=bySource.get(source),repeat=byTarget.get(target).length>1;
    const state=!match?'source_missing':match.columns.length!==1?'source_ambiguous':'source_unique';
    const absent=currentTargets!==null&&!currentTargets.has(target);
    if(state==='source_unique'&&!repeat&&!absent){usable++;if(target===required)requiredUsable=true;}
    const targetCode=absent?(repeat?'target_absent_and_repeated':'target_absent'):repeat?'target_repeated':'target_unique';
    return [i+1,state==='source_unique'?match.columns[0]:'',state,targetCode,target===required?'required':''];
  });
  const requiredState=required===''?'not_checked':currentTargets!==null&&!currentTargets.has(required)?'not_in_destination':
    requiredUsable?'mapped':byTarget.has(required)?'mapping_unusable':'not_mapped';
  return {source:header.fields,usable,requiredState,findings,bySource,byTarget,destinationCount:currentTargets?.size??null};
}
const profileMapId='csv-mapping-preset-fit-review';
const profileMapHeader='item,price';
const profileMapSample=JSON.stringify([
  {pairs:[['item','Title'],['price','Amount']],targets:['Title','Amount'],required:'Title'},
  {pairs:[['item','Label'],['price','Cost']],targets:['Label','Cost'],required:'Label'},
  {pairs:[['item','Title'],['old_price','Amount']],targets:['Title','Amount'],required:'Title'}
]);
function profileMapDefinitions(presets){
  if(String(presets??'').length>160000)throw Error('Use at most 160,000 characters for presets.');
  const list=array(json(presets,'presets'),'presets',x=>x&&!Array.isArray(x)&&typeof x==='object',false,24);
  return list.map((spec,i)=>{
    try{
      if(Object.keys(spec).some(key=>!['pairs','targets','required'].includes(key))||
        !Array.isArray(spec.pairs)||spec.pairs.length===0||spec.pairs.length>100)
        throw Error('Provide 1–100 pairs and only optional targets and required fields.');
      return savedMappingDefinition({mapping:JSON.stringify(spec.pairs),required:Object.hasOwn(spec,'required')?spec.required:'',
        targets:Object.hasOwn(spec,'targets')?JSON.stringify(spec.targets):''});
    }catch(error){throw Error('Preset '+(i+1)+': '+error.message);}
  });
}
function profileMapAudit({data,presets}){
  const header=savedMappingHeader(data);
  const blockers=[];
  const rows=profileMapDefinitions(presets).map((definition,i)=>{
    const {findings,usable,requiredState,destinationCount}=checkSavedMapping(header,definition);
    const requiredOk=requiredState==='mapped'||requiredState==='not_checked';
    const status=usable!==findings.length||!requiredOk?'blocked':destinationCount===null?'destination_unchecked':'candidate';
    const count=predicate=>findings.filter(predicate).length;
    blockers.push(findings.filter(row=>row[2]!=='source_unique'||row[3]!=='target_unique'));
    return [i+1,status,usable,findings.length,count(row=>row[2]==='source_missing'),count(row=>row[2]==='source_ambiguous'),
      count(row=>row[3].startsWith('target_absent')),count(row=>row[3].endsWith('repeated')),requiredState];
  });
  const possible=rows.filter(row=>row[1]!=='blocked');
  const decision=!possible.length?'none':possible.length>1?'multiple':possible[0][1]==='destination_unchecked'?'single_unchecked':'single';
  return {rows,possible,decision,blockers};
}
const copyHeaderExample='order_id,unit_price,"Item Name"';
const copyExpectedExample='["order_id","Item Name","unit_price"]';
function pgCopyHeader({data,expected,delimiter='comma'}){
  const s=String(data??'');
  if(s.startsWith('\ufeff'))throw Error('The file starts with a UTF-8 BOM. Verify its handling in your import pipeline before comparing names.');
  const row=records(s,dialect(delimiter),true,true)[0];
  if(!row||row.cells.every(x=>!x.length)||row.cells.some(x=>/[\x00\r\n]/.test(x))||(row.fields===1&&row.cells[0]==='\\.'))
    throw Error('Supply a header using the selected separator, with at least one name and no embedded record breaks or NUL.');
  const names=array(json(expected,'destination column names'),'destination column names',x=>str(x)&&x.length>0&&!/[\x00\r\n]/.test(x),false,1000);
  if(new Set(names).size!==names.length)throw Error('List unique resolved destination names in actual COPY column order.');
  if(row.fields>2000)throw Error('Use at most 2,000 observed columns.');
  const positions=new Map();
  row.cells.forEach((name,i)=>{if(name)positions.set(name,positions.has(name)?null:i+1);});
  const findings=[];
  for(let i=0;i<Math.max(names.length,row.fields);i++){
    const n=i+1,observed=row.cells[i],want=names[i];
    if(want===undefined)findings.push([n,'','extra_header_column']);
    else if(observed===undefined)findings.push([n,positions.get(want)??'','header_position_missing']);
    else if(!observed)findings.push([n,positions.get(want)??'','blank_header']);
    else if(observed!==want)findings.push([n,positions.get(want)??'',positions.has(want)?positions.get(want)===null?'expected_name_repeated':'expected_name_at_other_position':'expected_name_absent']);
  }
  return {count:row.fields,wanted:names.length,findings};
}
const excelCsvDirective=/^sep=([,;\t|])$/i;
const leadingExcelCsvDirective=/^\ufeff?(sep=[,;\t|])(?:\r\n|\n|\r|$)/i;
const hasHeaderInput=(text,separator)=>!!text.trim()||
  (separator==='\t'&&/^\ufeff?[ \t]*\t[ \t]*(?:\r\n|\r|\n|$)/.test(text));
function csvHeaderLayout(data,delimiter,allowPipe=false){
  const raw=String(data??''),mode=String(delimiter??''),extended=mode.startsWith('excel-');
  const name=extended?mode.slice(6):mode;
  const sep=allowPipe&&name==='pipe'?'|':dialect(name);
  const first=leadingExcelCsvDirective.exec(raw);
  if(!first)return {data:raw,sep,lineOffset:0};
  const declared=excelCsvDirective.exec(first[1])[1];
  if(!allowPipe&&declared==='|')throw Error('The leading sep= line declares a pipe. Only comma, semicolon, and tab are supported.');
  if(!extended)throw Error('The first line looks like an Excel sep= directive, not a header. Choose a matching “Allow leading Excel sep=” separator mode if it is a directive. If it is a literal header, quote the sep= field.');
  if(declared!==sep)throw Error('The leading sep= directive disagrees with the selected separator. Choose the matching “Allow leading Excel sep=” mode.');
  const header=raw.slice(first[0].length);
  if(!hasHeaderInput(header,sep))throw Error('The leading sep= directive is not followed by a header record.');
  return {data:header,sep,lineOffset:1};
}
function blankFirstRecord(side){
  throw Error(side+': physical line 1 is empty. Supply the actual first header record, not a blank line. If your importer skips empty lines, paste just the confirmed header, including its quotes. No lines were skipped.');
}
function csvHeaderReview({data,delimiter,matching='exact'},side='Source header'){
  if(!['exact','ascii','trim','trim-ascii','trim-generated-column','word-run-underscore'].includes(matching))throw Error('Choose an explicit header comparison rule.');
  if(/^\ufeff?[\r\n]/.test(data))blankFirstRecord(side);
  const layout=csvHeaderLayout(data,delimiter,true);
  if(!hasHeaderInput(layout.data,layout.sep))throw Error('Supply the actual first header record, not a blank line.');
  let header;
  try{header=records(layout.data,layout.sep,true,true,0,false,140000,{trackSyntaxPosition:true})[0];}
  catch(error){
    if(layout.lineOffset)throw Error(error.message.replace(/^Physical line (\d+):/,(_,line)=>'Physical line '+(Number(line)+layout.lineOffset)+':'));
    const hint=error.csvSyntaxPosition&&alternateHeaderSeparatorHint(layout);
    if(hint)throw Error(error.message+' '+hint);
    throw error;
  }
  if(!header||header.blankLine||(header.fields===1&&!header.cells[0].trim()&&!/^\ufeff?"/.test(layout.data)))
    throw Error('Supply the actual first header record, not a blank line.');
  if(header.cells.some(x=>x.includes('\u0000'))||header.cells.length>2000)throw Error('Use a text header with at most 2,000 columns.');
  const exact=new Map(),normalized=new Map(),findings=[];
  if(matching==='trim-generated-column'){
    for(const [i,cell] of header.cells.entries()){
      const column=i+1,trimmed=cell.trim(),generated=!trimmed;
      const label=generated?'Column '+column:trimmed;
      if(generated)findings.push([column,'','blank_header']);
      const first=normalized.get(label);
      if(first){
        const code=first.generated||generated?'duplicate_generated_header':first.raw===cell?'duplicate_exact_header':'duplicate_normalized_header';
        findings.push([column,first.column,code]);
      }else normalized.set(label,{column,raw:cell,generated});
    }
    return {header,findings,lineOffset:layout.lineOffset};
  }
  const trim=matching==='trim'||matching==='trim-ascii',fold=matching==='ascii'||matching==='trim-ascii';
  const wordRun=matching==='word-run-underscore';
  for(const [i,cell] of header.cells.entries()){
    const column=i+1;
    if(!cell.trim()){findings.push([column,'','blank_header']);continue;}
    const stripped=trim?cell.replace(/^[ \t]+|[ \t]+$/g,''):cell;
    const key=wordRun?cell.replace(/[^\p{L}\p{N}_-]+/gu,'_').replace(/^_+|_+$/g,'')
      :fold?stripped.replace(/[A-Z]/g,c=>c.toLowerCase()):stripped;
    if(wordRun&&!key){findings.push([column,'','empty_normalized_header']);continue;}
    if(exact.has(cell)){findings.push([column,exact.get(cell),'duplicate_exact_header']);continue;}
    exact.set(cell,column);
    if(normalized.has(key))findings.push([column,normalized.get(key),'duplicate_normalized_header']);
    else normalized.set(key,column);
  }
  return {header,findings,lineOffset:layout.lineOffset};
}
const importerHeaderMode=({delimiter,observedDelimiter})=>observedDelimiter&&observedDelimiter!=='source'?observedDelimiter:delimiter;
function oneColumnSeparatorHint(data,mode,width){
  return width===1?alternateHeaderSeparatorHint(csvHeaderLayout(data,mode,true)):'';
}
function alternateHeaderSeparatorHint(layout){
  if(layout.lineOffset)return ''; // An explicit Excel declaration already fixes the separator.
  const candidates=[];
  for(const [label,separator] of [['Comma',','],['Semicolon',';'],['Tab','\t'],['Pipe','|']]){
    if(separator===layout.sep)continue;
    // Strictly reparse only the header. Separators within quoted values are not evidence.
    let header;
    try{header=records(layout.data,separator,true,true)[0];}
    catch{continue;}
    if(header&&header.fields>1&&header.fields<=2000&&!header.cells.some(cell=>cell.includes('\u0000')))
      candidates.push(label+' ('+header.fields+' columns)');
  }
  return candidates.length?'Other separators would parse this as '+candidates.join(' or ')+'. Confirm the export settings; if you change the separator, reopen any loaded file.':'';
}
function importHeaderReadback(input,source){
  const {observed}=input;
  const raw=String(observed??''),mode=importerHeaderMode(input);
  if(!hasHeaderInput(raw,mode==='tab'||mode==='excel-tab'?'\t':''))return null;
  const {header,lineOffset,findings:observedIssues}=csvHeaderReview({data:raw,delimiter:mode,matching:'exact'},'Importer header');
  const duplicates=observedIssues.filter(([, ,issue])=>issue==='duplicate_exact_header')
    .map(([column,first])=>[column,first,'observed_duplicate_exact_header']);
  const blanks=observedIssues.filter(([, ,issue])=>issue==='blank_header')
    .map(([column])=>[column,'','observed_blank_header']);
  const findings=[];
  for(let i=0;i<Math.max(source.fields,header.fields);i++){
    const issue=i>=header.fields?'observed_position_missing':i>=source.fields?'observed_position_extra':
      source.cells[i]===header.cells[i]?'':'observed_label_changed';
    if(issue)findings.push([i+1,'',issue]);
  }
  const sourcePositions=new Map(source.cells.map((name,i)=>[name,i+1]));
  const sameUniqueNames=findings.length>0&&source.fields===header.fields&&sourcePositions.size===source.fields&&
    source.cells.every(name=>name.trim())&&new Set(header.cells).size===header.fields&&header.cells.every(name=>sourcePositions.has(name));
  const moved=sameUniqueNames?header.cells.flatMap((name,i)=>{
    const p=sourcePositions.get(name);
    return p===i+1?[]:[[p,i+1]];
  }):[];
  return {width:header.fields,findings,lineOffset,moved,duplicates,blanks};
}
function headerFindingPositions(input,source,issues,readback){
  const marked={data:new Set(),observed:new Set()};
  for(const [column,first] of issues){
    marked.data.add(column);
    if(first)marked.data.add(first);
  }
  for(const [column] of readback?.findings||[]){
    if(column<=source.fields)marked.data.add(column);
    if(column<=readback.width)marked.observed.add(column);
  }
  for(const [column,first] of readback?.duplicates||[]){
    marked.observed.add(column);
    marked.observed.add(first);
  }
  for(const [column] of readback?.blanks||[])marked.observed.add(column);
  return Object.entries(marked).flatMap(([field,columns])=>{
    if(!columns.size)return [];
    const raw=String(input[field]??'').replace(/\r\n?/g,'\n');
    const bom=raw.startsWith('\ufeff')?1:0, starts=[bom];
    for(let i=bom;i<raw.length;i++)if(raw[i]==='\n')starts.push(i+1);
    const layout=csvHeaderLayout(raw,field==='observed'?importerHeaderMode(input):input.delimiter,true);
    const row=records(layout.data,layout.sep,false,true,[...columns])[0];
    return [...columns].sort((a,b)=>a-b).map(column=>{
      const {fromLine,fromColumn,toLine,toColumn}=row.spans[column];
      const fromIndex=fromLine-1+layout.lineOffset,toIndex=toLine-1+layout.lineOffset;
      return {field,label:(field==='data'?'Source':'Importer')+' column '+column,line:fromIndex+1,
        from:starts[fromIndex]+fromColumn-1,to:starts[toIndex]+toColumn-1,allowEmpty:true};
    });
  });
}
const markerTrial=value=>({value:JSON.stringify(value),meta:'{"separator":"|","null":["NA"]}'});
const markerTrials={spaceNA:markerTrial('NA| NA'),nbspNA:markerTrial('NA|\u00a0NA'),exactNA:markerTrial('NA|NA')};
function markerWhitespace(items){
  if(!Array.isArray(items))return '';
  const notes=[];
  const code=c=>'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');
  for(const [i,s] of items.entries()){
    if(!s)continue;
    const first=s[0],last=s.at(-1),edges=[];
    if(/\p{White_Space}/u.test(first))edges.push('starts with '+code(first));
    if(/\p{White_Space}/u.test(last))edges.push('ends with '+code(last));
    if(edges.length)notes.push('Item '+(i+1)+' '+edges.join(' and ')+'.');
    if(notes.length===20){if(i+1<items.length)notes.push('Stopped after 20 whitespace notes.');break;}
  }
  return notes.length?'\n'+notes.join('\n'):'';
}
function stringColumn(metaRaw){
  const o=json(metaRaw,'column metadata');
  if(!o||Array.isArray(o)||typeof o!=='object'||Object.keys(o).some(k=>!['null','default','required','separator'].includes(k))||
    ('default'in o&&!str(o.default))||('required'in o&&typeof o.required!=='boolean'))throw Error('Supply an object with null markers, an optional string default and an optional boolean required.');
  const marker=o.null===undefined?['']:str(o.null)?[o.null]:array(o.null,'null markers',str,true,60);
  return {...o,marker:new Set(marker),fallback:o.default??''};
}
function keys(raw,label,w){
  const a=array(json(raw,label),label,r=>Array.isArray(r)&&r.length===w&&r.every(x=>str(x)||x===null),true,2500);
  return a;
}
const key=row=>JSON.stringify(row);
const openMageApproved='[["child-blue-s","base"],["child-blue-s","trade"],["child-blue-m","base"],["child-blue-m","trade"]]';
const openMageObserved='[["child-blue-s","base"],["child-blue-s","trade"],["child-blue-m","base"]]';
const openMageDemos={
  openMageMissing:{width:'2',source:openMageApproved,target:openMageObserved},
  openMageControl:{width:'2',source:openMageApproved,target:openMageApproved}
};
const pdfFilenameExpected='[["policy-001.pdf"],["policy-002.pdf"],["policy-0007.pdf"],["policy-015.pdf"]]';
const pdfFilenameDelivered='[["policy-001.pdf"],["policy-001.pdf"],["policy-7.pdf"],["policy-015.pdf"]]';
const tupleSetSampleSignature=(value,width=2)=>JSON.stringify(keys(value,'sample keys',width).map(key).sort());
const openMageSampleSignatures=new Set([openMageApproved,openMageObserved].map(value=>tupleSetSampleSignature(value)));
const pdfFilenameSignatures=new Set([pdfFilenameExpected,pdfFilenameDelivered].map(value=>tupleSetSampleSignature(value,1)));
const invoiceKeys='[["001","1"],["001","2"],["002","1"],["002","1"]]';
const invoiceKeyCsv='invoice_id,line_id,amount\n001,1,12.00\n001,2,5.00\n002,1,9.00\n002,1,8.00';
const conversationBillingCsv='conversation_id,vendor_billed,issue_addressed\ndemo-01,Y,N\ndemo-01,Y,N\ndemo-02,Y,N\ndemo-02,N,N\ndemo-03,,Y\ndemo-03,Y,Y';
const keyPayloadCodes={
 duplicate_key_values_match:'selected values agree',
 duplicate_key_values_conflict:'known selected values conflict',
 duplicate_key_values_missing:'one or more selected values are missing'
};
const keyColumnNames=value=>String(value??'').replace(/\r\n?/g,'\n').split('\n').filter(x=>x!=='');
function primaryKeyCsv(raw,format,columns,payload){
  const names=keyColumnNames(columns),others=keyColumnNames(payload);
  if(!names.length||names.length>12||new Set(names).size!==names.length)throw Error('Enter 1–12 distinct key column headings, one per line.');
  if(others.length>12||new Set([...names,...others]).size!==names.length+others.length)throw Error('Enter up to 12 distinct comparison columns that are not key columns.');
  const [header,...data]=records(raw,dialect(format),true);
  if(!header||header.blankLine)throw Error('The first physical row must contain column headings.');
  const select=(heading,label)=>{
    const matches=header.cells.flatMap((text,i)=>text===heading?[i]:[]);
    if(matches.length!==1)throw Error('Each selected '+label+' column must appear exactly once in the header. Match case and spaces.');
    return matches[0];
  };
  const selected=names.map(name=>select(name,'key')),compared=others.map(name=>select(name,'comparison'));
  const rows=[],positions=[],cells=[];
  for(const r of data){
    if(r.blankLine)continue;
    if(r.fields!==header.fields)throw Error('Physical line '+r.start+': record width differs from the header.');
    rows.push(selected.map(i=>r.cells[i]===''?null:r.cells[i]));
    if(compared.length)cells.push(compared.map(i=>r.cells[i]));
    positions.push([r.start,r.end]);
  }
  if(!rows.length)throw Error('Paste at least one data row after the header.');
  return {rows,positions,cells:compared.length?cells:null};
}
function primaryKeyReview({width,rows,format='json',columns,payload}){
  const csv=format&&format!=='json'?primaryKeyCsv(rows,format,columns,payload):null;
  if(!csv&&keyColumnNames(payload).length)throw Error('Comparison columns require CSV or TSV input, not JSON key tuples.');
  const values=csv?.rows??keys(rows,'primary key rows',uint(width,'Key width',1,12));
  const groups=new Map(),payloadGroups=new Map(),missing=[];
  for(const [i,row] of values.entries()){
    const position=csv?.positions[i]??[i+1,i+1];
    if(row.includes(null))missing.push(position);
    else {
      const id=key(row);
      if(!groups.has(id))groups.set(id,[]);
      groups.get(id).push(position);
      if(csv?.cells){
        const selected=csv.cells[i];
        if(!payloadGroups.has(id))payloadGroups.set(id,{known:Array(selected.length).fill(null),hasEmpty:false,conflict:false});
        const state=payloadGroups.get(id);
        for(const [col,text] of selected.entries()){
          if(text==='')state.hasEmpty=true;
          else if(state.known[col]===null)state.known[col]=text;
          else if(state.known[col]!==text)state.conflict=true;
        }
      }
    }
  }
  const duplicates=[...groups].filter(([,group])=>group.length>1),compare=Boolean(csv?.cells);
  return {csv:Boolean(csv),count:values.length,duplicates:duplicates.map(([,group])=>group),missing,compare,codes:duplicates.map(([id])=>{
    const values=payloadGroups.get(id);
    return !values?'duplicate_key':values.conflict?'duplicate_key_values_conflict':values.hasEmpty?'duplicate_key_values_missing':'duplicate_key_values_match';
  })};
}
const asString=x=>JSON.stringify(x);
const importExisting='Email,Display name\ncase@example.test,Existing example\nUser@other.example,Another example';
const importIncoming='Email Address,Campaign\ncase@EXAMPLE.test,New batch\ncase@example.test,New batch\nuser@other.example,New batch\n,New batch\ncase+demo@example.test,New batch';
const sharedInboxSample='ContactID,Email\nC101,desk@example.test\nC202,desk@EXAMPLE.test';
const mailKey=value=>{
  const email=value.trim();
  // Compare usual ASCII dot-atoms only; no mailbox existence or provider rules.
  const match=/^([A-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Z0-9!#$%&'*+/=?^_`{|}~-]+)*)@([A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+)$/i.exec(email);
  if(!match||email.length>254||match[1].length>64)return null;
  return match[1]+'@'+match[2].toLowerCase();
};
function crmSnapshot(text,side){
  const input=records(text,',',true),header=input.shift();
  if(!header)throw Error(side+': missing CSV header.');
  const columns=header.cells.flatMap((cell,i)=>['email','email address'].includes(cell.trim().toLowerCase())?[i]:[]);
  if(columns.length!==1)throw Error(side+': expected exactly one Email or Email Address column.');
  const ids=side==='Incoming'?header.cells.flatMap((s,i)=>/^(?:contact ?id|record id)$/i.test(s.trim())?[i]:[]):[];
  const byAddress=new Map(),byFolded=new Map(),bad=[],ordered=[];
  const connect=(map,key,line)=>{
    if(!map.has(key))map.set(key,{first:line,count:0});
    map.get(key).count++;
  };
  for(const row of input){
    const {start,cells}=row;
    if(!cells.some(cell=>cell.trim()))continue;
    if(cells.length!==header.fields)throw Error(side+' CSV line '+start+': record width differs from the header.');
    const email=cells[columns[0]],address=mailKey(email);
    if(!address){bad.push({line:start,issue:email.trim()?'address_outside_check':'missing_email'});continue;}
    const folded=address.toLowerCase();
    connect(byAddress,address,start);connect(byFolded,folded,start);ordered.push({line:start,address,folded,id:ids.length===1?cells[ids[0]]:''});
  }
  return {byAddress,byFolded,bad,ordered,idColumns:ids.length};
}
function crmChecks({existing,incoming,scope='both'}){
  if(!['both','batch'].includes(scope))throw Error('Choose a comparison scope.');
  const a=crmSnapshot(scope==='batch'?'Email':existing,'Existing'),b=crmSnapshot(incoming,'Incoming'),findings=[];
  const add=(side,line,issue,other='',count='')=>findings.push([side,line,issue,other,count]);
  if(!b.ordered.length&&!b.bad.length)throw Error('Incoming: add at least one data record.');
  for(const {line,issue} of a.bad)add('existing',line,issue);
  for(const {line,issue} of b.bad)add('incoming',line,issue);
  const firstId=new Map();
  for(const {line,address,folded,id} of b.ordered){
    const same=b.byAddress.get(address),foldedIncoming=b.byFolded.get(folded),matches=a.byAddress.get(address),similar=a.byFolded.get(folded);
    if(line!==same.first)add('incoming',line,'repeated_in_batch',same.first,same.count);
    else if(foldedIncoming.first!==line)add('incoming',line,'case_only_in_batch',foldedIncoming.first,foldedIncoming.count);
    if(same.count>1&&id.trim()){
      const first=firstId.get(address);
      if(!first)firstId.set(address,{id,line});
      else if(first.id!==id)add('incoming',line,'different_id_same_email',first.line,same.count);
    }
    if(matches)add('incoming',line,matches.count===1?'present_in_existing':'multiple_existing_matches',matches.first,matches.count);
    else if(similar)add('incoming',line,'case_only_existing',similar.first,similar.count);
  }
  return {valid:b.ordered.length,findings,idColumns:b.idColumns};
}
const idExisting='Record ID,Name\n9007199254740992,Fictional A\n9007199254740993,Fictional B';
const idIncoming='Record ID,Status\n9007199254740993,Ready\n9007199254740993,Hold\n9007199254740994,Ready\n9.00719925474E15,Ready\n,Ready\n9007199254740992,Ready';
const idExamples={existing:idExisting,incoming:idIncoming};
function crmIdTable(text,side){
  const [header,...data]=records(text,',',true);
  const columns=header?.cells.flatMap((cell,i)=>cell.trim().toLowerCase()==='record id'?[i]:[])??[];
  if(columns.length!==1)throw Error(side+': expected exactly one Record ID column.');
  const rows=[],groups=new Map();
  for(const {start,cells} of data){
    if(!cells.some(cell=>cell.trim()))continue;
    if(cells.length!==header.fields)throw Error(side+' CSV line '+start+': record width differs from the header.');
    const id=cells[columns[0]],code=!id.trim()?'missing_record_id':
      id!==id.trim()||!(/^[1-9][0-9]*$/.test(id))?'record_id_not_plain_decimal':'';
    rows.push({line:start,id,code});
    if(code)continue;
    if(!groups.has(id))groups.set(id,{first:start,count:0});
    groups.get(id).count++;
  }
  if(!rows.length)throw Error(side+': add at least one data record.');
  return {rows,groups};
}
function crmIdReport({existing,incoming}){
  const a=crmIdTable(existing,'Existing'),b=crmIdTable(incoming,'Incoming'),findings=[];
  const add=(side,line,code,match)=>findings.push([side,line,code,match?.first??'',match?.count??'']);
  for(const {line,id,code} of a.rows){
    if(code){add('existing',line,code);continue;}
    const group=a.groups.get(id);
    if(line!==group.first)add('existing',line,'duplicate_existing_id',group);
  }
  let uniqueMatches=0;
  for(const {line,id,code} of b.rows){
    if(code){add('incoming',line,code);continue;}
    const repeats=b.groups.get(id),target=a.groups.get(id);
    if(line!==repeats.first)add('incoming',line,'duplicate_incoming_id',repeats);
    if(!target)add('incoming',line,'id_missing_from_snapshot');
    else if(target.count>1)add('incoming',line,'ambiguous_snapshot_id',target);
    else if(repeats.count===1)uniqueMatches++;
  }
  return {findings,uniqueMatches};
}
const statementSample='posted_date,signed_amount\n2026-12-05,-84.10\n2026-12-09,20.00\n2026-12-12,-34.80\n2027-01-01,20.00';
const statementHeader='posted_date,signed_amount';
const signTrial=statementHeader+'\n2026-12-02,25.10\n2026-12-05,-30.00';
const signTwin=signTrial+'\n2026-12-06,25.10';
const splitStatementHeader='posted_date,deposit_amount,withdrawal_amount';
const splitStatementSample=splitStatementHeader+'\n2026-12-05,,84.10\n2026-12-09,20.00,\n2026-12-12,,34.80\n2027-01-01,20.00,';
const statementIdSample=statementHeader+',transaction_id\n2026-12-05,-84.10,DEMO-001\n2026-12-09,20.00,DEMO-002\n2026-12-12,-34.80,DEMO-001\n2027-01-01,20.00,DEMO-003';
const statementRunningSample=statementHeader+',running_balance\n2026-12-05,-84.10,415.90\n2026-12-09,20.00,436.90\n2026-12-12,-34.80,401.10\n2026-12-31,18.90,420.00';
const statementSummarySample=statementHeader+',running_balance\n2026-12-05,-50.00,450.00\n2026-12-09,20.00,470.00\n2026-12-12,-35.00,435.00\n2026-12-31,15.00,450.00';
// The public bank CSV import guide shows this exact synthetic pair.
const statementCurrencySample=statementHeader+',running_balance,account_currency,local_amount,local_currency\n2026-12-05,-20.00,480.00,GBP,-25.00,EUR\n2026-12-09,10.00,490.00,GBP,15.00,EUR';
const statementCurrencyWrongSample=statementCurrencySample.replace('signed_amount','account_amount').replace('local_amount','signed_amount');
function statementExample(text){
  const normalized=String(text).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim();
  return [signTrial,signTwin,splitStatementSample,statementIdSample,statementRunningSample,statementSummarySample,statementCurrencySample,statementCurrencyWrongSample].includes(normalized)?statementSample:normalized;
}
const postedDate=value=>{
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if(!m||m[0]!==value)return false;
  const [year,month,day]=m.slice(1).map(Number);
  const leap=year%4===0&&(year%100!==0||year%400===0);
  return year>0&&month>=1&&month<=12&&day>=1&&day<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
};
function statementAmount(value,label){
  const m=/^([+-]?)(\d{1,12})(?:\.(\d{1,2}))?$/.exec(value);
  if(!m||m[0]!==value)throw Error(label+': enter signed decimal text (up to 12 whole digits and two decimal places).');
  return (m[1]==='-'?-1n:1n)*(BigInt(m[2])*100n+BigInt((m[3]||'').padEnd(2,'0')));
}
function statementRows(value){
  const [head,...rows]=records(value,',',true);
  const keys=head?.cells.map(x=>x.trim().toLowerCase())??[];
  const date=keys.indexOf('posted_date'),amount=keys.indexOf('signed_amount');
  const deposit=keys.indexOf('deposit_amount'),withdrawal=keys.indexOf('withdrawal_amount'),id=keys.indexOf('transaction_id');
  const balance=keys.indexOf('running_balance');
  const signed=amount>=0&&amount===keys.lastIndexOf('signed_amount')&&deposit<0&&withdrawal<0;
  const split=amount<0&&deposit>=0&&withdrawal>=0&&deposit===keys.lastIndexOf('deposit_amount')&&withdrawal===keys.lastIndexOf('withdrawal_amount');
  if(date<0||date!==keys.lastIndexOf('posted_date')||!(signed||split))
    throw Error('Use one posted_date column and one signed_amount column, or posted_date with deposit_amount and withdrawal_amount. Do not mix layouts.');
  if(id!==keys.lastIndexOf('transaction_id'))throw Error('Use at most one transaction_id column.');
  if(balance!==keys.lastIndexOf('running_balance'))throw Error('Use at most one running_balance column.');
  const entries=rows.filter(row=>row.cells.some(x=>x.trim())).map(({start:line,cells})=>{
    if(cells.length!==keys.length)throw Error('CSV line '+line+': record width differs from the header.');
    if(!postedDate(cells[date]))throw Error('CSV line '+line+': enter a valid posted date in YYYY-MM-DD form.');
    const label='CSV line '+line;
    const entry={line,date:cells[date],id:id<0?'':cells[id],balance:balance<0||cells[balance]===''?null:
      statementAmount(cells[balance],label+' running balance')};
    if(signed)return {...entry,amount:statementAmount(cells[amount],label)};
    const get=(i,name)=>{
      const v=cells[i];
      if(v==='')return 0n;
      if(!/^\d/.test(v))throw Error(label+': use unsigned '+name+' amounts (or a blank cell).');
      return statementAmount(v,label+' '+name);
    };
    const credit=get(deposit,'deposit'),debit=get(withdrawal,'withdrawal');
    if((credit===0n)===(debit===0n))throw Error(label+': use exactly one nonzero deposit or withdrawal.');
    return {...entry,amount:credit-debit};
  });
  return {entries,hasIds:id>=0,hasRunning:balance>=0};
}
const statementMoney=cents=>{
  const whole=(cents<0n?-cents:cents).toString().padStart(3,'0');
  return (cents<0n?'-':'')+whole.slice(0,-2)+'.'+whole.slice(-2);
};
function statementReadback({data,start,end,opening,closing,count}){
  if(!postedDate(start)||!postedDate(end)||end<start)throw Error('Use valid YYYY-MM-DD dates in chronological order.');
  const before=statementAmount(opening,'Statement opening balance'),after=statementAmount(closing,'Statement closing balance');
  const rowCount=String(count??'').trim()?uint(count,'Statement transaction count',0,1000000):null;
  let sum=0n,inPeriod=0;
  const outside=[],idFindings=[],groups=new Map(),inRows=[];
  const {entries,hasIds,hasRunning}=statementRows(data);
  for(const row of entries){
    if(row.date<start||row.date>end){outside.push(row.line);continue;}
    sum+=row.amount;inPeriod++;if(hasRunning)inRows.push(row);
    if(!hasIds)continue;
    if(!row.id.trim()){idFindings.push([row.line,'missing_transaction_id']);continue;}
    let group=groups.get(row.id);
    if(!group){group={first:row,lines:[],conflict:false};groups.set(row.id,group);}
    group.lines.push(row.line);
    if(row.date!==group.first.date||row.amount!==group.first.amount)group.conflict=true;
  }
  let repeated=0,conflicts=0;
  for(const group of groups.values())if(group.lines.length>1){
    repeated++;
    if(group.conflict)conflicts++;
    for(const line of group.lines)idFindings.push([line,group.conflict?'repeated_id_date_or_amount_conflict':'repeated_transaction_id']);
  }
  const running=[];
  const reverse=inRows.find((row,i)=>i>0&&row.date<inRows[i-1].date);
  let checked=0,breaks=0,missing=0;
  if(reverse)running.push([reverse.line,'running_balance_order_reversal']);
  else {
    let expected=before,span=false;
    for(const row of inRows){
      expected+=row.amount;
      if(row.balance===null){running.push([row.line,'running_balance_missing']);missing++;span=true;continue;}
      checked++;
      if(expected!==row.balance){running.push([row.line,span?'running_balance_span_mismatch':'running_balance_step_mismatch']);breaks++;}
      // Resume from the supplied point to avoid reporting the same offset on every later line.
      expected=row.balance;span=false;
    }
  }
  // Only suggest a one-row sign check for an independently matched count.
  const gap=before+sum-after;
  const signLines=gap!==0n&&rowCount===inPeriod&&!outside.length?
    entries.filter(row=>row.amount*2n===gap).map(row=>row.line):[];
  const findings=[...outside.map(line=>[line,'outside_statement_period']),...idFindings,...running].sort((a,b)=>a[0]-b[0]);
  return {inPeriod,outside,sum,computed:before+sum,difference:gap,signLines,rowCount,findings,hasIds,repeated,conflicts,missingIds:idFindings.filter(([,code])=>code==='missing_transaction_id').length,
    hasRunning,reverse,checked,breaks,missing};
}
const mailboxIndex='Message_ID,Subject,File\nfiction-a,"A, synthetic subject",1\nfiction-b,Second synthetic subject,2';
const mailboxControl='Message_ID,Subject,File\nfiction-a,"A, synthetic subject",0001\nfiction-b,Second synthetic subject,0002';
const mailboxNames='["0001.eml","0002.eml","notes.txt"]';
const mailboxLabels={invalid_stem:'Invalid or empty File stem',duplicate_index_stem:'Repeated stem in the index',missing_export_file:'No exact filename match',duplicate_inventory_name:'Repeated filename in the inventory',unlisted_export_file:'Selected-format file not listed in the index'};
const mailboxNote='Names only: no message contents, delivery or archive completeness verified.';
const plainName=s=>typeof s==='string'&&s.length>0&&s.length<=240&&s===s.trim()&&!/[\\/:\x00-\x1f\x7f]/.test(s)&&!['.','..'].includes(s);
function mailboxRows(raw){
  const text=String(raw??'');
  if(text.includes('\0'))throw Error('Use UTF-8 CSV, not a binary file.');
  const rr=records(text,',',true).filter(r=>!r.blankLine);
  const h=rr.shift();const column=h?.cells.indexOf('File')??-1;
  if(column<0||h.cells.lastIndexOf('File')!==column)throw Error('The CSV needs exactly one heading spelled File. Use the same export settings for the index and files.');
  for(const row of rr)if(row.fields!==h.fields)throw Error('Index physical line '+row.start+': column count differs from the header.');
  return rr.map(r=>[r.start,r.cells[column]]);
}
function mailboxInventory(raw){
  const text=String(raw??'');
  if(text.length>140000)throw Error('Use a shorter JSON filename list, at most 140,000 characters.');
  const arr=json(text.replace(/^\uFEFF/,''),'the filename list');
  if(!Array.isArray(arr)||arr.length>5000||!arr.every(plainName))throw Error('Use a flat JSON array of up to 5,000 plain filenames; no folder paths.');
  return arr;
}
function checkMailbox({index,inventory,extension}){
  if(!['eml','html'].includes(extension))throw Error('Choose EML or HTML to match the exported files.');
  const rows=mailboxRows(index),names=mailboxInventory(inventory),issues=[],expected=new Map(),actual=new Map();
  const append=(m,key,value)=>{if(!m.has(key))m.set(key,[]);m.get(key).push(value);};
  for(const [line,stem] of rows){
    if(!plainName(stem)||/\.(?:eml|html)$/i.test(stem))issues.push([line,'','invalid_stem']);
    else append(expected,stem+'.'+extension,line);
  }
  let selected=0,matched=0;
  for(const [i,name] of names.entries())if(name.toLowerCase().endsWith('.'+extension)){
    selected++;append(actual,name,i+1);
  }
  for(const [name,lines] of expected){
    const positions=actual.get(name);
    if(lines.length>1)for(const line of lines)issues.push([line,'','duplicate_index_stem']);
    if(!positions)for(const line of lines)issues.push([line,'','missing_export_file']);
    else if(lines.length===1&&positions.length===1)matched++;
  }
  for(const [name,positions] of actual){
    if(positions.length>1)for(const position of positions)issues.push(['',position,'duplicate_inventory_name']);
    if(!expected.has(name))for(const position of positions)issues.push(['',position,'unlisted_export_file']);
  }
  return {rows:rows.length,selected,matched,issues,ignored:names.length-selected};
}
const playlistSlug='exportify-playlist-track-count-compare',playlistLimit=1000000;
const playlistA='spotify:track:'+'A'.repeat(22),playlistB='spotify:track:'+'B'.repeat(22),playlistC='spotify:track:'+'C'.repeat(22);
const playlistHead='Track URI,Track Name';
const playlistBefore=[playlistHead,playlistA+',"Fictional, first track"',playlistB+',Fictional second track',playlistB+',Fictional second track again',playlistC+',Fictional third track'].join('\n');
const playlistAfter=[playlistHead,playlistA+',"Fictional, first track"',playlistA+',Fictional first track again',playlistB+',Fictional second track',playlistC+',Fictional third track'].join('\n');
const playlistLabels={before:'Earlier snapshot',after:'Later snapshot'};
function playlistRows(raw,key){
  const label=playlistLabels[key],fail=message=>{throw Error(label+': '+message);};
  if(String(raw??'').includes('\0'))fail('use a UTF-8 CSV, not a spreadsheet, ZIP or binary file.');
  let parsed;try{parsed=records(raw,',',true,false,0,false,playlistLimit);}catch(e){fail(e.message);}
  const h=parsed[0],index=h?.cells.indexOf('Track URI')??-1;
  if(h?.blankLine||index<0||index!==h.cells.lastIndexOf('Track URI'))fail('use a comma CSV whose first record has exactly one Track URI header.');
  const groups=new Map(),skipped=[];let valid=0;
  for(const row of parsed.slice(1)){
    if(row.blankLine)continue;
    if(row.fields!==h.fields)fail('record at physical line '+row.start+' has a different width from the header.');
    const id=row.cells[index];
    if(!/^spotify:track:[A-Za-z0-9]{22}$/.test(id)){
      skipped.push({line:row.start,code:id===''?'empty_uri':id.startsWith('spotify:local:')?'local_track':
        id.startsWith('spotify:episode:')?'episode':'unsupported_uri'});
      continue;
    }
    valid++;
    const group=groups.get(id);
    if(group)group.count++;
    else groups.set(id,{line:row.start,count:1});
  }
  return {valid,groups,skipped};
}
function playlistPair({before,after}){
  const a=playlistRows(before,'before'),b=playlistRows(after,'after'),diff=[],all=[];
  const ids=new Set([...a.groups.keys(),...b.groups.keys()]);
  for(const id of ids){
    const left=a.groups.get(id),right=b.groups.get(id),x=left?.count??0,y=right?.count??0;
    if(x===y)continue;
    diff.push([left?.line??'',right?.line??'',x,y,!x?'new_track':!y?'track_missing':x<y?'count_increased':'count_decreased']);
  }
  for(const [side,track] of [[0,a],[1,b]])for(const {line,code} of track.skipped){
    all.push([...(side?['',line]:[line,'']),'','',code]);
  }
  return {a,b,diff,all:[...diff,...all]};
}
const playlistIssue={new_track:'URI appears only later',track_missing:'URI is absent later',count_increased:'more occurrences',count_decreased:'fewer occurrences',
  empty_uri:'empty URI skipped',local_track:'local track skipped',episode:'episode skipped',unsupported_uri:'unsupported or malformed URI skipped'};
const playlistBoundary='Literal Spotify track URIs only. No song matching, import, ordering check or Spotify connection.';
const formBefore=['Reference,Reading,Comments',
  '001,0,',
  '002,,"Unreadable, request a clearer scan."',
  '003,,"Top edge clipped.',
  'Request page again."',
  '004," ","  "',
  '005,0017,'].join('\n');
const formAfter=formBefore.replace('004," ","  "','004,,"Unreadable; compare the paper form."');
function formComments({data,column,comment},fileCheck=false){
  if(String(data??'').includes('\0'))throw Error('Open UTF-8 CSV, not a PDF, workbook or binary file.');
  const [header,...body]=records(data,',',true);
  if(!header||header.blankLine||header.cells.length<2)throw Error('Start with a comma CSV heading row containing at least two columns.');
  const named=header.cells.filter(x=>x.trim()!=='');
  if(new Set(named).size!==named.length)throw Error('Use unique nonblank column headings.');
  const rows=body.filter(r=>!r.blankLine);
  if(!rows.length)throw Error('Include at least one data record.');
  for(const r of rows)if(r.fields!==header.fields)throw Error('Physical line '+r.start+': record width differs from the heading row.');
  if(fileCheck)return;
  const value=header.cells.indexOf(column), note=header.cells.indexOf(comment);
  if(!String(column??'').trim()||!String(comment??'').trim()||value<0||note<0||value===note)
    throw Error('Enter two different column headings exactly as exported, including case and spaces.');
  let blanks=0;
  const hits=[];
  for(const [i,r] of rows.entries())if(!r.cells[value].trim()){
    blanks++;
    if(!r.cells[note].trim())hits.push({record:i+1,start:r.start,end:r.end});
  }
  return {count:rows.length,blanks,hits};
}
const formBoundary='Checks note presence only. It does not read the PDF, verify the note, or check transcription accuracy.';
const bugQueue=['steps,screenshot,recording',
  '"1. Open the fictional menu.',
  '2. Choose Preview.",menu.png,menu.mp4',
  '"1. Open the fictional panel.',
  '3. Press Save.",panel.png,panel.mov'].join('\n');
const bugNames='menu.png\nmenu.mp4\npanel.png';
const bugFixed=bugQueue.replace('3. Press Save.','2. Press Save.');
const bugFullNames=bugNames+'\npanel.mov';
const bugScreenshotDraft='steps,screenshot,recording\n1. Open the sample mobile menu,mobile-menu.png,\n1. Switch to the sample details tab,mobile-details.png,';
const bugScreenshotNames='mobile-menu.png';
const bugBoundary='Checks the worksheet and listed filenames only. It does not open media, confirm a defect, or judge the steps.';
const bugCaseFinding={
  screenshot_case_only_mismatch:'Screenshot spelling differs only in letter case from one listed file; make the names match exactly.',
  screenshot_case_only_ambiguous:'Several listed screenshots differ from the reference only in letter case; verify which one to send.',
  recording_case_only_mismatch:'Recording spelling differs only in letter case from one listed file; make the names match exactly.',
  recording_case_only_ambiguous:'Several listed recordings differ from the reference only in letter case; verify which one to send.',
};
function bugNormalize(raw){return String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');}
function bugFiles(input){
  const list=bugNormalize(input);
  if(!list||list.length>80000)throw Error('Supply a nonempty flat filename list (at most 80,000 characters).');
  const set=new Set(),rows=list.split('\n');
  if(rows.length>5000)throw Error('List at most 5,000 attachment names.');
  for(const [i,name] of rows.entries()){
    if(name==='')continue;
    if(!bugFileName(name))throw Error('Filename list line '+(i+1)+': use a single plain basename, not a path or URL.');
    if(set.has(name))throw Error('Filename list line '+(i+1)+': repeated exact name in the flat folder list.');
    set.add(name);
  }
  return set;
}
function bugFileName(name){return name.length<=255&&name.trim()===name&&name!=='.'&&name!=='..'&&name!==''&&!/[\/\\:\u0000-\u001F\u007F]/.test(name);}
const bugAsciiFold=name=>name.replace(/[A-Z]/g,letter=>letter.toLowerCase());
function bugRows(data){
  if(String(data??'').includes('\0'))throw Error('Use UTF-8 CSV, not a workbook or binary file.');
  const [header,...body]=records(data,',',true);
  if(!header||header.cells.length!==3||new Set(header.cells).size!==3||!['steps','screenshot','recording'].every(x=>header.cells.includes(x)))
    throw Error('Use exactly three unique comma CSV headings: steps, screenshot, recording.');
  const rows=body.filter(row=>!row.blankLine);
  if(!rows.length)throw Error('Include at least one draft issue record.');
  for(const row of rows)if(row.fields!==3)throw Error('Physical line '+row.start+': expected three cells.');
  return [header.cells,rows];
}
function bugFindings({data,names,recordingPolicy='required'}){
  if(!['required','optional'].includes(recordingPolicy))throw Error('Choose whether the client requires recordings.');
  const [headers,rows]=bugRows(data), files=bugFiles(names), hits=[],folded=new Map();
  for(const name of files){
    const key=bugAsciiFold(name);
    folded.set(key,(folded.get(key)||0)+1);
  }
  const [step,img,vid]=['steps','screenshot','recording'].map(x=>headers.indexOf(x));
  for(const [i,{start,end,cells}] of rows.entries()){
    const add=code=>hits.push([i+1,start,end,code]);
    const steps=cells[step].split('\n').filter(s=>s.trim());
    if(!steps.length)add('steps_missing');
    else if(steps.length>999||steps.some((s,j)=>!new RegExp('^[ \\t]*'+(j+1)+'[.)][ \\t]+\\S').test(s)))add('steps_not_numbered_in_order');
    for(const [role,name,type] of [['screenshot',cells[img],/\.(?:png|jpe?g|webp)$/i],['recording',cells[vid],/\.(?:mp4|mov)$/i]]){
      if(!name.trim()){
        if(role!=='recording'||recordingPolicy==='required')add(role+'_reference_missing');
      }
      else if(!bugFileName(name)||!type.test(name))add(role+'_invalid_name');
      else if(!files.has(name)){
        const variants=folded.get(bugAsciiFold(name))||0;
        // Case hints do not make the reference valid or choose a replacement.
        add(role+(variants>1?'_case_only_ambiguous':variants===1?'_case_only_mismatch':'_not_listed'));
      }
    }
  }
  return {count:rows.length,fileCount:files.size,hits,recordingPolicy};
}
globalThis.KitPack=[
  ifcTool,
  {id:'bug-report-evidence-handoff-review',title:'Bug report handoff: steps, screenshots and recordings',zh:'软件缺陷交付：复现步骤、截图和录屏检查',
   desc:'Find draft issues missing numbered steps, a screenshot or an MP4/MOV in the delivery list. Local worksheet check; no media upload, playback or defect verification.',
   zhDesc:'交付前检查缺陷表是否有按序编号的复现步骤，截图与 MP4/MOV 是否在交付文件名清单内。不上传文件、不播放、不判断缺陷。',
   evidence:['https://www.freelancer.com/projects/mobile-app-testing/Google-Apps-Functional-Testing','https://www.chromium.org/for-testers/bug-reporting-guidelines/',rfc+'#section-2'],
   fields:[f('recordingPolicy','Client recording requirement','required'),f('data','Draft issue CSV: steps, screenshot, recording',bugQueue,'area'),f('names','Delivery filenames, one basename per line',bugNames,'area')],
   basenameSelectionLimit:5000,
   basenameSelection(names){
     for(const [i,name] of names.entries())if(!bugFileName(name))throw Error('Attachment '+(i+1)+': use a plain filename without control characters.');
     const text=names.join('\n');
     bugFiles(text);
     return text;
   },
   holdFailedFileInputs:true,failedFileLabels:{data:'draft issue CSV',names:'delivery filenames'},
   validateTextFileForField(data,field){if(field==='data')bugRows(data);else bugFiles(data);},
   quickDemos:{bugMissing:{data:bugQueue,names:bugNames},bugComplete:{data:bugFixed,names:bugFullNames},
     bugMobile:{recordingPolicy:'optional',data:bugScreenshotDraft,names:bugScreenshotNames}},
   bugFixtures:[bugQueue,bugNames,bugFixed,bugFullNames,bugScreenshotDraft,bugScreenshotNames],
   isFictionalRun({data,names}){return [bugQueue,bugFixed,bugScreenshotDraft].includes(bugNormalize(data))&&[bugNames,bugFullNames,bugScreenshotNames].includes(bugNormalize(names));},
   run(args){const {count,fileCount,hits,recordingPolicy}=bugFindings(args);
     return ['Draft issues: '+count+'. Listed files: '+fileCount+'. Findings: '+hits.length+'.',
       ...(recordingPolicy==='optional'?['Recording references are optional; supplied ones are still checked.']:[]),
       ...hits.slice(0,100).map(([row,start,end,code])=>'Issue record '+row+' (physical line '+start+(end===start?'':'–'+end)+'): '+(bugCaseFinding[code]||code.replaceAll('_',' ')+'.')),
       ...(hits.length>100?['First 100 findings displayed; the CSV includes all findings.']:[]),bugBoundary].join('\n');},
   reviewCsv(args){return 'issue_record,first_line,last_line,issue\r\n'+bugFindings(args).hits.map(r=>r.join(',')+'\r\n').join('');},
   expected:'Draft issues: 2. Listed files: 3. Findings: 2.\nIssue record 2 (physical line 4–5): steps not numbered in order.\nIssue record 2 (physical line 4–5): recording not listed.\n'+bugBoundary},
  {id:'pdf-form-handoff-missing-comment-review',title:'PDF form to Excel: missing comments on blank cells',zh:'PDF 表单转 Excel：留空字段备注遗漏检查',
   desc:'Review one required field in a UTF-8 CSV exported from your form transcription worksheet. Find blank values without a comment before you deliver the spreadsheet.',
   zhDesc:'从录入工作表导出 UTF-8 CSV，按一个必填列检查留空但没有备注的记录。只查备注是否存在，不读取 PDF 或判断录入准确性。',
   evidence:['https://www.freelancer.com/projects/data-extraction/PDF-Form-Data-Excel-40852764',rfc+'#section-2'],
   fields:[f('data','One worksheet exported as UTF-8 comma CSV',formBefore,'area'),f('column','Required value column (exact heading)','Reading'),f('comment','Comments column (exact heading)','Comments')],
   holdFailedFileInputs:true,failedFileLabels:{data:'worksheet CSV'},validateTextFile(data){formComments({data},true);},
   quickDemos:{missingFormComment:{data:formBefore,column:'Reading',comment:'Comments'},presentFormComment:{data:formAfter,column:'Reading',comment:'Comments'}},
   formCommentExamples:[formBefore,formAfter],
   isFictionalRun({data}){return [formBefore,formAfter].includes(String(data??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,''));},
   run(args){
     const {count,blanks,hits}=formComments(args);
     return ['Data records: '+count+'. Blank required values: '+blanks+'. Missing comments: '+hits.length+'.',
       ...hits.slice(0,100).map(r=>'Data record '+r.record+' (physical line '+r.start+(r.end===r.start?'':'–'+r.end)+'): blank required value without a comment.'),
       ...(hits.length>100?['First 100 findings displayed; the CSV includes all findings.']:[]),formBoundary].join('\n');
   },
   reviewCsv(args){return 'data_record,first_line,last_line,issue\r\n'+formComments(args).hits.map(r=>r.record+','+r.start+','+r.end+',missing_comment\r\n').join('');},
   expected:'Data records: 5. Blank required values: 3. Missing comments: 1.\nData record 4 (physical line 6): blank required value without a comment.\n'+formBoundary},
  {id:playlistSlug,title:'Exportify playlist snapshot track count comparison',zh:'Exportify 同歌单快照曲目次数核对',
   desc:'Compare two local Exportify CSV snapshots of the same Spotify playlist. Identify missing tracks or altered repeat counts even when both exports have the same total rows.',
   zhDesc:'本地按 Track URI 比较同一 Spotify 歌单的两份 Exportify CSV，找出总行数相同但曲目缺失或重复次数改变的情况。',
   evidence:['https://github.com/watsonbox/exportify#export-format','https://github.com/watsonbox/exportify/issues/195','https://github.com/ItzSkyeYT/InterTune/issues/340','https://github.com/watsonbox/exportify/discussions/237'],
   fields:[f('before','Earlier Exportify CSV',playlistBefore,'area'),f('after','Later Exportify CSV',playlistAfter,'area')],
   fixture:{before:playlistBefore,after:playlistAfter},
   quickDemos:{changed:{before:playlistBefore,after:playlistAfter},control:{before:playlistBefore,after:playlistBefore}},
   maxInputChars:playlistLimit,discardPriorOnFile:true,holdFailedFileInputs:true,
   validateTextFileForField(raw,key){playlistRows(raw,key);},
   isFictionalRun:({before,after})=>csvSampleMatch(before,playlistBefore,playlistAfter)&&csvSampleMatch(after,playlistBefore,playlistAfter),
   run(input){
     const {a,b,diff,all}=playlistPair(input);
     return ['Track rows compared: '+a.valid+' earlier / '+b.valid+' later. Changed URI counts: '+diff.length+'.',
       'Excluded rows: '+a.skipped.length+' earlier / '+b.skipped.length+' later.',
       ...(!a.valid&&!b.valid?['No supported Spotify track URIs to compare.']:[]),
       ...all.slice(0,80).map(([a,b,x,y,issue])=>'Earlier first line '+(a||'—')+' / later first line '+(b||'—')+': '+playlistIssue[issue]+(x===''?'':(' ('+x+' → '+y+')'))+'.'),
       ...(all.length>80?['First 80 findings shown; CSV lists all positions.']:[]),playlistBoundary].join('\n');
   },
   reviewCsv(input){return ['earlier_first_physical_line,later_first_physical_line,earlier_occurrences,later_occurrences,issue',...playlistPair(input).all.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Track rows compared: 4 earlier / 4 later. Changed URI counts: 2.\nExcluded rows: 0 earlier / 0 later.\nEarlier first line 2 / later first line 2: more occurrences (1 → 2).\nEarlier first line 3 / later first line 4: fewer occurrences (2 → 1).\n'+playlistBoundary},
  {id:'mbox-export-file-index-coverage',title:'Email export CSV to file coverage check',zh:'邮件导出 CSV 与实际文件核对',
   desc:'Compare the File column of an mboxShell export with actual EML or HTML filenames. Find missing, unlisted or repeated names locally without opening messages.',
   zhDesc:'按 mboxShell 导出表的 File 列与实际 EML 或 HTML 文件名比对，找出缺失、多余或重复项；本地处理，不打开邮件。',
   evidence:['https://github.com/dcarrero/mboxshell/issues/59','https://github.com/dcarrero/mboxshell/releases/tag/v1.4.2','https://github.com/thomasmaerz/olk15-export/pull/12',rfc],
   fields:[f('index','UTF-8 comma CSV with a File column',mailboxIndex,'area'),f('inventory','Flat filename list (JSON)',mailboxNames,'area'),f('extension','Expected export extension','eml')],
   quickDemos:{mailboxExact:{index:mailboxControl,inventory:mailboxNames,extension:'eml'}},
   holdFailedFileInputs:true,failedFileLabels:{index:'index CSV'},validateTextFile:mailboxRows,
   isFictionalRun:({index,inventory})=>csvSampleMatch(index,mailboxIndex,mailboxControl)&&(()=>{
     try{return JSON.stringify(mailboxInventory(inventory))===mailboxNames;}catch{return false;}
   })(),
   run(input){
     const {rows,selected,matched,issues,ignored}=checkMailbox(input);
     return ['Index records: '+rows+'; selected-format files: '+selected+'; exact one-to-one matches: '+matched+'.',
       'Other extensions skipped: '+ignored+'; findings: '+issues.length+'.',
       ...issues.slice(0,80).map(([line,pos,code])=>(line?'Index line '+line:'Inventory item '+pos)+': '+mailboxLabels[code]+'.'),
       ...(issues.length>80?['First 80 findings shown. Download all positions as CSV.']:[]),mailboxNote].join('\n');
   },
   reviewCsv(input){return ['index_line,inventory_position,issue',...checkMailbox(input).issues.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Index records: 2; selected-format files: 2; exact one-to-one matches: 0.\nOther extensions skipped: 1; findings: 4.\nIndex line 2: No exact filename match.\nIndex line 3: No exact filename match.\nInventory item 1: Selected-format file not listed in the index.\nInventory item 2: Selected-format file not listed in the index.\n'+mailboxNote},
  {id:'bank-statement-export-balance-tieout',title:'Bank statement CSV opening-to-closing balance check',zh:'银行对账单 CSV 期初期末余额验算',
   desc:'Compare one bank CSV with statement opening and closing balances. Optionally flag breaks in the running balance or repeated transaction IDs. No uploads.',
   zhDesc:'用独立对账单期初期末余额核对单账户银行 CSV，可检查逐笔余额断点与重复交易 ID。无需上传。',
   evidence:['https://www.zoho.com/us/books/help/banking/reconciliation.html#reconciliation','https://actualbudget.org/docs/transactions/importing/#avoiding-duplicate-transactions','https://github.com/wealthfolio/wealthfolio/issues/2353'],
   fields:[f('data','Transaction CSV: signed or separate amounts',statementSample,'area'),f('start','Statement first posted date (YYYY-MM-DD)','2026-12-01'),
     f('end','Statement last posted date (YYYY-MM-DD)','2026-12-31'),f('opening','Statement opening balance','500.00'),
     f('closing','Statement closing balance','420.00'),f('count','Independent statement transaction count (optional)','4')],
   quickDemos:{oneSign:{data:signTrial,closing:'444.90',count:'2'},twoSigns:{data:signTwin,closing:'470.00',count:'3'}},
   validateCsvFile:(_key,text)=>statementRows(text),
   normalizeExample:(_key,text)=>statementExample(text),
   clearExamplePeersWhen:(key,text)=>key==='data'&&statementExample(text)!==statementSample,
   clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,
   exampleIgnoreFields:['start','end','opening','closing','count'],
   run(input){
     const r=statementReadback(input),m=statementMoney;
     return ['In-period transaction rows: '+r.inPeriod+'; outside period: '+r.outside.length+'.',
       'In-period signed movement: '+m(r.sum)+'.','Opening plus movement: '+m(r.computed)+'.',
       'Computed minus statement closing balance: '+m(r.difference)+'.',
       ...(r.rowCount===null?[]:['Rows minus independent statement count: '+(r.inPeriod-r.rowCount)+'.']),
       ...(r.signLines.length?['Single sign reversal would close the gap at '+r.signLines.length+' candidate row(s). CSV lines: '+
         r.signLines.slice(0,25).join(', ')+(r.signLines.length>25?' (first 25)':'')+'.',
         'Each line is an alternative, not a correction. Verify debit or credit against the statement. No rows were changed.']:[]),
       ...(r.outside.length?['Outside-period CSV lines: '+r.outside.slice(0,25).join(', ')+(r.outside.length>25?' (first 25; download positions for all)':'')+'.']:[]),
       ...(r.hasIds?['In-period repeated ID groups: '+r.repeated+'; with a conflicting date or amount: '+r.conflicts+'; rows missing ID: '+r.missingIds+'.','All in-period rows are still included in the balance. Download findings for row positions.']:[]),
       ...(!r.hasRunning?[]:r.reverse?['Running balances not checked: posted dates go backwards at CSV line '+r.reverse.line+'. Keep oldest first and preserve the bank’s within-day order.']:[
         'Running balance points checked: '+r.checked+'; mismatches: '+r.breaks+'; rows without a balance: '+r.missing+'.',
         'A mismatch locates a step or a span after blank balances, not the cause. Download findings for source lines.']),
       ...(r.difference!==0n&&r.hasRunning&&!r.reverse&&r.checked>0&&r.breaks===0?['Checked running-balance steps agree, but the independent statement closing balance does not. Recheck the account, period and printed summary before relying on the export.']:[]),
       'A zero difference does not prove completeness; omitted offsets can cancel.'].join('\n');
   },
   reviewCsv(input){return ['csv_line,finding',...statementReadback(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   csvHeader:statementHeader,splitCsvHeader:splitStatementHeader,splitSample:splitStatementSample,idSample:statementIdSample,runningSample:statementRunningSample,summarySample:statementSummarySample,
   expected:'In-period transaction rows: 3; outside period: 1.\nIn-period signed movement: -98.90.\nOpening plus movement: 401.10.\nComputed minus statement closing balance: -18.90.\nRows minus independent statement count: -1.\nOutside-period CSV lines: 5.\nA zero difference does not prove completeness; omitted offsets can cancel.'},
  {id:'hubspot-contact-update-record-id-preflight',title:'HubSpot contact update CSV Record ID preflight',zh:'HubSpot 联系人更新 CSV 记录 ID 预检',
   desc:'Check a HubSpot update-only contact CSV against a saved contact export. Flag duplicate, missing, and spreadsheet-altered Record IDs without sending contact data.',
   zhDesc:'本地将 HubSpot 仅更新联系人 CSV 与目标导出核对，标出重号、找不到的记录及疑似被表格改写的 ID，不发送联系人数据。',
   evidence:['https://knowledge.hubspot.com/import-and-export/troubleshoot-import-errors','https://knowledge.hubspot.com/import-and-export/set-up-your-import-file'],
   fields:[f('existing','Existing HubSpot contact CSV',idExisting,'area'),f('incoming','Update-only contact CSV',idIncoming,'area')],
   validateCsvFile:(key,text)=>crmIdTable(text,key==='existing'?'Existing':'Incoming'),
   normalizeExample:(_key,text)=>String(text).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trimEnd(),
   clearExamplePeersWhen:(key,text)=>String(text).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trimEnd()!==idExamples[key],
   clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,
   run(input){
     const {uniqueMatches,findings}=crmIdReport(input);
     const labels={missing_record_id:'Record ID is missing',record_id_not_plain_decimal:'Record ID is not unpadded decimal text',
       duplicate_existing_id:'Record ID repeats in the snapshot',duplicate_incoming_id:'Record ID repeats in the update file',
       id_missing_from_snapshot:'Record ID is not in the supplied snapshot',ambiguous_snapshot_id:'Record ID matches multiple rows in the snapshot'};
     return ['Unique update rows with one snapshot match: '+uniqueMatches+'; findings: '+findings.length+'.',
       ...findings.slice(0,100).map(([side,line,code,other,count])=>
         (side==='incoming'?'Update file':'Snapshot')+' line '+line+': '+labels[code]+(other?' (first group line '+other+'; '+count+' records)':'')+'.'),
       ...(findings.length>100?['First 100 findings shown; download the CSV for all findings.']:[])].join('\n');
   },
   reviewCsv(input){return ['source,csv_line,finding,comparison_first_line,comparison_group_size',
     ...crmIdReport(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Unique update rows with one snapshot match: 1; findings: 4.\nUpdate file line 3: Record ID repeats in the update file (first group line 2; 2 records).\nUpdate file line 4: Record ID is not in the supplied snapshot.\nUpdate file line 5: Record ID is not unpadded decimal text.\nUpdate file line 6: Record ID is missing.'},
  {id:'crm-contact-import-email-overlap-check',title:'CRM contact CSV duplicate email check',zh:'CRM 联系人导入前邮箱查重',
   desc:'Compare a contact CSV with an existing CRM export. Find repeated emails inside the batch, existing matches and case-only lookalikes before import. No upload or merge.',
   zhDesc:'本地对照待导入联系人 CSV 与 CRM 导出，识别批内重复、已存在的邮箱及仅大小写不同的候选。不上传或合并联系人。',
   evidence:['https://huggingface.co/datasets/FreshCrawl/capterra-b2b-software-reviews/viewer/default/train?row=22552','https://knowledge.hubspot.com/import-and-export/set-up-your-import-file'],
   fields:[f('scope','Comparison scope','both'),f('existing','Existing CRM export CSV',importExisting,'area'),f('incoming','Incoming contact CSV',importIncoming,'area')],
   validateCsvFile:(key,text)=>crmSnapshot(text,key==='existing'?'Existing':'Incoming'),
   normalizeExample:(_key,input)=>String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd(),
   examplePeerFields:['existing','incoming'],
   sharedInboxSample,
   isFictionalRun:({scope,incoming})=>scope==='batch'&&csvSampleMatch(incoming,importIncoming,sharedInboxSample,sharedInboxSample.replace('C202','C101')),
   clearExamplePeersWhen:(key,input)=>key!=='scope'&&String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd()!==(key==='existing'?importExisting:importIncoming),
   clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,
   run(input){
     const {valid,findings,idColumns}=crmChecks(input);
     const idNote=idColumns===1?['Incoming only: compared nonblank IDs for repeated addresses. Group size includes rows without IDs.']:
       idColumns>1?['ID comparison skipped: multiple ID columns. Keep one ContactID, Contact ID or Record ID heading.']:[];
     const label={missing_email:'no email to check',address_outside_check:'address outside the supported comparison',
       different_id_same_email:'same email, different incoming ID; review before merging',
       repeated_in_batch:'repeated in incoming batch',case_only_in_batch:'mailbox spelling differs only in case within the batch',
       present_in_existing:'email already present in existing export',multiple_existing_matches:'more than one match in existing export',
       case_only_existing:'mailbox spelling differs only in case from existing export'};
     return [...(input.scope==='batch'?['Incoming file only. Destination CRM contacts were not checked.']:[]),...idNote,'Comparable incoming records: '+valid+'; findings: '+findings.length+'.',
       ...findings.slice(0,100).map(([side,line,issue,other,count])=>
         (side==='incoming'?'Incoming':'Existing')+' line '+line+': '+label[issue]+(other?' (first comparison line '+other+'; '+count+(count===1?' record':' records')+' in group)':'')+'.'),
       ...(findings.length>100?['First 100 findings shown; download the CSV for all findings.']:[])].join('\n');
   },
   reviewCsv(input){return [(input.scope==='batch'?'batch_only_source':'source')+',csv_line,finding,comparison_first_line,comparison_group_size',...crmChecks(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Comparable incoming records: 4; findings: 5.\nIncoming line 5: no email to check.\nIncoming line 2: email already present in existing export (first comparison line 2; 1 record in group).\nIncoming line 3: repeated in incoming batch (first comparison line 2; 2 records in group).\nIncoming line 3: email already present in existing export (first comparison line 2; 1 record in group).\nIncoming line 4: mailbox spelling differs only in case from existing export (first comparison line 3; 1 record in group).'},
  {id:'csv-import-header-collision-review',title:'CSV import duplicate header check',zh:'CSV 导入前重复表头核对',
   desc:'Find duplicate and blank CSV source headers. Compare the actual importer output by position and catch names still repeated after import. Inspect the first logical record locally; export positions without names.',
   zhDesc:'检查 CSV 源表头的重复或空白列名，逐列核对导入器实际输出，并找出导入后仍然重复的列名。仅本地读取首条记录，导出不含列名。',
   evidence:['https://github.com/simonw/sqlite-utils/issues/986','https://github.com/datazip-inc/olake-go/issues/1537','https://github.com/mcclowes/keyed/issues/48','https://github.com/open-mercato/open-mercato/issues/11108','https://github.com/honua-io/honua-server/issues/10166','https://github.com/storytold/gridcraft/issues/1446',rfc+'#section-2'],
   fields:[f('data','First CSV record, with the original quotes',headerExample,'area'),f('delimiter','Separator: comma, semicolon, or tab','comma'),
     f('matching','Destination name comparison','exact'),f('observedDelimiter','Importer header separator','source'),
     f('observed','Observed importer header (optional)','', 'area')],
   holdFailedFileInputs:true,failedFileLabels:{data:'source header',observed:'importer header'},
   normalizedHeaderExample,exampleIgnoreFields:['matching','observed','observedDelimiter'],
   importerHeaderExample,wordRunHeader,
   excelDirectiveExample:'sep=;\nItem;Item',
   quickDemos:{
     ...rRepairs,
     oneHot:{data:oneHotRaw,delimiter:'comma',matching:'exact',observed:oneHotReload,observedDelimiter:'source'},
     oneHotSafe:{data:oneHotControl,delimiter:'comma',matching:'exact',observed:oneHotControl,observedDelimiter:'source'},
     importer:{data:headerExample,delimiter:'comma',matching:'exact',observed:importerHeaderExample},
     trimBoth:{data:'" city","city "',delimiter:'comma',matching:'trim',observed:''},
     extraOnly:{data:'city,extra,extra',delimiter:'comma',matching:'exact',observed:''},
     wordRun:{data:wordRunHeader,delimiter:'comma',matching:'word-run-underscore',observed:''}},
   reportTsvHeader,reportTsvExample,
   isFictionalRun:({data,delimiter,observed,observedDelimiter})=>
     (delimiter==='comma'&&importerHeaderMode({delimiter,observedDelimiter})==='comma'&&
       (Object.values(rRepairs).some(pair=>csvSampleMatch(data,pair.data)&&csvSampleMatch(observed,pair.observed))||
        (csvSampleMatch(data,rAmountSource)&&csvSampleMatch(observed,'"sku","Amount","Amount.2","Amount.1"'))))||
     (delimiter==='comma'&&csvSampleMatch(data,oneHotRaw,oneHotControl)&&
      (!observed?.trim()||csvSampleMatch(observed,oneHotReload,oneHotControl)))||
     csvSampleMatch(data,'sku|price|price','sku|price|sale_price','sku|"price|USD"|sale_price')||(delimiter==='excel-semicolon'&&csvSampleMatch(data,'sep=;\nItem;Item','sep=;\nItem;Item\nbox;case'))||
     (delimiter==='comma'&&csvSampleMatch(data,'demo_id,demo_title,demo_quantity'))||
     (delimiter==='tab'&&csvSampleMatch(data,reportTsvHeader,reportTsvExample))||
     (delimiter==='comma'&&!observed?.trim()&&csvSampleMatch(data,'" city","city "','city,extra,extra'))||
     (delimiter==='comma'&&csvSampleMatch(data,wordRunHeader))||
     (delimiter==='comma'&&csvSampleMatch(data,'Id,,Column 2','Id,,Column 3','Id,,Column 2\n1,first,second','Id,,Column 3\n1,first,second'))||
     (delimiter==='comma'&&importerHeaderMode({delimiter,observedDelimiter})==='comma'&&
      csvSampleMatch(data,'Amount,Amount,Amount_2,Amount_3','Amount,Amount,Amount_2,Amount_3\n10,21,32,43')&&
      csvSampleMatch(observed,'Amount,Amount_2,Amount_2,Amount_3','Amount,Amount_4,Amount_2,Amount_3','Amount,Amount,Amount_2,Amount_3')),
   async readCsvHeader(file,values,field='data'){
     const delimiter=field==='observed'?importerHeaderMode(values):values.delimiter;
     const limit=65536,bytes=new Uint8Array(await file.slice(0,limit).arrayBuffer());
     const at=(...prefix)=>prefix.every((value,i)=>bytes[i]===value);
     if(at(255,254,0,0)||at(0,0,254,255))throw Error('UTF-32 is not supported. Re-export the file as UTF-8 or BOM-marked UTF-16.');
     const utf16=at(255,254)?'utf-16le':at(254,255)?'utf-16be':null;
     const source=utf16?bytes.subarray(2):bytes,encoding=utf16||'utf-8';
     const truncated=file.size>bytes.length,{text:first,next}=headerRecord(source,truncated,encoding);
     if(first===''&&next>0)blankFirstRecord(field==='observed'?'Importer header':'Source header');
     let header=first;
     if(excelCsvDirective.test(first)){
       csvHeaderLayout(first+'\nplaceholder',delimiter,true);
       header=first+'\n'+headerRecord(source.subarray(next),truncated,encoding).text;
     }
     if(header.includes('\0'))throw Error('The header contains NUL bytes. Re-export as UTF-8 or BOM-marked UTF-16.');
     csvHeaderReview({data:header,delimiter,matching:values.matching});
     return header;
   },
   normalizeExample:(_key,value)=>String(value).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trimEnd(),
   run(input){return this.runWithLocalPositions(input,false).text;},
   runWithLocalPositions(input,includePositions=true){
     const {header,findings,lineOffset}=csvHeaderReview(input);
     const compared=importHeaderReadback(input,header);
     const sourceHint=oneColumnSeparatorHint(input.data,input.delimiter,header.fields);
     const importerHint=compared&&oneColumnSeparatorHint(input.observed,importerHeaderMode(input),compared.width);
     const text=['Columns: '+header.fields+'; findings: '+findings.length+'.',
      ...(lineOffset?['Source: skipped the leading Excel separator directive; header starts on physical line 2.']:[]),
      ...((header.cells[0]==='HEADER'&&sectionCode(header.cells[1]))?['This looks like a framed CSV section. The first-record check does not validate later sections.']:[]),
      ...(header.fields===1?['Only one column parsed; verify the selected separator if the CSV has more columns.']:[]),
      ...(sourceHint?['Source separator check: '+sourceHint]:[]),
      ...findings.slice(0,80).map(([column,first,issue])=>'Column '+column+': '+(first?(issue==='duplicate_generated_header'?'collides with column '+first+' after generating a label for a blank header':(issue==='duplicate_exact_header'?'exact duplicate of column ':'matches after the selected normalization at column ')+first):issue==='empty_normalized_header'?'empty after punctuation normalization':'blank header')+'.'),
      ...(findings.length>80?['First 80 shown; download positions for all findings.']:[]),
      ...(compared?['','Observed importer header: '+compared.width+' columns; source: '+header.fields+'.',
        ...(compared.width===1&&header.fields>1?['Only one importer column parsed; verify its separator if the export contains multiple columns.']:[]),
        ...(importerHint?['Importer separator check: '+importerHint]:[]),
        ...(compared.lineOffset?['Importer: skipped the leading Excel separator directive; header starts on physical line 2.']:[]),
        ...(compared.width===header.fields?[]:['Widths differ. Positions are not a field mapping; one insertion or removal can shift the rest.']),
        'Compared positionally: '+compared.findings.length+' changed or unmatched positions.',
        ...(compared.moved.length?['Same unique literal labels in a different order. Header positions only (source → importer): '+
          compared.moved.slice(0,12).map(([a,b])=>a+' → '+b).join(', ')+(compared.moved.length>12?' (first 12)':'')+'.']:[]),
        ...compared.findings.slice(0,80).map(([position,,issue])=>'Column '+position+': '+({
         observed_label_changed:'label differs from source',
         observed_position_missing:'no observed column at this source position',
         observed_position_extra:'no source column at this observed position'
        }[issue])+'.'),
        ...(compared.findings.length>80?['Showing first 80 readback positions. Download the CSV for all positions.']:[]),
        ...(compared.duplicates.length?[
          'Observed importer header has '+compared.duplicates.length+' repeated nonblank '+(compared.duplicates.length===1?'position.':'positions.'),
          ...compared.duplicates.slice(0,80).map(([column,first])=>'Importer column '+column+': exact duplicate of importer column '+first+'.'),
          ...(compared.duplicates.length>80?['Showing first 80 importer duplicates. Download the CSV for all positions.']:[])
        ]:[]),
        ...(compared.blanks.length?[
          'Observed importer header has '+compared.blanks.length+' blank '+(compared.blanks.length===1?'label.':'labels.'),
          ...compared.blanks.slice(0,80).map(([column])=>'Importer column '+column+': blank header.'),
          ...(compared.blanks.length>80?['Showing first 80 importer blanks. Download the CSV for all positions.']:[])
        ]:[]),
        'Literal names after CSV parsing. Does not prove a rename, field mapping, or preservation of values.']:[])].join('\n');
     return {text,summary:'',positions:includePositions?headerFindingPositions(input,header,findings,compared):[]};
   },
   reviewCsv(input){
     const {header,findings}=csvHeaderReview(input),comparison=importHeaderReadback(input,header);
     return ['column,first_column,issue',...findings.concat(comparison?.findings||[],comparison?.duplicates||[],comparison?.blanks||[]).map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   expected:'Columns: 5; findings: 2.\nColumn 4: exact duplicate of column 3.\nColumn 5: blank header.'},
  {id:'ibkr-flex-section-structure-review',title:'IBKR Flex CSV section structure review',zh:'IBKR Flex CSV 区段导入预检',
   desc:'Audit one framed Activity Flex CSV locally. Match data rows to their current header block, find repeated headings within each block, and verify an optional section-specific checklist without reconciling balances.',
   zhDesc:'本地校验带 HEADER/DATA 区段的 Activity Flex CSV，按区段核对列宽、重名和选填字段清单，不对账。',
   evidence:[flexEvidence,'https://github.com/ghostfolio/ghostfolio/discussions/6004#discussioncomment-20170943'],
   fields:[f('data','Framed Activity Flex CSV',flexCase,'area'),f('checklist','Optional checklist: section,field',flexChecklist,'area')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a UTF-8 excerpt of at most 140,000 characters.');},
   isFictionalRun:({data})=>csvSampleMatch(data,flexCase),
   run(input){
    const {blocks,dataRecords,findings}=reviewFlex(input);
    return ['Header blocks: '+blocks.length+'. DATA records: '+dataRecords+'. Findings: '+findings.length+'.',
     ...blocks.slice(0,20).map(b=>b.section+' at line '+b.start+': '+b.width+' columns, '+b.rows+' DATA rows.'),
     ...findings.slice(0,60).map(r=>(r.start?'Physical line '+r.start:'No source header')+(r.required?' / checklist line '+r.required:'')+': '+flexIssue[r.code]+'.'),
     ...(blocks.length>20||findings.length>60?['Preview capped; download the CSV for all findings.']:[]),
     'Header and width checks only. Balances and transactions are not verified.'].join('\n');
   },
   reviewCsv(input){
    return ['source_start,source_end,header_line,column,first_column,checklist_line,issue_code',
      ...reviewFlex(input).findings.map(x=>[x.start,x.end,x.header,x.column,x.first,x.required,x.code].join(','))].join('\r\n')+'\r\n';
   },
   expected:'Header blocks: 3. DATA records: 3. Findings: 3.\nSTFU at line 1: 3 columns, 1 DATA rows.\nTRNT at line 3: 3 columns, 1 DATA rows.\nCORP at line 5: 2 columns, 1 DATA rows.\nPhysical line 1 / checklist line 2: checklist field missing in this block.\nPhysical line 3 / checklist line 3: checklist field missing in this block.\nPhysical line 3 / checklist line 4: checklist field missing in this block.\nHeader and width checks only. Balances and transactions are not verified.'},
  {id:sqliteMapId,title:'SQLite name-based CSV destination check',zh:'SQLite CSV 按名称导入列名核对',
   desc:'Before a name-based import into an existing SQLite table, map CSV headings to destination columns by SQLite ASCII case rules and spot aliases or absent names. No database access.',
   zhDesc:'按 SQLite 的 ASCII 大小写规则对照 CSV 首行与现有表列名，定位重复指向或不存在的列。不连接数据库。',
   evidence:['https://www.sqlite.org/c3ref/stricmp.html','https://www.sqlite.org/cli.html#csv','https://www.sqlite.org/pragma.html#pragma_table_xinfo','https://github.com/simonw/sqlite-utils/issues/986'],
   datasetteCase,acceptsJsonArray:true,holdFailedFileInputs:true,
   quickDemos:{sqliteOrder:sqliteOrderDemo},
   isFictionalRun(input){
     return Object.entries(sqliteOrderDemo).every(([key,value])=>this.normalizeExample(key,input[key])===value);
   },
   failedFileLabels:{data:'CSV header',columns:'JSON metadata'},
   clearExamplePeersWhen:(key,value)=>['data','columns'].includes(key)&&Boolean(value.trim()),
   clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
   examplePeerFields:['data','columns'],
   isFictionalField(key,value){
     const text=this.normalizeExample(key,value);
     return [key==='data'?sqliteMapExample:sqliteMapDest,datasetteCase[key],sqliteOrderDemo[key]]
       .some(example=>this.normalizeExample(key,example)===text);
   },
   examplePeerNotice:'The other example input was cleared. Supply the matching CSV header or SQLite metadata before running the check.',
   validateJsonFile(_key,text){sqliteTargetMetadata(text);},
   fields:[f('data','First comma CSV record, with original quotes',sqliteMapExample,'area'),
     f('columns','Destination names or table_xinfo rows (JSON)',sqliteMapDest,'area')],
   async readCsvHeader(file){
     const bytes=new Uint8Array(await file.slice(0,65536).arrayBuffer());
     return headerPrefix(bytes,file.size>bytes.length);
   },
   normalizeExample:(_key,value)=>String(value).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trimEnd(),
   run(input){
     const {source,dest,excluded,metadata,rows,blankWithEmptyDestination}=sqliteColumnMap(input);
     // Each input emits one mapping, plus another row for every duplicate.
     const complete=source===dest&&rows.length===source&&rows.every(([,target])=>target!=='');
     const moved=complete?rows.filter(([pos,target])=>pos!==target):[];
     const first=moved[0];
     const order=Array(dest).fill(0);
     for(const [pos,target] of rows)if(target)order[target-1]=pos;
     const gaps=[];
     order.forEach((pos,i)=>{if(!pos)gaps.push(i+1);});
     const summary=gaps.length?['Unmatched destination positions ('+gaps.length+'): '+gaps.join(', ')+'. Check defaults and write requirements separately.']:
       first?['CSV positions in supplied destination order: '+order.join(', ')+'. Review this order for every data row, not just the header. Confirm the actual write order first.']:[];

     const title={blank_source_header:'blank source heading',duplicate_source_exact:'exact duplicate of CSV column',
       duplicate_source_ascii_case:'ASCII-case duplicate of CSV column',no_destination_name:'no destination name',
       excluded_destination_name:'destination name exists but is excluded (hidden or generated)',
       exact_destination_name:'exact name match',ascii_case_destination_name:'ASCII-case name match'};
     return ['CSV columns: '+source+'; supplied destination columns: '+dest+'.',
       ...(first?['Order warning: all names match, but '+moved.length+' positions differ. CSV column '+first[0]+' maps by name to destination '+first[1]+'. A positional import can put values in the wrong fields.']:[]),
       ...summary,
       ...(metadata?['Metadata: '+excluded+' hidden or generated columns excluded. Positions count ordinary columns only, ordered by cid.']:[]),
       ...(blankWithEmptyDestination?['Empty CSV headings are flagged for review even when the supplied destination has an empty name.']:[]),
       ...rows.slice(0,80).map(([pos,target,prior,issue])=>'CSV column '+pos+': '+title[issue]+(prior?' '+prior:'')+(target?' (destination position '+target+')':'')+'.'),
       ...(rows.length>80?['First 80 entries shown; download the full positions CSV.']:[]),
       'Name comparison only. Does not validate import order, types, defaults or table writes.'].join('\n');
   },
   reviewCsv(input){return ['csv_column,destination_position,first_csv_column,issue',
     ...sqliteColumnMap(input).rows.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'CSV columns: 6; supplied destination columns: 4.\nUnmatched destination positions (1): 2. Check defaults and write requirements separately.\nCSV column 1: ASCII-case name match (destination position 1).\nCSV column 2: ASCII-case duplicate of CSV column 1 (destination position 1).\nCSV column 2: exact name match (destination position 1).\nCSV column 3: no destination name.\nCSV column 4: exact name match (destination position 3).\nCSV column 5: exact name match (destination position 4).\nCSV column 6: blank source heading.\nName comparison only. Does not validate import order, types, defaults or table writes.'},
  {id:savedMapId,title:'Saved CSV mapping preflight',zh:'CSV 旧映射与当前表头核对',
   desc:'Before reusing a saved CSV mapping, find ambiguous or missing source headings and removed destination fields. Local, positions-only report.',
   zhDesc:'复用 CSV 旧导入映射前，查当前表头中缺失或重复的来源列，以及已删除的目标字段。只在本地处理，报告不含列名。',
   evidence:['https://github.com/tainacan/tainacan/issues/1398','https://github.com/jenchienchang/asset-flow/issues/43',
     'https://github.com/samcorky/menagerist/issues/557','https://github.com/bagisto/bagisto/issues/10376',rfc+'#section-2'],
   fields:[f('data','First comma CSV record, with original quotes',savedMapHeader,'area'),
     f('mapping','Saved mapping as JSON pairs of [source heading, target field]',savedMapExample,'area'),
     f('required','Exact required target to verify (optional)','Title'),
     f('targets','Current destination field names as a JSON list (optional)','','area')],
   async readCsvHeader(file,_input,key){
     const bytes=new Uint8Array(await file.slice(0,65536).arrayBuffer());
     const header=headerPrefix(bytes,file.size>bytes.length);
     if(key!=='targets')return header;
     const targets=JSON.stringify(savedMappingHeader(header).cells);
     savedMappingDefinition({mapping:'[]',required:'',targets});
     return targets;
   },
   discardPriorOnFile:true,holdFailedFileInputs:true,acceptsJsonArray:true,
   bagistoDemo,bagistoRepair,
   validateJsonFile(key,mapping){
     if(key==='mapping')savedMappingDefinition({mapping,required:'',targets:''});
   },
   isFictionalRun({data,mapping,required,targets}){
     try{
       if(mixedMappingSample({data,mapping,required,targets}))return true;
       const normalizedMap=JSON.stringify(JSON.parse(mapping));
       if(normalizedMap===savedMapExample)return normalizeFixture(data).trimEnd()===savedMapHeader;
       if(normalizedMap!==bagistoDemo.mapping)return false;
       const header=JSON.stringify(savedMappingHeader(data).cells);
       return header===JSON.stringify(bagistoNames)||header===JSON.stringify(bagistoDemo.data.split(','));
     }catch{return false;}
   },
   run(input){
     const {source,usable,requiredState,findings,destinationCount,bySource,byTarget}=savedMappingAudit(input);
     const conflicts=[];
     for(const {columns,mappings} of bySource.values()){
       if(columns.length>1&&mappings.length)
         conflicts.push('Ambiguous CSV columns '+columns.join(', ')+' affect '+(mappings.length===1?'mapping ':'mappings ')+mappings.join(', ')+'.');
     }
     for(const positions of byTarget.values()){
       if(positions.length>1)conflicts.push('Repeated target in mappings '+positions.join(', ')+'.');
     }
     const labels={source_missing:'source heading missing',source_ambiguous:'source heading occurs more than once',source_unique:'unique source heading'};
     const hint=mixedMappingSample(input)?['Mixed examples: this Bagisto mapping does not belong to the default CSV. Open the Bagisto example to load matching headings and destination fields.']:[];
     return [...hint,'CSV columns: '+source+'; usable saved mappings: '+usable+' of '+findings.length+'.',
       ...(destinationCount===null?['Current destination fields: not checked.']:
         ['Current destination fields checked: '+destinationCount+'.']),
       'Required target: '+({not_checked:'not checked',mapped:'has a usable mapping',mapping_unusable:'saved mapping is unusable',
         not_in_destination:'absent from the supplied destination',not_mapped:'not in the saved mapping'}[requiredState])+'.',
       ...conflicts,
       ...findings.slice(0,80).map(([pos,column,code,target,role])=>'Mapping '+pos+': '+labels[code]+
         (column?' (CSV column '+column+')':'')+(target.startsWith('target_absent')?'; target absent from supplied destination':'')+
         (target.endsWith('repeated')?'; target repeated':'')+(role?'; required target':'')+'.'),
       ...(findings.length>80?['First 80 mappings shown; download the positions report for all mappings.']:[]),
       'Exact heading and target comparison only. No import is performed.'].join('\n');
   },
   reviewCsv(input){
     const {findings,requiredState}=savedMappingAudit(input);
     return ['mapping_position,csv_column,source_status,target_status,required_target',
       ...findings.map(row=>row.join(',')),',,,,summary_'+requiredState].join('\r\n')+'\r\n';
   },
   expected:'CSV columns: 4; usable saved mappings: 1 of 3.\nCurrent destination fields: not checked.\nRequired target: saved mapping is unusable.\nAmbiguous CSV columns 3, 4 affect mapping 3.\nMapping 1: source heading missing; required target.\nMapping 2: unique source heading (CSV column 2).\nMapping 3: source heading occurs more than once.\nExact heading and target comparison only. No import is performed.'},
  {id:profileMapId,title:'CSV import preset fit check',zh:'CSV 导入预设多选核对',
   desc:'Compare several saved mappings with one CSV header. Separate zero, one, or multiple candidate presets before choosing an import configuration.',
   zhDesc:'用同一份 CSV 表头对照多套旧映射，区分无候选、单候选和多候选，不自动选中预设。',
   evidence:['https://github.com/samcorky/menagerist/issues/557','https://github.com/moniqohq/moniqo/issues/452',rfc+'#section-2'],
   fields:[f('data','First comma CSV record, with original quotes',profileMapHeader,'area'),
     f('presets','Saved presets as a JSON array',profileMapSample,'area')],
   acceptsJsonArray:true,
   validateJsonFile(_key,text){profileMapDefinitions(text);},
   async readCsvHeader(file){
     const bytes=new Uint8Array(await file.slice(0,65536).arrayBuffer());
     return headerPrefix(bytes,file.size>bytes.length);
   },
   discardPriorOnFile:true,
   isFictionalRun({data,presets}){
     if(normalizeFixture(data).trimEnd()!==profileMapHeader)return false;
     try{return JSON.stringify(JSON.parse(presets))===profileMapSample;}catch{return false;}
   },
   run(input){
     const {rows,possible,decision,blockers}=profileMapAudit(input);
     const notes={none:'No candidate. Review the blockers before import.',multiple:'Multiple candidates. Confirm the intended preset manually.',
       single_unchecked:'One source-based candidate; current destination was not supplied.',single:'One candidate under the supplied checks. Confirm context before use.'};
     return ['Presets checked: '+rows.length+'; possible candidates: '+possible.length+'.',notes[decision],
       ...rows.map(([pos,status,usable,total,missing,ambiguous,absent,repeat,required])=>'Preset '+pos+': '+
         ({candidate:'candidate',blocked:'blocked',destination_unchecked:'destination unchecked'}[status])+'; usable pairs '+usable+'/'+total+
         '; missing source '+missing+'; ambiguous source '+ambiguous+'; missing target '+absent+'; repeated target '+repeat+
         '; required target '+required.replace(/_/g,' ')+'.'+(blockers[pos-1].length?' Blocking mapping positions: '+
          blockers[pos-1].slice(0,8).map(row=>row[0]).join(', ')+(blockers[pos-1].length>8?' (first 8; see blocker CSV).':'.'):'')),
       'Name comparison only. Nothing is selected or imported.'].join('\n');
   },
   reviewCsv(input){
     const {rows}=profileMapAudit(input);
     return ['preset_position,status,usable_pairs,total_pairs,missing_sources,ambiguous_sources,absent_targets,repeated_targets,required_target',
       ...rows.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   detailCsv(input){
     const {rows,blockers}=profileMapAudit(input);
     return ['preset_position,mapping_position,csv_column,source_status,target_status,required_pair,required_target_summary',
       ...rows.flatMap(([pos,,,,,,,,required])=>[
         ...blockers[pos-1].map(row=>[pos,...row,''].join(',')),
         ...(['mapped','not_checked'].includes(required)?[]:[[pos,'','','','','',required].join(',')])
       ])].join('\r\n')+'\r\n';
   },
   expected:'Presets checked: 3; possible candidates: 2.\nMultiple candidates. Confirm the intended preset manually.\nPreset 1: candidate; usable pairs 2/2; missing source 0; ambiguous source 0; missing target 0; repeated target 0; required target mapped.\nPreset 2: candidate; usable pairs 2/2; missing source 0; ambiguous source 0; missing target 0; repeated target 0; required target mapped.\nPreset 3: blocked; usable pairs 1/2; missing source 1; ambiguous source 0; missing target 0; repeated target 0; required target mapped. Blocking mapping positions: 2.\nName comparison only. Nothing is selected or imported.'},
  {id:'postgres-copy-csv-header-match-review',title:'PostgreSQL COPY CSV HEADER MATCH check',zh:'PostgreSQL COPY CSV 表头顺序核对',
   desc:'Before PostgreSQL 15+ COPY CSV HEADER MATCH, compare the first CSV record with the actual destination column list. Supports comma, semicolon and tab; reports positions only.',
   zhDesc:'按顺序对照 CSV 首条记录与实际 COPY FROM 列名，支持逗号、分号和制表符。不连数据库，只输出位置。',
   evidence:['https://www.postgresql.org/docs/15/sql-copy.html','https://github.com/postgres/postgres/blob/REL_15_STABLE/src/test/regress/sql/copy.sql','https://github.com/dbeaver/dbeaver/issues/42769'],
   fields:[f('data','CSV header, with original quotes',copyHeaderExample,'area'),f('expected','Resolved destination column names as a JSON array, in COPY order',copyExpectedExample,'area'),
     f('delimiter','COPY CSV separator','comma')],
   async readCsvHeader(file,{delimiter='comma'}={}){
     const bytes=new Uint8Array(await file.slice(0,65536).arrayBuffer());
     const data=headerPrefix(bytes,file.size>bytes.length,true);
     if(data.startsWith('\ufeff')||!data.trim()||/[\u0000\r\n]/.test(data))throw Error('Use a nonblank UTF-8 header without a BOM, NUL or embedded line breaks.');
     records(data,dialect(delimiter),true,true);
     return data;
   },
   normalizeExample:(key,value)=>key==='data'?String(value).replace(/\r?\n$/,''):String(value),
   run(input){
     const {count,wanted,findings}=pgCopyHeader(input);
     const label={extra_header_column:'extra observed column',header_position_missing:'header position is missing',blank_header:'blank header field',
      expected_name_repeated:'expected name repeats elsewhere; source position is ambiguous',expected_name_at_other_position:'expected name is at another position',expected_name_absent:'expected name is absent'};
     return ['Observed columns: '+count+'; destination columns: '+wanted+'.',
      findings.length?'Header does not match the supplied column list.':'Header names and order match the supplied list.',
      ...findings.slice(0,80).map(([n,other,code])=>'Column '+n+': '+label[code]+(other?' (observed at column '+other+')':'')+'.'),
      ...(findings.length>80?['First 80 shown; download column findings for the rest.']:[])].join('\n');
   },
   reviewCsv(input){return ['column,observed_expected_name_at,issue',...pgCopyHeader(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Observed columns: 3; destination columns: 3.\nHeader does not match the supplied column list.\nColumn 2: expected name is at another position (observed at column 3).\nColumn 3: expected name is at another position (observed at column 2).'},
  {id:'csv-identifier-roundtrip-review',title:'CSV export identifier round-trip check',zh:'CSV 导出前后编号前导零核对',
   desc:'Compare CSV IDs before and after export. Find lost leading zeros, scientific notation and changed digits by stable key. Export positions without sharing IDs.',
   zhDesc:'用单独的稳定键核对 CSV 导出前后的编号，定位前导零丢失、科学计数法和长编号末位变化。导出双方源位置，不含实际编号。',
   evidence:[rfc+'#section-2','https://github.com/portolan-sdi/portolan-cli/issues/1184','https://github.com/storytold/gridcraft/issues/5065'],
   fields:[f('before','Original CSV text',identifierBefore,'area'),f('after','Re-exported CSV text',identifierAfter,'area'),
     f('key','Original stable key heading','row_key'),f('code','Original digit identifier heading','code'),
     f('delimiter','Original file separator','comma'),f('afterDelimiter','Re-exported file separator','same'),
     f('afterKey','New stable key heading (blank if unchanged)',''),
     f('afterCode','New identifier heading (blank if unchanged)','')],
   resetDependentFields:{before:['afterKey','afterCode'],after:['afterKey','afterCode'],key:['afterKey'],code:['afterCode']},
   resetDependentMessage:'Renamed column settings cleared for the changed input. Check the export headings before running.',
   validateCsvFile(_key,text){if(text.length>140000||text.includes('\0'))throw Error('Use UTF-8 text of at most 140,000 characters.');},
   collisionFixtures:[identifierCollisionBefore,identifierCollisionAfter],
   quickDemos:{renamedIds,scientificIdentifiers:{before:notationBefore,after:notationAfter,key:'row_key',code:'code',delimiter:'comma'},dbtSeedInferred:{before:dbtSeedBefore,after:dbtSeedInferred,key:'row_key',code:'code',delimiter:'comma'},
     dbtSeedTyped:{before:dbtSeedBefore,after:dbtSeedTyped,key:'row_key',code:'code',delimiter:'comma'},
     pandasAppendDefault:{before:pandasAppendBefore,after:pandasAppendDefault,key:'key',code:'code',delimiter:'tab'},
     pandasAppendText:{before:pandasAppendBefore,after:pandasAppendText,key:'key',code:'code',delimiter:'tab'}},
   isFictionalRun:({before,after})=>identifierSampleField('before',before)&&identifierSampleField('after',after),
   isFictionalField:identifierSampleField,
   clearExamplePeersWhen:(key,text)=>['before','after'].includes(key)&&!identifierSampleField(key,text),
   examplePeerFields:['before','after'],clearExamplePeersOnCsv:true,
   preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
   examplePeerNotice:'The other fictional CSV was cleared. Open or paste the matching export before running.',
   holdFailedFileInputs:true,failedFileLabels:{before:'original CSV',after:'re-exported CSV'},
   sharedHeadings:sharedIdentifierHeadings,
   run:identifierReport,
   reviewCsv(input){
     const columns=row=>row?[row.record,row.start,row.end]:['','',''];
     return ['before_record,before_start_line,before_end_line,after_record,after_start_line,after_end_line,issue',
       ...identifierRoundtrip(input).findings.map(({issue,a,b})=>[...columns(a),...columns(b),issue].join(','))].join('\r\n')+'\r\n';
   },
   expected:'Exact unique key pairs: 3; unchanged digit identifiers: 1.\nFindings: 2.\nLeading zeros removed · before record 2 (line 2–3) · after record 4 (line 4)\nLeading zeros removed · before record 3 (line 4) · after record 3 (line 3)'},
  {id:'csv-negative-apostrophe-roundtrip-review',title:'CSV negative number apostrophe round-trip check',zh:'CSV 负数前导撇号核对',
   desc:'Compare two CSV exports by a stable key to find new apostrophe prefixes on negative numbers in one selected column. Files stay in the browser; reports contain positions only.',
   zhDesc:'按稳定键核对 CSV 再导出前后的指定数值列，定位负数新出现的前导撇号，仅输出双方记录位置，不上传或修改文件。',
   evidence:[rfc+'#section-2','https://github.com/linn/react-components-library/issues/454','https://github.com/SuperFamousGuy/AutoTiers/issues/1019'],
   fields:[f('before','Original delimited export',negativeBefore,'area'),f('after','Re-exported delimited text',negativeAfter,'area'),
     f('key','Exact heading of the separate stable key','row_key'),f('amount','Exact heading of the numeric column','amount'),
     f('delimiter','Field separator','comma'),f('numberStyle','Amount spelling','dot')],repairedFixture:negativeRepaired,
   validateCsvFile(_key,text){if(text.length>140000||text.includes('\0'))throw Error('Use UTF-8 text of at most 140,000 characters.');},
   quickDemos:commaTrials,
   isFictionalRun:({before,after})=>Object.values(commaTrials).some(pair=>csvSampleMatch(before,pair.before)&&csvSampleMatch(after,pair.after))||
     csvSampleMatch(before,negativeBefore)||csvSampleMatch(after,negativeAfter,negativeRepaired),
   run:negativeReport,
   reviewCsv(input){
     const cells=row=>row?[row.record,row.start,row.end]:['','',''];
     return ['before_record,before_start_line,before_end_line,after_record,after_start_line,after_end_line,issue',
       ...negativeRoundtrip(input).findings.map(({issue,a,b})=>[...cells(a),...cells(b),issue].join(','))].join('\r\n')+'\r\n';
   },
   expected:'Exact unique key pairs: 4; pairs with a plain negative in the original: 2.\nNew negative-number apostrophes: 1; all findings: 1.\nApostrophe added; the negative spelling is otherwise identical · before record 2 (line 2–3) · after record 3 (line 3)\nChecks this prefix regression only. It does not compare numeric totals, edit output, or assess formula safety.'},
  recordEndingTool,
  {id:'csv-multiline-field-roundtrip-review',title:'CSV multiline field round-trip check',zh:'CSV 导出前后多行字段核对',
   desc:'Find quoted notes that lost line breaks or changed after re-export. Compare one selected column by an independent stable key, and download both source positions without the text.',
   zhDesc:'用独立的稳定键核对 CSV 再导出前后的指定列，找出引号内换行丢失或内容变化，仅导出双方源位置。',
   evidence:[rfc+'#section-2','https://github.com/370180CatherineTate/csvlens-py/issues/4','https://github.com/openJiuwen-ai/sciencediscovery/issues/650'],
   fields:[f('before','Original delimited text',multilineBefore,'area'),f('after','Re-exported delimited text',multilineAfter,'area'),
     f('key','Exact heading of the separate stable key','row_key'),f('notes','Exact heading of the multiline column to check','notes'),
     f('delimiter','Original field separator','comma'),f('afterDelimiter','Re-exported field separator','same'),f('lineEndings','Embedded line endings','equivalent')],
   rawCsvFields:['before','after'],requiresRawCsv:({lineEndings})=>lineEndings==='exact',
   rawCsvQuickDemos:true,quickDemos:{
     mixedSeparators:{before:multilineSemi,after:multilinePipe,delimiter:'semicolon',afterDelimiter:'pipe',lineEndings:'exact'},
      exactChanged:{before:multilineExactBefore,after:multilineExactAfter,lineEndings:'exact'},
     exactPreserved:{before:multilineExactBefore,after:multilineExactControl,lineEndings:'exact'},
     exactBareCR:{before:multilineExactBefore,after:multilineExactBareCR,lineEndings:'exact'}},
   holdFailedFileInputs:true,failedFileLabels:{before:'original CSV',after:'re-exported CSV'},
   exactFixtures:{'semicolon-before':multilineSemi,'pipe-after':multilinePipe,'lf-before':multilineExactBefore,'crlf-after':multilineExactAfter,'lf-after':multilineExactControl,'bare-cr-after':multilineExactBareCR},
   validateCsvFile(_key,text){if(text.length>140000||text.includes('\0'))throw Error('Use UTF-8 text of at most 140,000 characters.');},
   isFictionalRun:({before,after})=>csvSampleMatch(before,...parserPackSamples)||csvSampleMatch(after,...parserPackSamples)||
     [multilineBefore,multilineExactBefore,multilineSemi].some(s=>csvSampleMatch(before,s.replace(/\r\n?/g,'\n').replace(/\n$/,'')))||
     [multilineAfter,multilinePipe,multilineExactAfter,multilineExactControl,multilineExactBareCR].some(s=>csvSampleMatch(after,s.replace(/\r\n?/g,'\n').replace(/\n$/,''))),
   run:multilineReport,
   reviewCsv(input){
     const columns=row=>row?[row.record,row.start,row.end]:['','',''];
     return ['before_record,before_start_line,before_end_line,after_record,after_start_line,after_end_line,issue',
       ...multilineRoundtrip(input).findings.map(({issue,a,b})=>[...columns(a),...columns(b),issue].join(','))].join('\r\n')+'\r\n';
   },
   expected:'Exact unique key pairs: 3; pairs with a multiline field on either side: 2; preserved: 1.\nFindings: 1.\nAll embedded line breaks removed · before record 2 (line 2–3) · after record 3 (line 5)'},
  amountScaleTool,
  {id:'csv-field-edge-space-roundtrip-review',title:'CSV Field Edge Space Round-trip Checker',zh:'CSV 再导出字段边缘空格核对',
   desc:'Compare CSV snapshots by a separate stable key to find lost leading or trailing spaces and tabs. Download positions and issue codes without exposing cell contents.',
   zhDesc:'按独立稳定键匹配两份 CSV，定位字段开头或结尾丢失的空格和制表符；下载位置与固定代码，不含单元格值。',
   evidence:[rfc+'#section-2','https://github.com/ArcadeData/arcadedb/issues/14172','https://github.com/bad-antics/lateralus-lang/issues/1187','https://github.com/FalkorDB/FalkorDB/issues/4003'],
   fields:[f('before','Original delimited text',edgeBefore,'area'),f('after','Re-exported delimited text',edgeAfter,'area'),
     f('key','Exact heading of the separate stable key','row_key'),f('valueColumn','Exact heading of the field to check','reference'),f('delimiter','Field separator','comma')],
   validateCsvFile(_key,text){if(text.length>140000||text.includes('\0'))throw Error('Use UTF-8 text of at most 140,000 characters.');},
   holdFailedFileInputs:true,discardPriorOnFile:true,
   isFictionalRun:({before,after})=>csvSampleMatch(before,edgeBefore)||csvSampleMatch(after,edgeAfter,edgeControl)||
     Object.values(edgeTrials).some(pair=>csvSampleMatch(before,pair.before)&&csvSampleMatch(after,pair.after)),
   repairedFixture:edgeControl,quickDemos:{...edgeTrials,fixed:{before:edgeBefore,after:edgeControl,key:'row_key',valueColumn:'reference',delimiter:'comma'}},
   run:edgeReport,
   reviewCsv(input){
     const columns=row=>row?[row.record,row.start,row.end]:['','',''];
     return ['before_record,before_start_line,before_end_line,after_record,after_start_line,after_end_line,issue',
       ...edgeRoundtrip(input).findings.map(({issue,a,b})=>[...columns(a),...columns(b),issue].join(','))].join('\r\n')+'\r\n';
   },
   expected:'Exact unique key pairs: 4; unchanged selected fields: 1.\nEdge-only changes: 3; all findings: 3.\nOnly leading or trailing spaces/tabs removed · before record 2 (line 2) · after record 4 (line 4)\nOnly leading or trailing spaces/tabs removed · before record 3 (line 3) · after record 2 (line 2)\nSpaces/tabs-only field became empty · before record 5 (line 5) · after record 5 (line 5)\n'+edgeNote},
  {id:'csv-logical-record-width-review',title:'CSV logical record width review',zh:'CSV 逻辑记录字段宽度核对',
   desc:'Count fields per logical record, including multiline quoted cells and empty final fields. Compare to the first record or a supplied width. Accepts comma, semicolon or tab with doubled quotes.',
   zhDesc:'逐条统计逻辑记录的字段数，认出带引号的跨行值和末尾空字段；与首条记录或独立宽度对照。支持逗号、分号和制表符。',
   evidence:[rfc+'#section-2',meta+'#dialect-delimiter'],
   fields:[f('data','Complete CSV excerpt with double-quote escaping','order,notes,units\nA14,"late,\ncustomer called",2\nA15,ready','area'),
     f('delimiter','Delimiter: comma, semicolon, or tab','comma'),f('wanted','Expected fields; blank uses first record','')],
   discardPriorOnFile:true,holdFailedFileInputs:true,
   validateCsvFile(_key,text){
     if(text.length>140000)throw Error('Use at most 140,000 characters.');
   },
   quickDemos:{
     taskQuoted:{data:quotedTask,delimiter:'comma',wanted:'5'},
     taskUnquoted:{data:unquotedTask,delimiter:'comma',wanted:'5'},
     quotedHeading:{data:quotedHeading,delimiter:'comma',wanted:'3'},
     quotedMemo:{data:quotedMemo,delimiter:'comma',wanted:'2'},
     widthComma:{data:oneColumnExercise,delimiter:'comma',wanted:''},
     widthSemicolon:{data:oneColumnExercise,delimiter:'semicolon',wanted:''}
   },
   isFictionalRun:({data})=>csvSampleMatch(data,widthExample,oneColumnExercise,quotedHeading,quotedMemo,quotedTask,unquotedTask,
     "sku\tstyle\ttag\nA,one\tblue,red\tprivate\nB,two\tblue,red\tother","sku,name\tstyle,color\ttag\nA,one\tblue,red\tprivate\nB,two\tblue,red\tother",
     'order,notes,units\nA14,"late,\ncustomer called",2\nA15,ready'),
   run(input){
     const {total,expected,findings,allSingle,splitHint}=widthReview(input);
     let hint=allSingle?widthAlternatives(String(input.data),input.delimiter):'';
     if(!allSingle&&total>1){
       const alternatives=widthSeparatorHints(input.data,dialect(input.delimiter),findings.length?input.wanted:expected);
       if(alternatives.length){
         hint='\n'+alternatives.join(' ')+(findings.length
           ?' Confirm the separator with the exporter before correcting rows.'
           :' Multiple separators fit this width. Check the header names before importing.')+
           ' The exceptions CSV still uses your selected separator.';
       }
     }
     const notes=findings.map(({record,start,end,fields})=>'Record '+record+' (physical '+
       (start===end?'line '+start:'lines '+start+'–'+end)+'): '+fields+' fields.');
     return 'Logical records: '+total+'. Expected fields: '+expected+'. Records with different width: '+findings.length+'.'+hint+splitHint+
       (notes.length?'\n'+notes.join('\n'):'');
   },
   reviewCsv(input){
     const {expected,findings}=widthReview(input);
     return ['source_record,start_line,end_line,expected_fields,actual_fields,issue',
       ...findings.map(({record,start,end,fields})=>[record,start,end,expected,fields,fields>expected?'too_many_fields':'too_few_fields'].join(','))
     ].join('\r\n')+'\r\n';
   },expected:'Logical records: 3. Expected fields: 3. Records with different width: 1.\nRecord 3 (physical line 4): 2 fields.'},
  {id:'csv-repeated-header-row-review',title:'CSV repeated header row review',zh:'CSV 数据区重复表头核对',
   desc:'Find records that repeat the first CSV header inside a combined export, including the same column names in a different order. Get physical line positions without changing any rows.',
   zhDesc:'定位合并导出的数据区中与首行表头完全匹配或仅列顺序变化的记录，报告物理行号，不改动原文件。',
   evidence:[rfc+'#section-2','https://github.com/anthonydresser/testissues/issues/4448','https://github.com/doenietzomoeilijk/navbot/issues/76'],
   fields:[f('data','CSV export: first record is the header','account,note,units\nA1,"first\naccount,note,units",2\n"account","note","units"\nA2,ready,3\nunits,account,note','area'),f('delimiter','Field separator','comma')],
   discardPriorOnFile:true,holdFailedFileInputs:true,validateCsvFile(){/* Parse after choosing the delimiter. */},
   quickDemos:{visidataMixed:{data:visidataStockRows,delimiter:'comma'},visidataFixed:{data:visidataStockControl,delimiter:'comma'}},
   isFictionalRun({data}){return csvSampleMatch(data,this.fields[0][2],visidataStockRows,visidataStockControl);},
   findings({data,delimiter}){
    const rows=records(data,dialect(delimiter),true,false,0,false,160000);
    const header=rows[0]?.cells??[],names=new Set(header);
    if(header.length<2||names.size!==header.length||header.some(x=>!x.trim()))
      throw Error('The first record must have two or more distinct nonblank header names.');
    const found=[];
    rows.slice(1).forEach(({cells,start,end},i)=>{
     if(cells.length!==header.length)return;
     if(cells.every((cell,j)=>cell===header[j]))found.push([i+2,start,end,'repeated_header']);
     else if(new Set(cells).size===header.length&&cells.every(cell=>names.has(cell)))found.push([i+2,start,end,'reordered_header']);
    });
    return {count:rows.length-1,found};
   },
   run(input){return this.runWithLocalPositions(input).text;},
   runWithLocalPositions(input){
    const {count,found}=this.findings(input);
    const text=['Records after the first header: '+count+'. Header-like records: '+found.length+'.',
     ...found.slice(0,40).map(([record,start,end,kind])=>'Record '+record+', '+(start===end?'line '+start:'lines '+start+'–'+end)+': '+kind+'.'),
     ...(found.length>40?['Showing the first 40. Download all positions as CSV.']:[])].join('\n');
    const positions=found.slice(0,100).map(([record,start,end,kind])=>({
     label:'Record '+record+' (line'+(start===end?' '+start:'s '+start+'–'+end)+') — '+(kind==='repeated_header'?'repeats header':'reorders header'),
     start,end,
    }));
    return {text,positions,summary:'',countOnly:false};
   },
   reviewCsv(input){return ['source_record,start_line,end_line,issue_code',...this.findings(input).found.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Records after the first header: 4. Header-like records: 2.\nRecord 3, line 4: repeated_header.\nRecord 5, line 6: reordered_header.'},
  {id:'csv-record-physical-line-locator',title:'CSV record physical line locator',zh:'CSV 记录与物理行定位',
   desc:'Map up to 100 CSV source records, physical lines or header-relative data positions. Open local comma, semicolon, tab or pipe-delimited files and download original line positions without cell values. Quoted newlines stay in the same record.',
   zhDesc:'一次定位最多 100 个 CSV 源记录号、物理行号或扣除表头后的数据序号。从本地打开逗号、分号、制表符或竖线分隔文件，只导出原始位置。引号内换行仍属同一记录。',
   evidence:[rfc+'#section-2',model+'#dfn-row-source-number','https://docs.python.org/3/library/csv.html#csv.csvreader.line_num','https://github.com/honua-io/honua-server/issues/10166'],
   fields:[f('data','CSV excerpt with original field quoting',lineLocatorSample,'area'),
     f('where','Lookups: record=N, line=N, data=N or nonblank-data=N','line=3','area'),
     f('delimiter','Delimiter: comma, semicolon, tab or pipe','comma'),
     f('firstOriginalLine','Original line of excerpt line 1 (optional)','')],
   decodeCsvFile(buffer){
     const b=new Uint8Array(buffer);
     const le=b[0]===255&&b[1]===254,be=b[0]===254&&b[1]===255;
     if((le&&b[2]===0&&b[3]===0)||(b[0]===0&&b[1]===0&&b[2]===254&&b[3]===255))
       throw Error('UTF-32 is not supported by the line locator.');
     try{
       const value=new TextDecoder(le?'utf-16le':be?'utf-16be':'utf-8',{fatal:true}).decode(b);
       if(value.includes('\0'))throw Error('NUL in text');
       return value;
     }catch{throw Error('Use UTF-8 or BOM-marked UTF-16 text. Check the original export format before re-saving.');}
   },
   holdFailedFileInputs:true,maxInputChars:lineLocatorChars,
   resetDependentFields:{data:['firstOriginalLine']},
   resetDependentMessage:'Original line offset cleared because the CSV changed. Enter the new excerpt start if known.',
   validateCsvFile(_key,text){
     if(text.length>lineLocatorChars)throw Error('Choose a CSV file or excerpt of at most 1,000,000 characters.');
     // Parse at Run so the user can choose the delimiter after opening the file.
   },
   eofFixture:pandasEofSample,eofFixed:pandasEofFixed,
   messageFixture:messageLocatorSample,rustFixture:rustLocatorSample,excelSeparatorFixture:lineLocatorExcelSample,
   syntaxFixture:'id,notes\n1,"Fictional\nsecond line"x\n2,ready',
   quickDemos:{
     copyEndLine:{data:copyEndSample,where:'line=5',delimiter:'comma',firstOriginalLine:''},
     goFieldCount:{data:lineLocatorSample+',extra',where:'record on line 4: wrong number of fields',delimiter:'comma',firstOriginalLine:''},
     pandasError:{data:lineLocatorSample+',extra',where:'pandas.errors.ParserError: Error tokenizing data. C error: Expected 2 fields in line 3, saw 3',delimiter:'comma',firstOriginalLine:''},
     fastOriginal:{data:blankRecordSample,where:'6',delimiter:'comma',firstOriginalLine:''},
     fastExtra:{data:blankRecordSample.replace('\n,\n','\n,,extra\n'),where:'Record 6 has 3 fields, but first record had 2 fields',delimiter:'comma',firstOriginalLine:''},
     messageRecords:{data:messageLocatorSample,where:'data=1,line=3,data=2',delimiter:'comma'},
     rustPositions:{data:rustLocatorSample,where:'data=1,line=3,data=2',delimiter:'comma'},
     rapidcsvEmptyLines:{data:rapidcsvLocatorSample,where:'data=2,nonblank-data=2,line=3',delimiter:'comma'},
     pipeDirective:{data:lineLocatorPipeSample,where:'line=1,data=1,line=4,record=3',delimiter:'excel-pipe',firstOriginalLine:''},
     excelDirective:{data:lineLocatorExcelSample,where:'line=1,record=1,line=4,line=6',delimiter:'excel-semicolon'},
     boundaryRows:{data:boundaryLocatorSample,where:'line=3,record=3,record=4,line=6',delimiter:'comma'}},
   isFictionalRun:({data})=>csvSampleMatch(data,'id,note\n1,"start\n中文"x','id,note\n1,"start\n中文"',pandasEofSample,pandasEofFixed,copyEndSample,blankRecordSample,blankRecordSample.replace('\n,\n','\n,,extra\n'),lineLocatorSample,lineLocatorSample+',extra',offsetLocatorSample,evalintOverwide,evalintValid,messageLocatorSample,rustLocatorSample,rapidcsvLocatorSample,lineLocatorExcelSample,lineLocatorPipeSample,boundaryLocatorSample,
     'id\tnotes\n006\t"Résumé\tfirst\nsecond"\n007\tReady'),
   run(input){return this.runWithLocalPositions(input).text;},
   runWithLocalPositions(input){
     const {results,summary,hasDirective,offset}=locateRecords(input);
     const text=results.map(({kind,n,record,row})=>{
       const prefix=results.length>1?kind+'='+n+' → ':'';
       if(!row)return prefix+(hasDirective&&kind==='line'&&n===1?'Physical line 1 is the Excel sep= declaration, not a CSV record.':'No matching record for that position in this excerpt.');
       const {start,end,fields}=row;
       const range=(a,b)=>a===b?'line '+a:'lines '+a+'–'+b;
       return prefix+(offset?'Excerpt record ':'Source record ')+record+': '+(offset?'original physical ':'physical ')+range(start+offset,end+offset)+
         (offset?' (excerpt '+range(start,end)+')':'')+'. Fields counted: '+fields+'.';
     }).join('\n');
     const positions=results.flatMap(({kind,n,record,row})=>row?[{
       label:offset?kind+'='+n+' → orig. '+(row.start+offset)+(row.start===row.end?'':'–'+(row.end+offset)):
         kind+'='+n+' → record '+record+' (line'+(row.start===row.end?' '+row.start:'s '+row.start+'–'+row.end)+')',
       start:row.start,end:row.end,...(kind==='line'&&row.start!==row.end?{citedLine:n-offset}:{})
     }]:[]);
     return {text:text||summary,positions,summary:text?summary:'',countOnly:!results.length};
   },
   reviewCsv(input){
     const {results,hasDirective,offset}=locateRecords(input);
     return [offset?'lookup_kind,lookup_position,excerpt_record,original_start_line,original_end_line,field_count,status':'lookup_kind,lookup_position,source_record,start_line,end_line,field_count,status',
       ...results.map(({kind,n,record,row})=>{
         const result=row?[record,row.start+offset,row.end+offset,row.fields,'matched']:
           hasDirective&&kind==='line'&&n===1?['',1,1,'','excel_separator_directive']:['','','','','out_of_range'];
         return [kind,n,...result].join(',');
       })
     ].join('\r\n')+'\r\n';
   },expected:'Source record 2: physical lines 2–3. Fields counted: 2.'},
  {id:'csv-field-source-span-locator',title:'CSV field source line and column locator',zh:'CSV 单字段源文件行列范围定位',
   desc:'Find exactly where a chosen CSV field starts and ends in the source, even if an importer points at the last physical line of a multiline record. Works with commas, semicolons and tabs.',
   zhDesc:'根据源记录号或物理行号定位一个字段的原始行列范围，区分跨行带引号值、额外列和末尾空字段。支持逗号、分号和制表符。',
   evidence:[rfc+'#section-2','https://docs.python.org/3/library/csv.html#csv.csvreader.line_num','https://github.com/CAOShurong/evalint/issues/24'],
   fields:[f('data','CSV excerpt with original separators and quotes',evalintOverwide,'area'),f('where','Lookup: line=N or record=N','line=9'),f('column','Field number within that record (1-based)','5'),f('delimiter','Field separator','semicolon')],
   fixture:evalintOverwide,repairedFixture:evalintValid,wgerExample,
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   isFictionalRun:({data})=>csvSampleMatch(data,evalintOverwide,evalintValid,wgerCsv,...quotedTabControls),
   run(input){
     const {row,record,field}=locateField(input);
     if(!row)return 'No source record matches this position.';
     const prefix='Source record '+record+': physical lines '+row.start+'–'+row.end+'; '+row.fields+' fields.';
     if(!row.span)return prefix+'\nField '+field+' is absent from this record.';
     const {fromLine,fromColumn,toLine,toColumn}=row.span;
     return prefix+'\nField '+field+': line '+fromLine+', column '+fromColumn+' → line '+toLine+', column '+toColumn+
       (fromLine===toLine&&fromColumn===toColumn?' (empty field).':'.')+'\n'+spanNote;
   },
   reviewCsv(input){
     const {row,record,field}=locateField(input),s=row?.span;
     return 'source_record,field,start_line,start_column,end_line,end_column_exclusive,status\r\n'+
       [row?record:'',field,s?.fromLine??'',s?.fromColumn??'',s?.toLine??'',s?.toColumn??'',s?'located':row?'field_absent':'record_absent'].join(',')+'\r\n';
   },
   expected:'Source record 6: physical lines 8–9; 5 fields.\nField 5: line 9, column 7 → line 9, column 12.\n'+spanNote},
  {id:'training-routine-csv-set-rep-preflight',title:'Training routine CSV sets and reps preflight',zh:'训练计划 CSV 组数与次数导入前核对',
   desc:'Check positive whole-number sets and reps before migrating a spreadsheet-based routine. For quoted multiline notes, report both the physical record lines and the precise bad field position.',
   zhDesc:'迁移表格训练计划前检查组数与次数是否为正整数；即使备注跨行，也同时报告源记录物理行与错误字段的精确行列。',
   evidence:[rfc+'#section-2','https://github.com/wger-project/wger/issues/2609','https://github.com/wger-project/wger/discussions/2617#discussioncomment-20170622'],
   fields:[f('data','Routine CSV with exact sets and reps headings',wgerCsv,'area'),f('delimiter','Field separator','comma')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose delimited text of at most 140,000 characters.');},
   isFictionalRun:({data})=>csvSampleMatch(data,wgerCsv),
   run(input){
    const {checked,skipped,issues}=routineReview(input);
    return ['Records with counts checked: '+checked+'. Empty physical records skipped: '+skipped+'. Findings: '+issues.length+'.',
      ...issues.slice(0,60).map(([data,record,start,end,name,column,a,b,c,d,code])=>'Data row '+data+' (source record '+record+', physical '+(start===end?'line '+start:'lines '+start+'–'+end)+'): '+
       (name?name+' field '+column+' at line '+a+', col '+b+' → line '+c+', col '+d+' (exclusive): ':'')+routineLabels[code]+'.'),
      ...(issues.length>60?['First 60 shown; download CSV for all findings.']:[]),
      'Checks the supplied positive-integer format only, not a wger import schema or a training recommendation.'].join('\n');
   },
   reviewCsv(input){
    return ['data_row,source_record,record_start_line,record_end_line,field_role,field_number,start_line,start_column,end_line,end_column_exclusive,issue_code',
      ...routineReview(input).issues.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   expected:'Records with counts checked: 2. Empty physical records skipped: 0. Findings: 1.\nData row 1 (source record 2, physical lines 2–3): reps field 4 at line 2, col 11 → line 2, col 15 (exclusive): count must be a positive ASCII whole number.\nChecks the supplied positive-integer format only, not a wger import schema or a training recommendation.'},
  {id:'csv-signed-amount-format-preflight',title:'Bank CSV signed amount format check',zh:'银行 CSV 单列有符号金额格式检查',
   desc:'Check one signed amount column before bank CSV import. Choose the CSV delimiter, decimal separator and maximum fractional digits. Report source lines and reason codes, not amounts or descriptions.',
   zhDesc:'银行 CSV 导入前检查单个有符号金额列。明确列分隔符、小数点或逗号与最大小数位；只输出源行号和原因，不显示金额或摘要。',
   evidence:[rfc+'#section-2','https://github.com/blakbro2k/rocketflyIII/issues/56','https://github.com/maelbel/croesus/issues/89'],
   fields:[f('data','CSV with original headers and quoting',signedAmountSample,'area'),f('column','Exact signed amount heading','amount'),
     f('delimiter','CSV field separator','comma'),f('decimal','Decimal separator','dot'),f('scale','Maximum fractional digits (0–9)','2'),f('whole','Maximum whole digits (0–38, optional)','')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   frenchSample:signedFrenchAmountSample,
   rangeSample:signedRangeSample,
   isFictionalRun:({data})=>csvSampleMatch(data,signedAmountSample,signedFrenchAmountSample,signedRangeSample),
   run(input){
     const {checked,skipped,findings}=signedAmountFormat(input);
     return ['Data records checked: '+checked+'. Empty physical records skipped: '+skipped+'. Findings: '+findings.length+'.',
       ...findings.slice(0,80).map(([r,a,b,k])=>'Record '+r+' (physical '+(a===b?'line '+a:'lines '+a+'–'+b)+'): '+amountFormatLabels[k]+'.'),
       ...(findings.length>80?['Showing the first 80 findings; the CSV includes all findings.']:[])].join('\n');
   },
   reviewCsv(input){return ['source_record,start_line,end_line,issue',...signedAmountFormat(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Data records checked: 4. Empty physical records skipped: 0. Findings: 3.\nRecord 3 (physical line 4): amount is not a decimal in the selected format.\nRecord 4 (physical line 5): amount exceeds the chosen fractional digits.\nRecord 5 (physical line 6): amount contains a nonselected separator.'},
  {id:'csv-debit-credit-column-preflight',title:'Bank CSV debit and credit column check',zh:'银行 CSV 借方贷方分列检查',
   desc:'Check separate unsigned debit and credit columns for bad amounts, two nonzero sides or no movement. Report original line numbers and sides without exposing amounts.',
   zhDesc:'检查银行 CSV 的借方和贷方无符号分列：格式无效、两列都有非零值或两列均无发生额。报告保留源行号与列别，不含金额。',
   evidence:[rfc+'#section-2','https://github.com/blakbro2k/rocketflyIII/issues/56','https://github.com/maelbel/croesus/issues/89'],
   fields:[f('data','CSV with original headers and quoting',splitAmountSample,'area'),f('debit','Exact debit column heading','debit'),f('credit','Exact credit column heading','credit'),
     f('delimiter','CSV field separator','comma'),f('decimal','Decimal separator','dot'),f('scale','Maximum fractional digits (0–9)','2')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   frenchSample:splitFrenchAmountSample,
   isFictionalRun:({data})=>csvSampleMatch(data,splitAmountSample,splitFrenchAmountSample),
   run(input){
     const {checked,skipped,findings}=splitAmountFormat(input);
     const labels={...amountFormatLabels,invalid_amount_syntax:'amount is not unsigned or does not match the selected decimal format',both_sides_nonzero:'both sides have a nonzero amount',neither_side_nonzero:'neither side has a nonzero amount'};
     return ['Data records checked: '+checked+'. Empty physical records skipped: '+skipped+'. Findings: '+findings.length+'.',
       ...findings.slice(0,80).map(([r,a,b,side,k])=>'Record '+r+' (physical '+(a===b?'line '+a:'lines '+a+'–'+b)+', '+side+'): '+labels[k]+'.'),
       ...(findings.length>80?['Showing the first 80 findings; the CSV includes all findings.']:[])].join('\n');
   },
   reviewCsv(input){return ['source_record,start_line,end_line,side,issue',...splitAmountFormat(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Data records checked: 5. Empty physical records skipped: 0. Findings: 3.\nRecord 3 (physical line 4, row): both sides have a nonzero amount.\nRecord 4 (physical line 5, row): neither side has a nonzero amount.\nRecord 6 (physical line 7, debit): amount is not unsigned or does not match the selected decimal format.'},
  {id:directionId,title:'Bank CSV amount and direction check',zh:'银行 CSV 金额与借贷方向核对',
   desc:'Use an amount column and a separate debit or credit label. Compare a direction-aware net against the raw amount total, or flag a sign that conflicts with its label. Local preview only.',
   zhDesc:'输入金额列和单独的借贷方向列：对比按方向计算与直接加总的差异，或标记有符号金额与方向冲突。只在本机预读。',
   evidence:['https://github.com/actualbudget/actual/issues/805','https://github.com/davidlambl/nestworth/issues/226',
     'https://github.com/mkshp-dev/obsidian-finance-plugin/discussions/284',rfc+'#section-2'],
   fields:[f('data','CSV with original header and quoting',directionSample,'area'),f('amount','Exact amount heading','amount'),f('direction','Exact direction heading','type'),
     f('outflow','Exact label that decreases the account balance','Debit'),f('inflow','Exact label that increases the account balance','Credit'),
     f('delimiter','CSV separator','semicolon'),f('decimal','Amount decimal mark','comma'),f('mode','How amounts are recorded','magnitude')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   quickDemos:{directionUnsigned:directionFixtureInput,directionSigned:signedDirectionInput,
     directionConflict:{...directionFixtureInput,mode:'signed'}},
   isFictionalRun:({data})=>csvSampleMatch(data,directionSample,signedDirectionInput.data),
   fixtureExpected(){
     const {checked,net,asWritten,findings,signedRows}=directionAmounts(directionFixtureInput);
     return {fixture:'fictional-direction.csv',separator:';',decimal_mark:',',logical_data_records:checked,
       direction_net_cents:net.toString(),raw_sum_cents:asWritten.toString(),raw_minus_direction_cents:(asWritten-net).toString(),
       findings:findings.length,outflow_source_ranges:signedRows.map(([record,start,end])=>({source_record:record,start_line:start,end_line:end}))};
   },
   run(input){
     const {checked,skipped,findings,net,asWritten,signedRows}=directionAmounts(input);
     return ['Rows checked: '+checked+'. Empty physical records skipped: '+skipped+'. Findings: '+findings.length+'.',
       ...(findings.length?['Net withheld until all listed issues are resolved.']:input.mode==='signed'?
         ['Signed net: '+monthShiftSigned(net)+'. No signs were reapplied.']:
         ['Net with direction labels: '+monthShiftSigned(net)+'. Raw sum without labels: '+monthShiftSigned(asWritten)+'.',
          'Raw sum minus direction net: '+monthShiftSigned(asWritten-net)+'. Unsigned outflows assigned a minus sign: '+signedRows.length+'.',
          ...signedRows.slice(0,8).map(([r,a,b])=>'Record '+r+' (physical '+(a===b?'line '+a:'lines '+a+'–'+b)+'): sign applied by outflow label.'),
          ...(signedRows.length>8?['Showing the first 8 sign applications; they are not errors.']:[])]),
       ...findings.slice(0,80).map(([r,a,b,k])=>'Record '+r+' (physical '+(a===b?'line '+a:'lines '+a+'–'+b)+'): '+directionLabels[k]+'.'),
       ...(findings.length>80?['Showing the first 80 findings; the CSV includes all findings.']:[])].join('\n');
   },
   reviewCsv(input){return ['source_record,start_line,end_line,issue',...directionAmounts(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Rows checked: 2. Empty physical records skipped: 0. Findings: 0.\nNet with direction labels: +1157.67. Raw sum without labels: +1242.33.\nRaw sum minus direction net: +84.66. Unsigned outflows assigned a minus sign: 1.\nRecord 2 (physical lines 2–3): sign applied by outflow label.'},
  {id:'csv-bank-date-order-preflight',title:'Bank CSV day and month order check',zh:'银行 CSV 日期日月顺序检查',
   desc:'Check one original CSV date column against DD/MM/YYYY, MM/DD/YYYY or ISO date order. Flag impossible dates and slash dates that are valid under both orders but change meaning. Reports source lines only.',
   zhDesc:'按选定的日/月/年、月/日/年或 ISO 格式检查 CSV 日期列。区分日历无效、只能按另一顺序解析及日月互换后仍有效的日期；只报告源文件位置。',
   evidence:[rfc+'#section-2','https://www.rfc-editor.org/rfc/rfc3339.html#section-5.6','https://github.com/maelbel/croesus/issues/89','https://github.com/OfinTech/ofinTech-Desk/issues/47'],
   fields:[f('data','CSV with original headers and quoting',bankDateSample,'area'),f('column','Exact date column heading','posted'),
     f('delimiter','CSV field separator','semicolon'),f('format','Date format','dmy')],
   monthlySample:bankDateMonthlySample,
   statementDateFixtures:{control:statementDateControl,invalid:statementDateInvalid},
   quickDemos:{
     lateAnchor:{data:lateAnchor,column:'posted',delimiter:'semicolon',format:'dmy'},
     mixedAnchors:{data:mixedAnchors,column:'posted',delimiter:'semicolon',format:'dmy'},
     statementDateControl:{data:statementDateControl,column:'Date',delimiter:'comma',format:'mdy'},
     statementDateInvalid:{data:statementDateInvalid,column:'Date',delimiter:'comma',format:'mdy'}},
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   isFictionalRun:({data})=>csvSampleMatch(data,bankDateSample,bankDateMonthlySample,statementDateControl,statementDateInvalid,bankDateRejectSample,lateAnchor,mixedAnchors),
   run(input){
     const {checked,skipped,warnings,findings,evidence,first}=bankDateReview(input);
     const clues=[first.dmy&&'DD/MM only: '+first.dmy,first.mdy&&'MM/DD only: '+first.mdy].filter(Boolean);
     return ['Data records checked: '+checked+'. Empty physical records skipped: '+skipped+'. Errors: '+(findings.length-warnings)+'. Ambiguity warnings: '+warnings+'.',
       ...findings.slice(0,80).map(([r,a,b,level,k])=>'Record '+r+' (physical '+(a===b?'line '+a:'lines '+a+'–'+b)+', '+level+'): '+bankDateLabels[k]+'.'),
       ...(findings.length>80?['Showing the first 80 findings; the CSV includes all findings.']:[]),...bankDateEvidenceSummary(evidence,input.format??'dmy'),...(clues.length?['First supporting physical lines — '+clues.join('; ')+'.']:[])].join('\n');
   },
   detailCsv(input){return ['source_record,start_line,end_line,slash_date_evidence',...bankDateReview(input).positions.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   reviewCsv(input){return ['source_record,start_line,end_line,level,issue',...bankDateReview(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Data records checked: 6. Empty physical records skipped: 0. Errors: 3. Ambiguity warnings: 1.\nRecord 3 (physical line 4, warning): valid in both slash orders, with different dates.\nRecord 4 (physical line 5, error): invalid in this order; only the opposite slash order is valid.\nRecord 5 (physical line 6, error): not a valid calendar date.\nRecord 6 (physical line 7, error): date does not match the selected text format.\nSlash-date evidence: DD/MM only 1; MM/DD only 1; meaning changes if swapped 1; same either way 1.\nThe evidence conflicts across rows; no single slash order fits every valid slash date. Confirm the source before importing.\nFirst supporting physical lines — DD/MM only: lines 2–3; MM/DD only: line 5.'},
  {id:bankMonthShiftId,title:'Bank CSV monthly totals under both date orders',zh:'银行 CSV 日月互换月度影响核对',
   desc:'Compare monthly row counts and net amounts for the same slash-date CSV under day-first and month-first. If a row cannot be evaluated in both, stop instead of showing partial totals.',
   zhDesc:'并排核对同一份斜线日期 CSV 在日优先和月优先下的月度笔数与净额；任一笔无法按两种顺序比较就停止汇总。',
   evidence:['https://github.com/issaczerubbabela/L-Edgar/issues/121','https://github.com/OfinTech/ofinTech-Desk/issues/47','https://www.rfc-editor.org/rfc/rfc3339.html#section-5.6',rfc+'#section-2'],
   fields:[f('data','CSV with slash dates and signed amounts',bankDateMonthlySample,'area'),f('dateColumn','Exact posting date heading','posted'),f('amountColumn','Exact signed amount heading','amount'),f('delimiter','CSV field separator','semicolon'),f('decimal','Amount decimal mark','dot')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   quickDemos:monthTrials,
   isFictionalRun:({data})=>csvSampleMatch(data,bankDateMonthlySample,...Object.values(monthTrials).map(x=>x.data)),
   run(input){
     const {groups,findings,checked,excluded,skipped,moved,net}=readMonthlyShift(input);
     const header='Records checked: '+checked+'; physically empty records skipped: '+skipped+'.';
     if(excluded)return [header,'Monthly comparison withheld: '+excluded+' record(s) cannot be included in both interpretations. No partial totals shown.',
       ...findings.slice(0,80).map(([record,start,end,issue])=>'Record '+record+' (physical '+(start===end?'line '+start:'lines '+start+'–'+end)+'): '+monthShiftLabels[issue]+'.'),
       ...(findings.length>80?['Showing the first 80 findings; the CSV includes all findings.']:[])].join('\n');
     const sorted=[...groups].sort(([a],[b])=>a.localeCompare(b));
     const changed=sorted.filter(([,g])=>g.count[0]!==g.count[1]||g.net[0]!==g.net[1]).length;
     const hidden=sorted.filter(([,g])=>g.out&&g.count[0]===g.count[1]&&g.net[0]===g.net[1]);
     return [header,'Rows that change month: '+moved+'; months with a different count or net: '+changed+'.',
       'Both grand totals: '+monthShiftSigned(net)+'.',
       ...(hidden.length?['Same count and net, different rows: '+hidden.length+' month(s). Switching from day-first to month-first:',
         ...hidden.slice(0,20).map(([month,g])=>month+': '+g.out+' out, '+g.out+' in. Outgoing physical lines: '+g.lines.join(', ')+(g.out>5?' (first 5).':'.')),
         ...(hidden.length>20?['Showing the first 20 affected months.']:[])]:[]),
       ...sorted.slice(0,120).map(([month,{count,net}])=>month+': day-first '+count[0]+' row(s), '+monthShiftSigned(net[0])+'; month-first '+count[1]+' row(s), '+monthShiftSigned(net[1])+'.'),
       ...(sorted.length>120?['Showing the earliest 120 months. Summary counts and grand totals include all months.']:[]),
       'This is a comparison, not a determination of the correct date order.'].join('\n');
   },
   reviewCsv(input){return ['source_record,start_line,end_line,issue',...readMonthlyShift(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Records checked: 2; physically empty records skipped: 0.\nRows that change month: 2; months with a different count or net: 3.\nBoth grand totals: +655.00.\n2026-04: day-first 0 row(s), 0.00; month-first 1 row(s), +780.00.\n2026-06: day-first 0 row(s), 0.00; month-first 1 row(s), -125.00.\n2026-10: day-first 2 row(s), +655.00; month-first 0 row(s), 0.00.\nThis is a comparison, not a determination of the correct date order.'},
  {id:bankCutoffId,title:'Bank CSV transaction vs posted date cutoff',zh:'银行 CSV 交易日与入账日跨期核对',
   desc:'Compare one inclusive reporting period using two explicit date columns. Find source rows included by only one date even when the net totals still agree.',
   zhDesc:'对同一份银行 CSV 按两列明确日期核对同一期间，找出只按其中一列计入的原始行，即使两个净额相同。',
   evidence:['https://github.com/we-promise/sure/issues/3912','https://github.com/BOLT-IF/bolt-club-hq/issues/195','https://github.com/feliperun/phai/issues/133','https://www.rfc-editor.org/rfc/rfc3339.html#section-5.6'],
   fields:[f('data','Bank CSV with both dates and a signed amount',bankCutoffSample,'area'),f('transactionColumn','Exact transaction date heading','purchase_date'),
     f('postedColumn','Exact posted date heading','posted_date'),f('amountColumn','Exact signed amount heading','amount'),f('startDate','Inclusive period start (YYYY-MM-DD)','2026-12-01'),
     f('endDate','Inclusive period end (YYYY-MM-DD)','2026-12-31'),f('delimiter','CSV field separator','comma'),f('decimal','Amount decimal mark','dot')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   isFictionalRun:({data})=>[bankCutoffSample,refundCutoffSample].some(sample=>csvSampleMatch(data,sample)),
   run(input){
     const {checked,skipped,blocked,findings,groups}=bankCutoff(input);
     const summary='Records checked: '+checked+'; physically empty records skipped: '+skipped+'.';
     const lines=findings.filter(row=>!blocked||!['transaction_only','posted_only'].includes(row[3]));
     const listed=lines.slice(0,80).map(([r,a,b,issue])=>'Record '+r+' (physical '+(a===b?'line '+a:'lines '+a+'–'+b)+'): '+bankCutoffLabels[issue]+'.');
     const limit=lines.length>80?['Showing the first 80 findings; the CSV includes all findings.']:[];
     if(blocked)return [summary,'Period comparison withheld: '+blocked+' record(s) could not be checked under both date columns. No partial totals shown.',...listed,...limit].join('\n');
     const [both,t,p,neither]=['both','transaction_only','posted_only','neither'].map(key=>groups[key]);
     const group=(label,{rows,net})=>label+': '+rows+' row(s), '+monthShiftSigned(net)+'.';
     return [summary,
       group('In period by transaction date',{rows:both.rows+t.rows,net:both.net+t.net}),
       group('In period by posted date',{rows:both.rows+p.rows,net:both.net+p.net}),
       'Net difference (posted minus transaction): '+monthShiftSigned(p.net-t.net)+'.',
       group('In both',both),group('Transaction date only',t),group('Posted date only',p),group('Outside both',neither),
       ...listed,...limit,'This checks only the supplied rows and does not determine which date your report should use.'].join('\n');
   },
   reviewCsv(input){
     const {blocked,findings}=bankCutoff(input);
     return ['source_record,start_line,end_line,issue',...findings.filter(row=>!blocked||!['transaction_only','posted_only'].includes(row[3])).map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   expected:'Records checked: 4; physically empty records skipped: 0.\nIn period by transaction date: 3 row(s), -40.00.\nIn period by posted date: 1 row(s), -40.00.\nNet difference (posted minus transaction): 0.00.\nIn both: 1 row(s), -40.00.\nTransaction date only: 2 row(s), 0.00.\nPosted date only: 0 row(s), 0.00.\nOutside both: 1 row(s), -20.00.\nRecord 3 (physical line 3): in period by transaction date only.\nRecord 4 (physical line 4): in period by transaction date only.\nThis checks only the supplied rows and does not determine which date your report should use.'},
  {id:bankIdOverlapId,title:'Bank CSV transaction ID overlap check',zh:'银行 CSV 跨文件交易 ID 查重',
   desc:'Compare exact transaction IDs in two CSV exports for one account. Find cross-file overlap and repeats within either file without sharing the IDs or removing rows.',
   zhDesc:'对比同一账户两份银行 CSV 的原始交易 ID，区分跨文件重叠和文件内重复。报告只保留行号，不上传文件、不去重。',
   evidence:['https://actualbudget.org/docs/transactions/importing/#avoiding-duplicate-transactions','https://github.com/actualbudget/actual/issues/4280','https://github.com/wealthfolio/wealthfolio/issues/1604','https://github.com/alyf-de/banking/issues/472','https://github.com/andrelopes-code/equori/issues/24',rfc+'#section-2'],
   fields:[f('prior','Prior export CSV',bankIdPriorSample,'area'),f('priorId','Exact ID heading in the prior export','ref'),
     f('priorField','Optional comparison heading in prior export',''),f('incoming','Incoming export CSV',bankIdNewSample,'area'),
     f('incomingId','Exact ID heading in the incoming export','transaction_id'),f('incomingField','Optional comparison heading in incoming export',''),f('delimiter','CSV separator for both exports','comma')],
   quickDemos:{swapCounts:{prior:countPrior,incoming:countIncoming},
     checkAmounts:{prior:bankIdPriorComparison,incoming:bankIdNewComparison,priorField:'amount',incomingField:'posted_amount'}},
   compareSamples:{prior:bankIdPriorComparison,incoming:bankIdNewComparison},
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   examplePeerFields:['prior','incoming'],clearExamplePeersOnCsv:true,
   isFictionalField:(key,text)=>csvSampleMatch(text,...(key==='prior'?[bankIdPriorSample,bankIdPriorComparison,countPrior]:[bankIdNewSample,bankIdNewComparison,countIncoming])),
   clearExamplePeersWhen:(key,text)=>['prior','incoming'].includes(key)&&!csvSampleMatch(text,...(key==='prior'?[bankIdPriorSample,bankIdPriorComparison,countPrior]:[bankIdNewSample,bankIdNewComparison,countIncoming])),
   isFictionalRun:({prior,incoming})=>csvSampleMatch(prior,bankIdPriorSample,bankIdPriorComparison,countPrior)&&csvSampleMatch(incoming,bankIdNewSample,bankIdNewComparison,countIncoming),
   run(input){
     const {imbalances,checked,usable,overlap,repeatedPrior,repeatedIncoming,findings,fieldReview}=bankIdOverlap(input);
     const coverage=bankIdCoverage(findings), comparable=usable.prior>0&&usable.incoming>0;
     return ['Prior usable IDs: '+usable.prior+' of '+checked.prior+' rows; incoming usable IDs: '+usable.incoming+' of '+checked.incoming+' rows.',
       'Distinct IDs in both files: '+(comparable?overlap:'not evaluated')+'; repeated within prior: '+repeatedPrior+'; repeated within incoming: '+repeatedIncoming+'.',
       ...(imbalances.length?['Shared ID groups with different row counts: '+imbalances.length+'. Compare occurrences before pairing rows.',
         ...imbalances.slice(0,25).map(([n,a,b])=>'Group '+n+': prior '+a+', incoming '+b+'.'),
         ...(imbalances.length>25?['First 25 shown. Count each group by file in the findings CSV for all occurrences.']:[])]:[]),
       ...(fieldReview?['Selected field for shared IDs: same text '+fieldReview.same+'; different text '+fieldReview.different+'; blank on at least one side '+fieldReview.blank+'; skipped due to repeated ID '+fieldReview.repeated+'.']:[]),
       ...coverage,
       ...(!comparable?['Cross-file comparison unavailable: both files need at least one usable ID. Repeats on the usable side are still shown.']:
         coverage.length?['Some rows could not be compared; no overlap is not proof of no duplicate transactions.']:[]),
       ...findings.slice(0,80).map(([side,record,start,end,group,issue])=>side+' record '+record+' (physical '+(start===end?'line '+start:'lines '+start+'–'+end)+'): '+bankIdFindingLabels[issue]+(group?' (group '+group+')':'')+'.'),
       ...(findings.length>80?['Showing the first 80 findings; the CSV includes all findings.']:[])].join('\n');
   },
   reviewCsv(input){return ['file,source_record,start_line,end_line,group,issue',...bankIdOverlap(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Prior usable IDs: 3 of 3 rows; incoming usable IDs: 3 of 4 rows.\nDistinct IDs in both files: 1; repeated within prior: 0; repeated within incoming: 1.\nIncoming exclusions: missing ID 1.\nSome rows could not be compared; no overlap is not proof of no duplicate transactions.\nprior record 2 (physical lines 2–3): same ID in both files (group 1).\nincoming record 2 (physical line 2): same ID in both files (group 1).\nincoming record 3 (physical line 3): ID repeated within this file (group 2).\nincoming record 4 (physical line 4): ID repeated within this file (group 2).\nincoming record 5 (physical line 5): missing ID.'},
  {id:bankMultiplicityId,title:'Bank CSV identical payment count review',zh:'银行 CSV 相同付款记录出现次数核对',
   desc:'Compare two exports by posting date, signed amount and memo. Spot groups with fewer or more occurrences even when the total row count agrees, without pairing or deleting transactions.',
   zhDesc:'按入账日期、带符号金额和备注核对两份导出中各组记录的出现次数。即使总行数相同也能发现组内增减，不自动配对或删行。',
   evidence:['https://github.com/wealthfolio/wealthfolio/issues/1035','https://github.com/actualbudget/actual/issues/8464','https://github.com/portfolio-performance/portfolio/issues/6301','https://github.com/blakbro2k/rocketflyIII/issues/56',rfc+'#section-2'],
   fields:[f('before','Before export CSV',bankMultiplicityBefore,'area'),f('after','After export CSV',bankMultiplicityAfter,'area'),
     f('dateColumn','Exact posting date heading in the before export','posted'),f('amountColumn','Exact amount heading in the before export','amount'),
     f('memoColumn','Exact memo heading in the before export','memo'),f('delimiter','Before CSV separator','comma'),f('decimal','Before amount decimal mark','dot'),
     f('afterDateColumn','After posting date heading (blank uses before)',''),f('afterAmountColumn','After amount heading (blank uses before)',''),
     f('afterMemoColumn','After memo heading (blank uses before)',''),f('afterDelimiter','After CSV separator','same'),f('afterDecimal','After amount decimal mark','same'),
     f('beforeDebitColumn','Before debit heading',''),f('beforeCreditColumn','Before credit heading',''),
     f('afterDebitColumn','After debit heading',''),f('afterCreditColumn','After credit heading','')],
   mappedAfterSample:bankMultiplicityAfterMapped,
   spellingOnlySample:bankMultiplicitySpellingOnly,
   quickDemos:{unicode:{before:bankUnicodeSource,after:bankUnicodeReadback,dateColumn:'Date',amountColumn:'Amount',memoColumn:'Description'},
     unicodeReordered:{before:bankUnicodeSource,after:bankUnicodeReordered,dateColumn:'Date',amountColumn:'Amount',memoColumn:'Description'},
     spellingMix:{before:bankSpellingMixBefore,after:bankSpellingMixAfter}},
   splitAfterSample:bankMultiplicityAfterSplit,
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   examplePeerFields:['before','after'],clearExamplePeersOnCsv:true,
   isFictionalField:bankMultiplicityExampleField,
   clearExamplePeersWhen:(key,text)=>['before','after'].includes(key)&&!bankMultiplicityExampleField(key,text),
   isFictionalRun:({before,after})=>bankMultiplicityExampleField('before',before)&&bankMultiplicityExampleField('after',after),
   run(input){
     const {rows,bad,findings,lower,higher,equalRepeated,spellingDifferences,spellingOnly}=bankMultiplicity(input);
     const summary='Rows checked: before '+rows.before+'; after '+rows.after+'.';
     const lines=findings.slice(0,80).map(([side,r,a,b,group,n,m,issue])=>side+' record '+r+' (physical '+(a===b?'line '+a:'lines '+a+'–'+b)+'): '+multiplicityLabels[issue]+(group?' (group '+group+', '+n+' before, '+m+' after)':'')+'.');
     const limit=findings.length>80?['Showing the first 80 source positions; the CSV includes all findings.']:[];
     if(bad.before||bad.after)return [summary,'Group comparison withheld: invalid rows before '+bad.before+'; after '+bad.after+'. No partial group counts shown.',...lines,...limit].join('\n');
     return [summary,'Groups with fewer occurrences after: '+lower+'; more after: '+higher+'; repeated with equal counts: '+equalRepeated+'.',
       ...(spellingDifferences?['Shared groups with different amount spellings: '+spellingDifferences+
         '; of these, unchanged occurrence counts: '+spellingOnly+'. Spellings are not additional findings.']:[]),
       ...(rows.before===0||rows.after===0?['One export has a header only; confirm it is genuinely empty, not filtered.']:[]),
       ...lines,...limit,'This compares group counts, not individual transaction identity. Do not delete or re-import a row based on the comparison alone.'].join('\n');
   },
   reviewCsv(input){return ['file,source_record,start_line,end_line,group,before_count,after_count,issue',...bankMultiplicity(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Rows checked: before 3; after 3.\nGroups with fewer occurrences after: 1; more after: 1; repeated with equal counts: 0.\nShared groups with different amount spellings: 2; of these, unchanged occurrence counts: 0. Spellings are not additional findings.\nbefore record 2 (physical lines 2–3): group has fewer occurrences after (group 1, 2 before, 1 after).\nbefore record 3 (physical lines 4–5): group has fewer occurrences after (group 1, 2 before, 1 after).\nbefore record 4 (physical line 6): group has more occurrences after (group 2, 1 before, 2 after).\nafter record 2 (physical lines 2–3): group has fewer occurrences after (group 1, 2 before, 1 after).\nafter record 3 (physical line 4): group has more occurrences after (group 2, 1 before, 2 after).\nafter record 4 (physical line 5): group has more occurrences after (group 2, 1 before, 2 after).\nThis compares group counts, not individual transaction identity. Do not delete or re-import a row based on the comparison alone.'},
  {id:'csv-blank-record-count-review',title:'CSV blank record count review',zh:'CSV 空行与空记录计数核对',
   desc:'Explain a CSV row-count difference. Separate blank physical lines, empty fields, and spaces or tabs inside fields. Compare explicit count policies and keep quoted newlines together.',
   zhDesc:'排查 CSV 导入前后行数差异：区分空白物理行、全空字段记录与仅空格或制表符的字段。比较不同计数规则，保留引号内换行。',
   evidence:[rfc+'#section-2','https://pandas.pydata.org/docs/reference/api/pandas.read_csv.html','https://www.papaparse.com/docs#config'],
   fields:[f('data','Original CSV or TSV excerpt',blankRecordSample,'area'),
     f('delimiter','CSV separator','comma'),f('header','Exclude the first logical record as a header','yes'),
     f('sourceTotal','Source data records (optional)','')],
   maxInputChars:1000000,holdFailedFileInputs:true,failedFileLabels:{data:'CSV'},
   validateCsvFile(_key,text){if(text.length>1000000)throw Error('Choose a CSV of at most 1,000,000 characters.');},
   quickDemos:{blankHeader:{data:blankHeaderSample,delimiter:'comma',header:'yes'},
     shortExport:{data:shortExport,delimiter:'comma',header:'yes',sourceTotal:'3'},
     fullExport:{data:fullExport,delimiter:'comma',header:'yes',sourceTotal:'3'}},
   isFictionalRun:({data})=>csvSampleMatch(data,blankRecordSample,blankHeaderSample,shortExport,fullExport),
   run(input){
     const {count,counts:[blank,empty,space],findings,notes}=blankRecordAudit(input);
     const labels=['blank physical line','all fields empty','only spaces or tabs in fields'];
     return [...compareSourceCount(input.sourceTotal,count),'Data records kept without dropping any: '+count+'.',
       'If dropping only blank physical lines: '+(count-blank)+'.',
       'If also dropping all-empty field records: '+(count-blank-empty)+'.',
       'If also dropping space-or-tab-only records: '+(count-blank-empty-space)+'.',...notes,
       'Records to review: '+findings.length+'.',
       ...findings.slice(0,80).map(([i,start,end,,code])=>'Record '+i+' (physical '+(start===end?'line '+start:'lines '+start+'–'+end)+'): '+(code==='blank_header'?'blank line excluded as header':labels[blankTypes.indexOf(code)])+'.'),
       ...(findings.length>80?['First 80 shown; download the positions CSV for the rest.']:[])].join('\n');
   },
   reviewCsv(input){return ['source_record,start_line,end_line,field_count,issue',...blankRecordAudit(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Data records kept without dropping any: 6.\nIf dropping only blank physical lines: 5.\nIf also dropping all-empty field records: 3.\nIf also dropping space-or-tab-only records: 2.\nRecords to review: 4.\nRecord 3 (physical line 5): blank physical line.\nRecord 4 (physical line 6): all fields empty.\nRecord 5 (physical line 7): all fields empty.\nRecord 6 (physical line 8): only spaces or tabs in fields.'},
  {id:'pandas-csv-na-marker-review',title:'pandas CSV NA marker check',zh:'pandas CSV 缺失值标记核对',
   desc:'Find where valid CSV codes such as NA or NULL would match pandas 2.3.3 default missing-value markers. Compare one column with an exact list you approve. No upload or value export.',
   zhDesc:'定位 CSV 指定列中被 pandas 2.3.3 默认规则当作缺失值的 NA、NULL 等代码，并与自定标记表比较。不上传文件、不导出原值。',
   evidence:['https://github.com/pandas-dev/pandas/issues/15669','https://pandas.pydata.org/docs/reference/api/pandas.read_csv.html','https://github.com/pandas-dev/pandas/blob/v2.3.3/pandas/_libs/parsers.pyx'],
   fields:[f('data','Original CSV or TSV excerpt with a header',naMarkerSample,'area'),f('delimiter','CSV separator','comma'),
     f('column','Column position, starting at 1','2'),f('markers','Explicit missing markers as a JSON array','["","missing"]')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   isFictionalRun:({data})=>String(data??'').replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'')===naMarkerSample,
   run(input){
     const r=pandasMarkerAudit(input);
     const labels={both_lists:'both lists',pandas_default_only:'pandas default only',explicit_list_only:'explicit list only'};
     return ['Data records checked: '+r.rows+'; literal blank records skipped: '+r.skipped+'.',
       'Default marker matches: '+r.defaults+'; explicit marker matches: '+r.explicit+'.',
       'Records where the two lists disagree: '+r.changed+'.',
       ...r.findings.slice(0,80).map(([i,start,end,,code])=>'Record '+i+' (physical '+(start===end?'line '+start:'lines '+start+'–'+end)+'): '+labels[code]+'.'),
       ...(r.findings.length>80?['First 80 shown; download the CSV for all matches.']:[])].join('\n');
   },
   reviewCsv(input){return ['source_record,start_line,end_line,column,match',...pandasMarkerAudit(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Data records checked: 7; literal blank records skipped: 0.\nDefault marker matches: 4; explicit marker matches: 2.\nRecords where the two lists disagree: 4.\nRecord 2 (physical line 2): pandas default only.\nRecord 3 (physical line 3): pandas default only.\nRecord 4 (physical line 4): pandas default only.\nRecord 5 (physical line 5): both lists.\nRecord 6 (physical line 6): explicit list only.'},
  {id:mergeNullId,title:'pandas merge null-key row preview',zh:'pandas 合并缺失键增行预览',
   desc:'Count the null-key portion of a pandas merge for two CSV imports, even when key headings or missing-value rules differ. Export positions, not values.',
   zhDesc:'预估 pandas 合并两份 CSV 时缺失键会贡献多少行，支持不同列名及缺失规则；只导出原始行号，不含数据值。',
   evidence:['https://pandas.pydata.org/docs/reference/api/pandas.merge.html','https://pandas.pydata.org/docs/reference/api/pandas.read_csv.html','https://github.com/pandas-dev/pandas/issues/15669'],
   fields:[f('left','Left comma CSV',mergeNullDemo.left,'area'),f('right','Right comma CSV',mergeNullDemo.right,'area'),
    f('key','Exact left key heading (also used on the right by default)','key'),
    f('markers','Left missing markers: default or a JSON list, e.g. [""]','default'),
    f('rightKey','Exact right key heading (optional)',''),
    f('rightMarkers','Right missing markers (optional)','')],
   validateCsvFile(_key,text){records(text,',',true);},
   discardPriorOnFile:true,
   clearExamplePeersOnCsv:true,
   examplePeerFields:['left','right'],
   rightHeadingExample:mergeNullRightAlt,quickDemos:mergeCases,
   clearExamplePeersWhen:(key,value)=>Object.hasOwn(mergeNullDemo,key)&&!mergeNullFictional(key,value),
   isFictionalField:mergeNullFictional,
   isFictionalRun:({left,right})=>mergeNullFictional('left',left)||mergeNullFictional('right',right),
   run(input){
    const {a,b,pairs,leftCount,rightCount,outerCount}=mergeNullReview(input);
    return ['Left data records: '+a.count+'; missing keys: '+a.found.length+'.',
     'Right data records: '+b.count+'; missing keys: '+b.found.length+'.',
     'Matched null-key pairs: '+pairs+'.',
     'Null-key output rows only — inner: '+pairs+'; left: '+leftCount+'; right: '+rightCount+'; outer: '+outerCount+'.',
     'Null-key rows only (pandas 3+) — left_anti: '+(b.found.length?0:a.found.length)+'; right_anti: '+(a.found.length?0:b.found.length)+'.',
     'This does not count non-null matches or predict the total merge size.'].join('\n');
   },
   reviewCsv(input){
    const {a,b}=mergeNullReview(input);
    return ['side,start_line,end_line,issue',...a.found.map(row=>['left',...row,'missing_key'].join(',')),
      ...b.found.map(row=>['right',...row,'missing_key'].join(','))].join('\r\n')+'\r\n';
   },
   expected:'Left data records: 3; missing keys: 2.\nRight data records: 3; missing keys: 2.\nMatched null-key pairs: 4.\nNull-key output rows only — inner: 4; left: 4; right: 4; outer: 4.\nNull-key rows only (pandas 3+) — left_anti: 0; right_anti: 0.\nThis does not count non-null matches or predict the total merge size.'},
  {id:payoutScopeId,title:'Stripe payout report scope check',zh:'Stripe 自动打款明细范围核对',
   desc:'Before adding Stripe payout amounts, check an itemized CSV for one automatic payout ID and currency. Find missing assignment and repeated balance transaction IDs. No upload or bank access.',
   zhDesc:'在加总 Stripe 打款金额前，按指定自动打款 ID 和币种核对明细 CSV；识别未分配记录与重复余额交易。不上传、不连接银行。',
   evidence:['https://docs.stripe.com/reports/payout-reconciliation','https://docs.stripe.com/api/balance_transactions/list','https://github.com/AaronBuxbaum/diveday/issues/2463','https://github.com/mfx1590/Commerce-Platform/issues/549'],
   fields:[f('report','Stripe itemized report CSV, with original header',payoutScopeSample,'area'),
     f('payout','Exact automatic payout ID','po_KitDemo'),f('currency','Settlement currency','usd')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a CSV excerpt of at most 140,000 characters.');},
   quickDemos:{
     payoutAbsent:{report:payoutSingle,payout:'po_ExampleB',currency:'USD'},
     payoutPresent:{report:payoutSingle,payout:'po_ExampleA',currency:'USD'}
   },
   cleanPayoutSample:payoutCleanSample,
   channelPayoutSample:payoutChannelSample,
   isFictionalRun:({report})=>[payoutScopeSample,payoutCleanSample,payoutChannelSample,payoutSingle].includes(String(report??'').replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'')),
   privatePayoutTsv,
   run(input){
     const r=payoutScope(input);
     const messages={no_automatic_assignment:'no automatic payout ID',invalid_payout_id:'payout ID format cannot be checked',
       missing_or_invalid_transaction_id:'balance transaction ID missing or invalid',
       transaction_id_repeated_in_report:'balance transaction ID repeats in this report',
       missing_or_invalid_currency:'settlement currency code missing or malformed',
       different_settlement_currency:'settlement currency differs from the expected currency'};
     return ['Rows assigned to the requested payout: '+r.target+'; passing scope checks: '+r.clean+'.',
       'Other payout rows excluded: '+r.other+'; assignment unknown: '+r.unknown+'.',
       ...(!r.target?['No rows were verified for this payout. Check the report type and capture scope.']:[]),
       'This checks supplied file scope, not payout completeness, amount or bank receipt.',
       ...r.findings.slice(0,80).map(([start,end,code])=>'Physical '+(start===end?'line '+start:'lines '+start+'–'+end)+': '+messages[code]+'.'),
       ...(r.findings.length>80?['First 80 shown; download the findings CSV for all positions.']:[])].join('\n');
   },
   reviewCsv(input){
     const {target,findings}=payoutScope(input);
     // Missing membership is a report-level finding, not a fault on an excluded row.
     return ['start_line,end_line,issue',...(!target?[',,no_rows_for_requested_payout']:[]),
       ...findings.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   expected:'Rows assigned to the requested payout: 3; passing scope checks: 1.\nOther payout rows excluded: 2; assignment unknown: 1.\nThis checks supplied file scope, not payout completeness, amount or bank receipt.\nPhysical line 4: settlement currency differs from the expected currency.\nPhysical line 5: no automatic payout ID.\nPhysical line 6: balance transaction ID repeats in this report.'},
  {id:'csvw-positional-header-title-review',title:'CSVW positional header title review',zh:'CSVW 表头位置与标题核对',
   desc:'Open a local CSV or TSV header, or paste a JSON header array. Compare exact title aliases by column position and download findings without column names. Not a full CSVW metadata validator.',
   zhDesc:'在本地打开 CSV 或 TSV 首条记录，也可粘贴 JSON 表头数组。按列序精确核对标题别名，下载不含列名的报告；不验证完整 CSVW 元数据。',
   evidence:[meta+'#schema-compatibility',model+'#dfn-header-row',rfc+'#section-2'],
   fields:[f('observed','Observed header as a JSON string array','["order_id","units","item"]','area'),
     f('aliases','Accepted titles per column; each entry is a string or alias array','[["id","order_id"],"item","units"]','area'),
     f('delimiter','Separator for local file import','comma')],
   holdFailedFileInputs:true,
   exampleIgnoreFields:['delimiter'],
   async readCsvHeader(file,{delimiter='comma'}={}){
     const separator=dialect(delimiter),bytes=new Uint8Array(await file.slice(0,65536).arrayBuffer());
     const header=headerPrefix(bytes,file.size>bytes.length);
     if(header.includes('\0'))throw Error('Use a UTF-8 text header without NUL.');
     const row=records(header,separator,true,true)[0];
     if(!row||row.blankLine||row.fields>500)throw Error('Supply a nonblank first record with at most 500 columns.');
     return JSON.stringify(row.cells);
   },
   run(input){
     const {a,b,bad}=csvwHeaderFindings(input);
     return ['Observed columns: '+a.length+'; expected positions: '+b.length+'; findings: '+bad.length+'.',
       ...bad.map(([position,code])=>'Column '+position+': '+(code==='extra_column'?'unexpected supplied title '+asString(a[position-1])+'.':
         code==='missing_column'?'supplied header has no column here.':'observed '+asString(a[position-1])+' is not an accepted title here.'))].join('\n');
   },
   reviewCsv(input){return ['column,issue',...csvwHeaderFindings(input).bad.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Observed columns: 3; expected positions: 3; findings: 2.\nColumn 2: observed "units" is not an accepted title here.\nColumn 3: observed "item" is not an accepted title here.'},
  {id:'csvw-string-null-default-preview',title:'CSVW string null and default preview',zh:'CSVW 字符串空值与默认值核对',
   desc:'Preview null, default and required for one already parsed scalar string cell. Exact markers only; spaces are preserved and the default applies to an empty string, not to arbitrary null markers.',
   zhDesc:'预览已解析标量字符串的 null、default 和 required。保留空格，默认值用于空串，不会替换任意 null 标记。',
   evidence:[model+'#parsing-cells'],
   fields:[f('value','One parsed cell as a JSON string, including quotes','""'),f('meta','Scalar metadata JSON','{"null":["","NA"],"default":"pending","required":true}')],
   run({value,meta}){
     const s=json(value,'cell'),o=stringColumn(meta);
     if(!str(s)||'separator'in o)throw Error('Use a JSON string cell and scalar metadata without separator.');
     const picked=s===''?o.fallback:s,v=o.marker.has(picked)?null:picked;
     return (s===''?'Empty cell uses default string '+asString(picked)+'.':'Nonempty input is compared exactly to null markers.')+'\nSemantic value: '+asString(v)+'.\n'+
       (v===null&&o.required?'Required finding: null is not allowed.':'No required-cell finding.');
   },expected:'Empty cell uses default string "pending".\nSemantic value: "pending".\nNo required-cell finding.'},
  {id:'csvw-string-list-separator-preview',title:'CSVW string list separator preview',zh:'CSVW 单元格多值分隔核对',
   desc:'Preview a string-list cell with a column separator, per-item defaults and exact null markers. This separator splits an already parsed cell, not the CSV file itself.',
   zhDesc:'按列 separator、每项默认值与精确 null 标记预览字符串列表。只切已经解析的单元格，不是 CSV 文件分隔符。',
   evidence:[model+'#parsing-cells',model+'#dfn-column-separator'],
   fields:[f('value','One parsed cell as a JSON string','"cream||NA|blue"'),f('meta','List metadata JSON','{"separator":"|","null":["","NA"],"default":"unknown","required":true}')],
   quickDemos:markerTrials,
   isFictionalRun:({value,meta})=>Object.values(markerTrials).some(x=>value===x.value&&meta===x.meta),
   run({value,meta}){
     const s=json(value,'cell'),o=stringColumn(meta);
     if(!str(s)||!str(o.separator)||[...o.separator].length!==1||/[\r\n]/.test(o.separator))throw Error('Use a JSON string cell and a one-character separator other than newline.');
     const p=s===''?o.fallback:s;
     const a=p===''?[]:o.marker.has(p)?null:p.split(o.separator).map(x=>{
       const y=x===''?o.fallback:x;return o.marker.has(y)?null:y;
     });
     return 'Semantic value: '+asString(a)+'.\n'+(a===null?'Whole-cell null marker matched.':a.length+' list item(s), '+a.filter(x=>x===null).length+' null item(s).')+
       (Array.isArray(a)&&!a.length&&o.required?'\nRequired finding: the list is empty.':'')+markerWhitespace(a);
   },expected:'Semantic value: ["cream","unknown",null,"blue"].\n4 list item(s), 1 null item(s).'},
  {id:'csvw-composite-primary-key-duplicates',title:'CSVW composite primary key duplicate review',zh:'CSVW 复合主键重复核对',
   desc:'Find duplicate composite keys in pasted CSV or prepared JSON tuples. Preserve leading zeros and get source positions without repeating submitted keys.',
   zhDesc:'直接粘贴 CSV 或 JSON 键数组，按原始文本核对复合键，保留前导零。报告只列位置，不重复展示键值。',
   evidence:[model+'#validating-tables',meta+'#schema-primaryKey'],
   fields:[f('format','Input format','json'),f('width','Key width (JSON only)','2'),f('columns','Key column headings, one per line (CSV/TSV only)','','area'),f('rows','Paste CSV/TSV with the header, or a JSON array of key tuples','[["west","001"],["east","001"],["west","001"],[null,"003"]]','area'),f('payload','Optional comparison columns outside the key (CSV/TSV only)','','area')],
   invoiceKeys,invoiceKeyExample:{format:'comma',width:'2',columns:'invoice_id\nline_id',rows:invoiceKeyCsv,payload:''},aliasKeyCase:{...aliasKeyCase,payload:''},quoteImportCase,conversationBillingCsv,
   depotKeyExamples:Object.fromEntries(Object.entries(depotRows).map(([hash,rows])=>[hash,{format:'comma',width:'2',columns:'local_code',rows,payload:''}])),
   holdFailedFileInputs:true,
   validateTextFile(text){
     if(text.length>140000)throw Error('Choose a delimited text excerpt of at most 140,000 characters.');
   },
   isFictionalRun:({rows})=>[invoiceKeys,invoiceKeyCsv,aliasKeyCase.rows,quoteImportCase,conversationBillingCsv,...Object.values(depotRows)].includes(String(rows??'').replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trimEnd()),
   run(input){
     const {csv,count,duplicates,missing,compare,codes}=primaryKeyReview(input);
     const range=([start,end])=>start===end?String(start):start+'–'+end;
     if(csv)return 'Data rows: '+count+'; duplicate key groups: '+duplicates.length+'; rows with empty key cells: '+missing.length+'.'+
       duplicates.map((group,i)=>'\nDuplicate key at physical lines: '+group.map(range).join(', ')+(compare?' — '+keyPayloadCodes[codes[i]]:'')+'.').join('')+
       (missing.length?'\nEmpty key cells at physical lines: '+missing.map(range).join(', ')+'.':'');
     return 'Rows: '+count+'; duplicate tuple groups: '+duplicates.length+'; rows with null components: '+missing.length+'.'+
       duplicates.map(group=>'\nDuplicate row group: '+group.map(range).join(', ')+'.').join('')+
       (missing.length?'\nNull-component rows: '+missing.map(range).join(', ')+'.':'');
   },
   reviewCsv(input){
     const {csv,duplicates,missing,codes}=primaryKeyReview(input),unit=csv?'physical_line':'tuple_index';
     const findings=duplicates.flatMap((group,i)=>group.map(([start,end])=>[start,end,group[0][0],codes[i]]));
     for(const [start,end] of missing)findings.push([start,end,'',csv?'empty_key_cell':'null_key_component']);
     findings.sort((a,b)=>a[0]-b[0]);
     return ['position_unit,start,end,group_first_start,issue',...findings.map(row=>[unit,...row].join(','))].join('\r\n')+'\r\n';
   },expected:'Rows: 4; duplicate tuple groups: 1; rows with null components: 1.\nDuplicate row group: 1, 3.\nNull-component rows: 4.'},
  {id:'quote-csv-source-collision-review',title:'Book quote CSV source collision review',zh:'书摘 CSV 同源重复与跨书重文核对',
   desc:'Separate exact quote repeats within a known source from identical wording shared by different sources. Reports physical line ranges without quote text or book names; never merges rows.',
   zhDesc:'把同一来源内的精确重复和不同来源的相同引文分开。报告仅列物理行范围，不含引文或书名，不合并记录。',
   evidence:['https://github.com/JoMandour/Quoter/discussions/9#discussioncomment-20170984',rfc+'#section-2'],
   fields:[f('data','CSV or TSV quote export with header',quoteImportCase,'area'),f('source','Source identity rule','book-author'),f('delimiter','Field separator','comma')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a delimited excerpt of at most 140,000 characters.');},
   isFictionalRun:({data})=>csvSampleMatch(data,quoteImportCase),
   run(input){
    const {count,repeats,cross,unverified,blank,findings}=quoteImportReview(input);
    return ['Data rows: '+count+'. Within-source repeat groups: '+repeats+'. Wording groups across known sources: '+cross+'.',
     'Rows with unknown source: '+unverified+'. Rows with blank quote: '+blank+'.',
     ...findings.slice(0,60).map(([a,b,first,code])=>'Physical '+(a===b?'line '+a:'lines '+a+'–'+b)+': '+quoteIssues[code]+(first?' (group starts at '+first+')':'')+'.'),
     ...(findings.length>60?['First 60 shown; download the CSV for every finding.']:[]),
     'Exact text comparison only. No source merge or deletion was performed.'].join('\n');
   },
   reviewCsv(input){
    return ['source_start,source_end,group_first_start,issue_code',...quoteImportReview(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   expected:'Data rows: 3. Within-source repeat groups: 1. Wording groups across known sources: 1.\nRows with unknown source: 0. Rows with blank quote: 0.\nPhysical lines 2–3: same wording also appears in a different source (group starts at 2).\nPhysical lines 2–3: same wording in the same source (group starts at 2).\nPhysical lines 4–5: same wording also appears in a different source (group starts at 2).\nPhysical lines 6–7: same wording also appears in a different source (group starts at 2).\nPhysical lines 6–7: same wording in the same source (group starts at 2).\nExact text comparison only. No source merge or deletion was performed.'},
  {id:'csv-search-alias-target-drift-review',title:'CSV search alias target drift between snapshots',zh:'CSV 搜索别名跨快照目标漂移核对',
   desc:'Compare how a namespace and search alias map to target IDs in two data releases. Separate remapped unique aliases from added, removed and ambiguous aliases; never choose a winner.',
   zhDesc:'比较两次发布中“命名空间＋搜索别名”指向的目标 ID，区分唯一目标改指、新增、移除及歧义，不自动选目标。',
   evidence:[meta+'#schema-primaryKey','https://github.com/Loggableim/world-airports-db/discussions/1#discussioncomment-20170723'],
   fields:[f('before','Earlier CSV snapshot',aliasBefore,'area'),f('after','Later CSV snapshot',aliasAfter,'area'),f('delimiter','Field separator','comma')],
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose a delimited excerpt of at most 140,000 characters.');},
   isFictionalRun:({before,after})=>csvSampleMatch(before,aliasBefore)&&csvSampleMatch(after,aliasAfter),
   run(input){
    const {a,b,unchanged,findings}=aliasDrift(input),first=g=>g?.rows[0]??'—';
    return ['Before aliases: '+a.tuples.size+'. After aliases: '+b.tuples.size+'. Unchanged: '+unchanged+'. Findings: '+findings.length+'.',
     'Rows without an alias skipped: '+a.blanks+' before, '+b.blanks+' after.',
     ...findings.slice(0,60).map(({x,y,code})=>'Before source '+first(x)+' → after source '+first(y)+': '+aliasCodes[code]+'.'),
     ...(findings.length>60?['First 60 shown. Download the CSV for every finding.']:[]),
     'Keys are exact text. Target ID stability and alias meaning are not inferred.'].join('\n');
   },
   reviewCsv(input){
    const rows=g=>g?.rows.join('|')??'',count=g=>g?.ids.size??0;
    return ['before_source_positions,after_source_positions,before_targets,after_targets,issue_code',
     ...aliasDrift(input).findings.map(({x,y,code})=>[rows(x),rows(y),count(x),count(y),code].join(','))].join('\r\n')+'\r\n';
   },
   expected:'Before aliases: 4. After aliases: 4. Unchanged: 1. Findings: 4.\nRows without an alias skipped: 0 before, 0 after.\nBefore source 2 → after source 2: multiple distinct targets in at least one snapshot; no change inferred.\nBefore source 3 → after source —: alias removed.\nBefore source 4 → after source 4: unique target changed.\nBefore source — → after source 6: alias added.\nKeys are exact text. Target ID stability and alias meaning are not inferred.'},
  {id:'csv-composite-key-integer-collision',title:'CSV composite key integer-cast collision check',zh:'CSV 复合主键整数转换碰撞核对',
   desc:'Compare two-column CSV keys as text, then model converting just the ID to an exact integer. Find new collisions from padding and signs separately from existing duplicate tuples.',
   zhDesc:'先按源文本查两列复合键，再仅对 ID 列模拟精确整数转换。区分已有重复和前导零、符号转换后新增的碰撞，不跨账号合并。',
   evidence:['https://github.com/frictionlessdata/frictionless-py/discussions/1890','https://github.com/kohii/smoothcsv3/issues/311',meta+'#schema-primaryKey'],
   fields:[f('data','Header and data records as exported',integerKeyFixture,'area'),f('scope','Exact header: key component to keep as text','account'),f('identifier','Exact header: key component to model as integer','item_id'),f('delimiter','CSV separator','comma')],
   fixture:integerKeyFixture,
   validateCsvFile(_key,text){if(text.length>140000)throw Error('Choose an excerpt of at most 140,000 characters.');},
   quickDemos:{
     catalogSource:{data:catalogSource,scope:'Image Src',identifier:'sku',delimiter:'comma'},
     catalogMerged:{data:catalogMerged,scope:'Image Src',identifier:'sku',delimiter:'comma'}
   },
   isFictionalRun:({data})=>csvSampleMatch(data,integerKeyFixture,catalogSource,catalogMerged),
   run(input){
     const {seen,duplicates,collisions,skipped}=integerKeyReview(input);
     const msg={record_width:'width differs from the header',blank_component:'one or both key components are blank',not_modeled_integer:'identifier is outside the integer model'};
     const notes=[...duplicates.map(g=>'Existing duplicate (source records): '+g.map(x=>x.record).join(', ')+'.'),
       ...collisions.map(g=>'Integer-cast collision (source records): '+g.map(x=>x.record).join(', ')+'.'),
       ...skipped.map(x=>'Record '+x.record+' not evaluated for a cast: '+msg[x.code]+'.')];
     return ['Data records: '+seen+'. Existing duplicate groups: '+duplicates.length+'. New cast-collision groups: '+collisions.length+'. Cast exclusions: '+skipped.length+'.',
       ...notes.slice(0,60),...(notes.length>60?['Showing the first 60 findings; download the row list for all positions.']:[]),integerKeyNote].join('\n');
   },
   reviewCsv(input){
     const {duplicates,collisions,skipped}=integerKeyReview(input),line=(r,group,code)=>[r.record,r.start,r.end,group,code].join(',');
     const group=(list,code)=>list.flatMap((g,i)=>g.map(r=>line(r,i+1,code)));
     return ['source_record,start_line,end_line,group,issue',...group(duplicates,'existing_duplicate'),...group(collisions,'cast_collision'),...skipped.map(row=>line(row,'',row.code))].join('\r\n')+'\r\n';
   },
   expected:'Data records: 3. Existing duplicate groups: 0. New cast-collision groups: 1. Cast exclusions: 0.\nInteger-cast collision (source records): 2, 3.\n'+integerKeyNote},
  {id:'csvw-composite-foreign-key-coverage',title:'CSVW composite foreign key coverage review',zh:'CSVW 复合外键唯一匹配核对',
   desc:'Compare complete string tuples from the source and referenced key columns. Distinguishes missing and ambiguous matches. Null-component source rows are reported separately without assuming a SQL null policy.',
   zhDesc:'对照源表与被引用表的完整字符串键，区别缺失引用和多条匹配。含 null 的源行单独列出，不套用 SQL 的 null 策略。',
   evidence:[model+'#validating-tables',meta+'#foreign-key-reference','https://github.com/OpenMage/magento-lts/discussions/5943'],
   fields:[f('width','Columns per tuple','2'),
     f('source','Source tuples in a JSON array','[["west","001"],["east","001"],["north","001"],["west",null]]','area'),
     f('target','Referenced tuples in a JSON array','[["west","001"],["east","001"],["east","001"]]','area')],
   quickDemos:{...openMageDemos,
     pdfFilenameForward:{width:'1',source:pdfFilenameExpected,target:pdfFilenameDelivered},
     pdfFilenameReverse:{width:'1',source:pdfFilenameDelivered,target:pdfFilenameExpected}},
   isFictionalRun({width,source,target}){
     try{
       const pdf=String(width).trim()==='1',size=pdf?1:2,known=pdf?pdfFilenameSignatures:openMageSampleSignatures;
       return known.has(tupleSetSampleSignature(source,size))&&known.has(tupleSetSampleSignature(target,size));
     }
     catch{return false;}
   },
   run({width,source,target}){
     const w=uint(width,'Key width',1,12),a=keys(source,'source keys',w),b=keys(target,'referenced keys',w),counts=new Map();
     for(const r of b)if(!r.includes(null)){const k=key(r);counts.set(k,(counts.get(k)||0)+1);}
     let match=0;const missing=[],amb=[],nulls=[];
     for(const [i,r] of a.entries()){
       const n=counts.get(key(r))||0;
       if(r.includes(null))nulls.push(i+1);else if(!n)missing.push(i+1);else if(n>1)amb.push(i+1);else match++;
     }
     return 'Source rows: '+a.length+'; exactly one match: '+match+'.\n'+
       [['Missing reference rows',missing],['Ambiguous reference rows',amb],['Null-component source rows (not evaluated)',nulls]].map(([label,x])=>label+': '+(x.join(', ')||'none')+'.').join('\n');
   },expected:'Source rows: 4; exactly one match: 1.\nMissing reference rows: 3.\nAmbiguous reference rows: 2.\nNull-component source rows (not evaluated): 4.'},
  {id:'csv-fragment-selector-bounds-preview',title:'CSV fragment selector bounds preview',zh:'CSV RFC 7111 片段范围核对',
   desc:'Resolve RFC 7111 row, col or cell selectors against known dimensions. Clips forward ranges, skips inversions and out-of-bounds selections, and shows components without fetching a CSV URL.',
   zhDesc:'按已知表尺寸解释 RFC 7111 的 row、col、cell；截断超界范围，忽略逆向和无命中的选择。不访问 CSV URL。',
   evidence:[frag+'#section-4.2'],
   fields:[f('selector','Row, col or cell fragment such as #row=2-4','#cell=2,2-*,*;8,1;4,3-2,1'),
     f('rows','Number of CSV records including any header','5'),f('cols','Number of columns','4')],
   run({selector,rows,cols}){
     const n=BigInt(uint(rows,'Row count',1)),c=BigInt(uint(cols,'Column count',1)),m=/^#?(row|col|cell)=(.+)$/.exec(String(selector??'').trim());
     if(!m)throw Error('Use a row=, col= or cell= fragment with selectors.');
     const pos=(s,limit)=>{
       if(s==='*')return limit;
       if(s.length>60)throw Error('Use fragment position numbers of at most 60 digits.');
       return BigInt(s);
     };
     const out=[],items=m[2].split(';');
     if(items.length>100)throw Error('Use at most 100 fragment components.');
     for(const [i,p] of items.entries()){
       const cell=m[1]==='cell',exp=cell?/^([*]|\d+),([*]|\d+)(?:-([*]|\d+),([*]|\d+))?$/:/^([*]|\d+)(?:-([*]|\d+))?$/;
       const v=exp.exec(p),label='Selection '+(i+1)+': ';
       if(!v)throw Error('Malformed fragment component '+(i+1)+'.');
       const dims=cell?[n,c]:[m[1]==='row'?n:c],starts=dims.map((limit,j)=>pos(v[j+1],limit)),ends=dims.map((limit,j)=>v[j+1+dims.length]===undefined?starts[j]:pos(v[j+1+dims.length],limit));
       if(starts.some(x=>x===0n)||ends.some(x=>x===0n))throw Error('CSV fragment positions start at 1.');
       if(starts.some((x,j)=>x>ends[j]||x>dims[j])){out.push(label+'ignored (outside or inverse).');continue;}
       const a=starts.map((x,j)=>x+'–'+(ends[j]<dims[j]?ends[j]:dims[j]));
       out.push(label+(cell?'rows '+a[0]+', columns '+a[1]:m[1]==='row'?'rows '+a[0]:'columns '+a[0])+'.');
     }
     return out.join('\n');
   },expected:'Selection 1: rows 2–5, columns 2–4.\nSelection 2: ignored (outside or inverse).\nSelection 3: ignored (outside or inverse).'},
  {id:'csvw-exact-integer-value-constraints',title:'CSVW exact integer value constraint review',zh:'CSVW 整数值区间精确核对',
   desc:'Compare an already normalized integer cell against declared inclusive or exclusive boundaries. Uses exact integers beyond JavaScript’s safe range, without guessing formats or validating other datatype facets.',
   zhDesc:'核对已规范化的整数单元格与包含或排除端点的值域。支持超出 JavaScript 安全整数的精确比较；不推断格式或验证其他类型属性。',
   evidence:[model+'#value-constraints',model+'#parsing-cells'],
   fields:[f('value','Normalized integer text','9007199254740993'),
     f('bounds','JSON: minimum, maximum, minExclusive, or maxExclusive as strings','{"minimum":"9007199254740992","maxExclusive":"9007199254740993"}')],
   run({value,bounds}){
     const rules={minimum:['below inclusive minimum',(v,n)=>v>=n],maximum:['above inclusive maximum',(v,n)=>v<=n],
       minExclusive:['not greater than exclusive minimum',(v,n)=>v>n],maxExclusive:['not less than exclusive maximum',(v,n)=>v<n]};
     const int=(s,label)=>{
       if(!str(s)||!/^[+-]?\d{1,60}$/.test(s))throw Error(label+' requires signed or unsigned decimal integer text (up to 60 digits).');
       return BigInt(s);
     };
     const v=int(String(value??'').trim(),'Cell value'),o=json(bounds,'integer bounds');
     if(!o||typeof o!=='object'||Array.isArray(o)||!Object.keys(o).length||Object.keys(o).some(k=>!Object.hasOwn(rules,k)))throw Error('Provide a JSON object containing supported named bounds.');
     const bad=[];
     for(const [k,x] of Object.entries(o))if(!rules[k][1](v,int(x,k)))bad.push(k+': '+rules[k][0]+'.');
     return 'Checked '+Object.keys(o).length+' exact integer bound(s).\n'+(bad.length?bad.join('\n'):'Value fits all supplied bounds.');
   },expected:'Checked 2 exact integer bound(s).\nmaxExclusive: not less than exclusive maximum.'},
];
})();
