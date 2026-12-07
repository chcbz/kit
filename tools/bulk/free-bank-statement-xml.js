(() => {
'use strict';
const nsPrefix='urn:iso:std:iso:20022:tech:xsd:camt.053.001.';
const xsd='https://github.com/moov-io/iso20022/blob/master/docs/specifications/banktocustomer_cash_management_8/camt.053.001.08.xsd';
const account='<Acct><Id><Othr><Id>FICTIONAL-ACCOUNT</Id></Othr></Id><Ccy>EUR</Ccy></Acct>';
const balance=(type,amount,day)=>`<Bal><Tp><CdOrPrtry><Cd>${type}</Cd></CdOrPrtry></Tp><Amt Ccy="EUR">${amount}</Amt><CdtDbtInd>CRDT</CdtDbtInd><Dt><Dt>${day}</Dt></Dt></Bal>`;
const entry=(amount,extra='')=>`<Ntry><Amt Ccy="EUR">${amount}</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts><BkTxCd/>${extra}</Ntry>`;
const fixture=`<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="${nsPrefix}08">
  <BkToCstmrStmt>
    <GrpHdr><MsgId>FICTIONAL-IMPORT</MsgId><CreDtTm>2026-11-03T09:00:00Z</CreDtTm></GrpHdr>
    <Stmt><Id>FICTIONAL-FIRST</Id>
      ${account}
      ${balance('OPBD','200.00','2026-11-01')}
      ${balance('CLBD','154.00','2026-11-01')}
      ${entry('40.00','<NtryDtls><TxDtls/><TxDtls/></NtryDtls>')}
      ${entry('6.00')}
    </Stmt>
    <Stmt><Id>FICTIONAL-SECOND</Id>
      ${account}
      ${balance('OPBD','154.00','2026-11-02')}
      ${balance('CLBD','134.50','2026-11-02')}
      ${entry('19.50')}
    </Stmt>
  </BkToCstmrStmt>
</Document>`;
const nsChildren=(node,name,ns)=>Array.from(node.children).filter(child=>child.localName===name&&child.namespaceURI===ns);
const shape=text=>text.replace(/^\uFEFF/,'').trim().replace(/>\s+</g,'><');
const max=500;
function statementNodes(text){
  if(/<!DOCTYPE/i.test(text))throw Error('Custom or external DOCTYPE declarations are not supported.');
  const d=new DOMParser().parseFromString(text,'application/xml'),root=d.documentElement;
  if(!root||d.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length||root.localName==='parsererror')
    throw Error('The file is not well-formed XML.');
  const ns=root.namespaceURI||'';
  if(root.localName!=='Document'||!ns.startsWith(nsPrefix)||!/^\d{2}$/.test(ns.slice(nsPrefix.length)))throw Error('Expected a camt.053 Document in its ISO 20022 namespace, not camt.052, camt.054, or an envelope.');
  const reports=nsChildren(root,'BkToCstmrStmt',ns);
  if(reports.length!==1)throw Error('Expected one BkToCstmrStmt container.');
  const statements=nsChildren(reports[0],'Stmt',ns);
  if(!statements.length||statements.length>max)throw Error('Use a file with 1–500 Stmt blocks.');
  return [ns,statements];
}
function readStatements(text){
  const [ns,statements]=statementNodes(text);
  return statements.map(stmt=>nsChildren(stmt,'Ntry',ns).length);
}
async function readCamtFile(file){
  if(!file.size||file.size>2*1024*1024)throw Error('Open an uncompressed UTF-8 camt.053 XML file up to 2 MiB.');
  try{return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw Error('Choose a UTF-8 camt.053 XML file.');}
}
function stored(value){
  let raw;
  try{raw=JSON.parse(value);}catch{throw Error('Open one local camt.053 file or load the fictional example first.');}
  if(!Array.isArray(raw?.counts)||!raw.counts.length||raw.counts.length>max||raw.counts.some(n=>!Number.isSafeInteger(n)||n<0||n>100000))
    throw Error('Open one local camt.053 file or load the fictional example first.');
  return raw.counts;
}
function compare({capture,preview}){
  const counts=stored(capture);
  const pasted=String(preview??'');
  if(!pasted.trim())return {counts,reported:false,hits:[]};
  const rows=pasted.split(/\r\n?|\n/);
  if(rows.at(-1)==='')rows.pop(); // Allow a final line ending, not a missing statement position.
  for(let i=0;i<rows.length;i++)rows[i]=rows[i].trim();
  if(rows.length>max||rows.some(s=>!/^(-|\d{1,6})$/.test(s)||s!=='-'&&Number(s)>100000))
    throw Error('Enter up to 500 counts, one per original statement position. Use - as an explicit placeholder for an unavailable count.');
  const hits=[];
  for(let i=0;i<Math.max(counts.length,rows.length);i++){
    if(i>=counts.length){hits.push([i+1,'extra_preview_position']);continue;}
    if(i>=rows.length||rows[i]==='-')hits.push([i+1,'missing_preview_count']);
    else if(Number(rows[i])<counts[i])hits.push([i+1,'fewer_imported_entries']);
    else if(Number(rows[i])>counts[i])hits.push([i+1,'more_imported_entries']);
  }
  return {counts,reported:true,hits};
}
const labels={extra_preview_position:'no corresponding source statement position.',missing_preview_count:'no preview count for this position.',
  fewer_imported_entries:'preview count is below the source entry count.',more_imported_entries:'preview count exceeds the source entry count.'};
globalThis.KitPack=[{
 id:'camt053-statement-entry-coverage',title:'camt.053 statement block and entry count check',zh:'camt.053 银行对账单分段与条目数核对',
 desc:'Count bank entries in each statement block of a local camt.053 file. Compare the same positions in an import preview before trusting a balanced first statement.',
 zhDesc:'本地统计 camt.053 文件中每段对账单的记账条目数，并按原顺序与导入预览核对，避免只导入第一段却因局部余额平衡而漏报。',
 evidence:[xsd,'https://github.com/stoic-budget/stoic-budget/issues/1134','https://github.com/MonetenApp/Moneten/issues/23'],
 fields:[['capture','Local statement entry counts','{"counts":[2,1],"fictional":true}','area'],['preview','Importer entry counts in original statement order (optional)','2','area']],
 fixture,offlineInvalidFile:'camt053-file',resetDependentFields:{capture:['preview']},
 resetDependentMessage:'The prior import-preview counts were cleared. Enter counts for the new source in its original statement order.',
 async readLocal(file){
  const text=await readCamtFile(file);
  return JSON.stringify({counts:readStatements(text),fictional:shape(text)===shape(fixture)});
 },
 isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
 run(input){
  const {counts,reported,hits}=compare(input);
  return ['Statement blocks: '+counts.length+'. Source bank entries: '+counts.reduce((a,n)=>a+n,0)+'.',
    'Source counts in file order: '+counts.join(', ')+'.',
    reported?'Comparison findings: '+hits.length+'.':'Inventory only: no import-preview counts supplied.',
    ...hits.slice(0,80).map(([i,k])=>'Position '+i+': '+labels[k]),
    ...(hits.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
    'Counts bank entries (Ntry), not transaction details. Does not reconcile balances or verify account identity, order or schema.'].join('\n');
 },
 reviewCsv(input){
  const {reported,hits}=compare(input);
  if(!reported)throw Error('Enter import-preview counts to download comparison findings.');
  return 'statement_position,issue\r\n'+hits.map(row=>row.join(',')+'\r\n').join('');
 },
 expected:'Statement blocks: 2. Source bank entries: 3.\nSource counts in file order: 2, 1.\nComparison findings: 1.\nPosition 2: no preview count for this position.\nCounts bank entries (Ntry), not transaction details. Does not reconcile balances or verify account identity, order or schema.'
}];
const batchFixture=fixture.replace('<NtryDtls><TxDtls/><TxDtls/></NtryDtls>',
  '<NtryDtls><Btch><PmtInfId>FICTIONAL-BATCH</PmtInfId><NbOfTxs>2</NbOfTxs></Btch><TxDtls/></NtryDtls>');
const batchFixed=batchFixture.replace('<TxDtls/></NtryDtls>','<TxDtls/><TxDtls/></NtryDtls>');
const batchLimit=20000;
const batchIssues={invalid_batch_count:'does not have one usable declared batch count.',
  fewer_details:'has fewer TxDtls elements than declared.',more_details:'has more TxDtls elements than declared.'};
function batchRead(text){
  const [ns,statements]=statementNodes(text),kids=(node,name)=>nsChildren(node,name,ns);
  const hits=[];
  let groups=0,declared=0,unchecked=0;
  for(const [s,stmt] of statements.entries())for(const [e,entry] of kids(stmt,'Ntry').entries())for(const [g,group] of kids(entry,'NtryDtls').entries()){
    if(++groups>batchLimit)throw Error('Choose a camt.053 file with at most 20,000 entry-detail groups.');
    const batches=kids(group,'Btch');
    const counts=batches.flatMap(batch=>kids(batch,'NbOfTxs'));
    if(batches.length<=1&&!counts.length){unchecked++;continue;}
    declared++;
    const where=[s+1,e+1,g+1];
    if(batches.length!==1||counts.length!==1||counts[0].children.length||!/^\d{1,15}$/.test(counts[0].textContent)){
      hits.push([...where,'invalid_batch_count']);continue;
    }
    const want=Number(counts[0].textContent),have=kids(group,'TxDtls').length;
    if(want!==have)hits.push([...where,have<want?'fewer_details':'more_details']);
  }
  return {declared,unchecked,hits};
}
const batchExample={declared:1,unchecked:0,hits:[[1,1,1,'fewer_details']],fictional:true};
const batchPos=(n,max)=>Number.isSafeInteger(n)&&n>=1&&n<=max;
function batchCapture(capture){
  let d;try{d=JSON.parse(capture);}catch{throw Error('Open a local camt.053 file or run the fictional example.');}
  if(!d||![d.declared,d.unchecked].every(n=>n===0||batchPos(n,batchLimit))||d.declared+d.unchecked>batchLimit||!Array.isArray(d.hits)||d.hits.length>d.declared||
      d.hits.some(row=>!Array.isArray(row)||row.length!==4||!batchPos(row[0],max)||!batchPos(row[1],Number.MAX_SAFE_INTEGER)||!batchPos(row[2],batchLimit)||!Object.hasOwn(batchIssues,row[3])))
    throw Error('The local batch summary is invalid. Reopen the file.');
  return d;
}
globalThis.KitPack.push({
 id:'camt053-batch-detail-count-check',title:'camt.053 declared batch and transaction detail count check',zh:'camt.053 批次申报数与交易明细核对',
 desc:'In one local camt.053 statement file, locate detail groups where the batch declares a different transaction count from the XML details provided.',
 zhDesc:'读取本地 camt.053 对账单，定位批次申报笔数与 XML 中实际展开明细数不同的组。',
 evidence:[xsd,'https://github.com/genkgo/camt/issues/86','https://github.com/epsitec-sa/camt.li/issues/1','https://github.com/OCA/bank-statement-import/issues/157'],
 fields:[['capture','Local camt.053 batch count summary',JSON.stringify(batchExample),'area']],
 fixture:batchFixture,repairedFixture:batchFixed,offlineInvalidFile:'camt-batch-file',
 async readLocal(file){const text=await readCamtFile(file);return JSON.stringify({...batchRead(text),fictional:[batchFixture,batchFixed].some(v=>shape(v)===shape(text))});},
 isFictionalRun({capture}){try{return batchCapture(capture).fictional===true;}catch{return false;}},
 run({capture}){
  const {declared,unchecked,hits}=batchCapture(capture);
  return ['Batch groups to review: '+declared+'. Detail groups without a declared count: '+unchecked+'. Findings: '+hits.length+'.',
    ...hits.slice(0,80).map(([s,e,g,k])=>`Statement ${s}, entry ${e}, detail group ${g} ${batchIssues[k]}`),
    ...(hits.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
    'A count difference can be normal for summary-only exports. Zero findings do not verify completeness or amounts.'].join('\n');
 },
 reviewCsv({capture}){return 'statement,entry,detail_group,issue\r\n'+batchCapture(capture).hits.map(row=>row.join(',')+'\r\n').join('');},
 expected:'Batch groups to review: 1. Detail groups without a declared count: 0. Findings: 1.\nStatement 1, entry 1, detail group 1 has fewer TxDtls elements than declared.\nA count difference can be normal for summary-only exports. Zero findings do not verify completeness or amounts.'
});
const sideSummary='<TxsSummry><TtlCdtNtries><NbOfNtries>1</NbOfNtries><Sum>6.00</Sum></TtlCdtNtries><TtlDbtNtries><NbOfNtries>2</NbOfNtries><Sum>46.00</Sum></TtlDbtNtries></TxsSummry>';
const grossFixture=fixture.replaceAll('154.00','160.00').replace('134.50','140.50')
  .replace(entry('40.00','<NtryDtls><TxDtls/><TxDtls/></NtryDtls>'),sideSummary+entry('40.00')).replace(entry('6.00'),'');
const grossFixed=grossFixture.replace(entry('40.00'),entry('40.00')+entry('6.00')+entry('6.00').replace('DBIT','CRDT'));
const grossLabels={invalid_summary:'contains repeated or unusable summary fields.',
  direction_unavailable:'cannot be compared because an entry side is unknown.',
  count_mismatch:'declared entry count differs from the direct entries.',
  sum_unavailable:'gross amount not compared: missing account currency or invalid/mixed-currency amounts.',
  sum_mismatch:'declared gross amount differs from the direct entries.'};
const grossNote='Only declared side summaries and direct Ntry entries are checked. No net balance, nested transaction details, or ledger posting is verified.';
function grossRead(text){
  const [ns,statements]=statementNodes(text),kids=(n,k)=>nsChildren(n,k,ns);
  const leaf=nodes=>nodes.length===1&&!nodes[0].children.length?nodes[0].textContent.trim():'';
  const scaled=value=>{
    const m=/^(\d{1,18})(?:\.(\d{1,17}))?$/.exec(value);
    return m?BigInt(m[1]+(m[2]||'').padEnd(17,'0')):null;
  };
  const mapping=[['credit','TtlCdtNtries','CRDT'],['debit','TtlDbtNtries','DBIT']],hits=[];
  let compared=0,withSummaries=0;
  for(const [i,stmt] of statements.entries()){
    const summaries=kids(stmt,'TxsSummry');
    if(!summaries.some(s=>mapping.some(([,k])=>kids(s,k).length)))continue;
    withSummaries++;
    const add=(side,key)=>hits.push([i+1,side,key]);
    if(summaries.length!==1){add('both','invalid_summary');continue;}
    const accounts=kids(stmt,'Acct'),ccy=accounts.length===1?leaf(kids(accounts[0],'Ccy')):'';
    const sums={CRDT:0n,DBIT:0n},counts={CRDT:0,DBIT:0},money={CRDT:true,DBIT:true};
    let validDirection=true;
    for(const row of kids(stmt,'Ntry')){
      const side=leaf(kids(row,'CdtDbtInd'));
      if(side!=='CRDT'&&side!=='DBIT'){validDirection=false;break;}
      counts[side]++;
      const amounts=kids(row,'Amt'),n=scaled(leaf(amounts));
      if(n===null||amounts[0]?.getAttribute('Ccy')!==ccy)money[side]=false;
      else sums[side]+=n;
    }
    if(!validDirection){add('both','direction_unavailable');continue;}
    for(const [side,tag,key] of mapping){
      const group=kids(summaries[0],tag);
      if(!group.length)continue;
      if(group.length!==1){add(side,'invalid_summary');continue;}
      const n=kids(group[0],'NbOfNtries'),gross=kids(group[0],'Sum'),wantCount=leaf(n),wantGross=scaled(leaf(gross));
      if(n.length){
        if(!/^\d{1,15}$/.test(wantCount))add(side,'invalid_summary');
        else{compared++;if(Number(wantCount)!==counts[key])add(side,'count_mismatch');}
      }
      if(gross.length){
        if(wantGross===null)add(side,'invalid_summary');
        else if(!/^[A-Z]{3}$/.test(ccy)||!money[key])add(side,'sum_unavailable');
        else{compared++;if(wantGross!==sums[key])add(side,'sum_mismatch');}
      }
    }
  }
  return {statements:statements.length,withSummaries,compared,hits};
}
const grossSample={statements:2,withSummaries:1,compared:4,hits:[
  [1,'credit','count_mismatch'],[1,'credit','sum_mismatch'],[1,'debit','count_mismatch'],[1,'debit','sum_mismatch']],fictional:true};
function grossCapture(capture){
  let d;try{d=JSON.parse(capture);}catch{}
  const count=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
  if(!d||!count(d.statements,1,max)||!count(d.withSummaries,0,d.statements)||!count(d.compared,0,d.withSummaries*4)||!Array.isArray(d.hits)||d.hits.length>d.withSummaries*4||
     d.hits.some(row=>!Array.isArray(row)||row.length!==3||!count(row[0],1,d.statements)||!['both','credit','debit'].includes(row[1])||!Object.hasOwn(grossLabels,row[2])))
    throw Error('Open a local camt.053 file or run the fictional example.');
  return d;
}
globalThis.KitPack.push({
  id:'camt053-debit-credit-summary-tieout',title:'camt.053 debit and credit statement summary check',zh:'camt.053 借贷分项汇总与条目核对',
  desc:'Compare declared debit and credit counts and gross totals with direct entries. Catch offsetting omissions even when the net amount looks unchanged.',
  zhDesc:'分别核对 camt.053 的借贷申报笔数和总额，找出净额不变的抵消遗漏。金额仅在账户和分项条目币种一致时比较。',
  evidence:[xsd,'https://github.com/Dolibarr/dolibarr/issues/42989','https://github.com/kedder/ofxstatement-iso20022/issues/13'],
  fields:[['capture','Local statement debit and credit summary',JSON.stringify(grossSample),'area']],
  fixture:grossFixture,repairedFixture:grossFixed,offlineInvalidFile:'camt-gross-file',
  async readLocal(file){const text=await readCamtFile(file);return JSON.stringify({...grossRead(text),fictional:[grossFixture,grossFixed].some(s=>shape(s)===shape(text))});},
  isFictionalRun({capture}){try{return grossCapture(capture).fictional===true;}catch{return false;}},
  run({capture}){
    const r=grossCapture(capture);
    return ['Statement blocks: '+r.statements+'. Blocks with side summaries: '+r.withSummaries+'. Controls compared: '+r.compared+'. Findings: '+r.hits.length+'.',
      ...(r.compared?[]:['No usable side controls were compared; zero findings is not a pass.']),
      ...r.hits.slice(0,80).map(([i,s,k])=>'Statement '+i+' ('+s+'): '+grossLabels[k]),
      ...(r.hits.length>80?['Showing 80 findings. Download all statement positions and codes.']:[]),grossNote].join('\n');
  },
  reviewCsv({capture}){return 'statement_position,side,issue\r\n'+grossCapture(capture).hits.map(row=>row.join(',')+'\r\n').join('');},
  expected:'Statement blocks: 2. Blocks with side summaries: 1. Controls compared: 4. Findings: 4.\n'+
    ['credit','debit'].flatMap(s=>['count_mismatch','sum_mismatch'].map(k=>'Statement 1 ('+s+'): '+grossLabels[k])).concat(grossNote).join('\n')
});
const ofxIssues={
 missing_fitid:'has no usable FITID.',
 repeat_in_account:'repeats a FITID in the same source account.',
 shared_across_accounts:'shares a FITID with a different source account. Do not deduplicate across accounts.'
};
const ofxEntryLimit=2000;
const record=id=>'<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261102090000</DTPOSTED><TRNAMT>-12.34</TRNAMT>'+ (id?'<FITID>'+id+'</FITID>':'')+'</STMTTRN>';
const response=(id,rows)=>'<STMTTRNRS><TRNUID>REQUEST-'+id+'</TRNUID><STATUS><CODE>0</CODE><SEVERITY>INFO</SEVERITY></STATUS><STMTRS><CURDEF>USD</CURDEF><BANKACCTFROM><BANKID>123456789</BANKID><ACCTID>'+id+'</ACCTID><ACCTTYPE>CHECKING</ACCTTYPE></BANKACCTFROM><BANKTRANLIST><DTSTART>20261101000000</DTSTART><DTEND>20261130235959</DTEND>'+rows.map(record).join('')+'</BANKTRANLIST><LEDGERBAL><BALAMT>1000.00</BALAMT><DTASOF>20261130235959</DTASOF></LEDGERBAL></STMTRS></STMTTRNRS>';
const ofxFixture='<?xml version="1.0" encoding="UTF-8"?>\n<?OFX OFXHEADER="200" VERSION="220" SECURITY="NONE" OLDFILEUID="NONE" NEWFILEUID="NONE"?>\n<OFX><BANKMSGSRSV1>\n'+
 response('DEMO-A',['FIXTURE-SHARED','FIXTURE-SHARED'])+'\n'+response('DEMO-B',['FIXTURE-SHARED',''])+'\n</BANKMSGSRSV1></OFX>';
const ofxFixed=ofxFixture.replace(record('FIXTURE-SHARED')+record('FIXTURE-SHARED'),record('FIXTURE-SHARED')+record('FIXTURE-A2')).replace(record(''),record('FIXTURE-B2'));
const ofxThreadRepeat=ofxFixture.replace(record(''),'');
const ofxThreadControl=ofxThreadRepeat.replace(record('FIXTURE-SHARED')+record('FIXTURE-SHARED'),record('FIXTURE-SHARED'));
function ofxRead(text){
  if(/<!DOCTYPE/i.test(text))throw Error('Custom or external DOCTYPE declarations are not supported.');
  if(/^\s*OFXHEADER\s*:/i.test(text))throw Error('Legacy OFX/SGML is not supported. Select an OFX 2.x XML export.');
  const d=new DOMParser().parseFromString(text,'application/xml'),root=d.documentElement;
  if(!root||root.localName==='parsererror'||d.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length)
    throw Error('Choose a well-formed OFX 2.x XML export; legacy OFX/SGML is not supported.');
  if(root.localName!=='OFX'||root.namespaceURI!==null)throw Error('Expected an OFX XML document without a namespace or wrapper.');
  const children=(node,name)=>nsChildren(node,name,null);
  if(children(root,'INVSTMTMSGSRSV1').length)throw Error('Investment statements are outside this bank and credit-card check.');
  const leaf=(e,k)=>{
    const nodes=children(e,k);
    return nodes.length===1&&!nodes[0].children.length?nodes[0].textContent.trim():'';
  };
  const scopeKeys=new Set(),seen=new Map(),hits=[];
  let statements=0,entries=0;
  const formats=new Map([
    ['BANKMSGSRSV1',['STMTTRNRS','STMTRS','BANKACCTFROM',['BANKID','ACCTID','ACCTTYPE']]],
    ['CREDITCARDMSGSRSV1',['CCSTMTTRNRS','CCSTMTRS','CCACCTFROM',['ACCTID']]]
  ]);
  for(const group of root.children){
    if(group.namespaceURI!==null||!formats.has(group.localName))continue;
    const [responseName,summaryName,accountName,keys]=formats.get(group.localName);
    for(const res of children(group,responseName)){
      if(++statements>250)throw Error('Choose up to 250 bank or credit-card statement responses.');
      const [s,...extra]=children(res,summaryName);
      if(!s||extra.length)throw Error('Statement '+statements+' does not have one supported statement body.');
      const [account,...others]=children(s,accountName);
      const key=account?keys.map(k=>leaf(account,k)):[];
      if(!account||others.length||!key.length||key.some(v=>!v||v.length>256))
        throw Error('Statement '+statements+' does not identify one verifiable source account.');
      const scope=JSON.stringify([accountName,...key]);scopeKeys.add(scope);
      const [list,...more]=children(s,'BANKTRANLIST');
      if(more.length)throw Error('Statement '+statements+' contains more than one transaction list.');
      if(!list)continue;
      for(const [i,row] of children(list,'STMTTRN').entries()){
        if(++entries>ofxEntryLimit)throw Error('Choose up to 2,000 statement transactions.');
        const at=i+1,id=leaf(row,'FITID');
        if(!id||id.length>512){hits.push([statements,at,'','','missing_fitid']);continue;}
        const known=seen.get(id);
        if(!known){seen.set(id,new Map([[scope,[statements,at]]]));continue;}
        const repeated=known.get(scope);
        if(repeated){hits.push([statements,at,...repeated,'repeat_in_account']);continue;}
        hits.push([statements,at,...known.values().next().value,'shared_across_accounts']);
        known.set(scope,[statements,at]);
      }
    }
  }
  if(!statements)throw Error('No supported bank or credit-card statement responses found.');
  return {statements,entries,accounts:scopeKeys.size,hits};
}
const ofxExample={statements:2,entries:4,accounts:2,hits:[[1,2,1,1,'repeat_in_account'],[2,1,1,1,'shared_across_accounts'],[2,2,'','','missing_fitid']],fictional:true};
const ofxDemo=(entries,hits)=>({capture:JSON.stringify({...ofxExample,entries,hits})});
function ofxCapture(capture){
  let d;try{d=JSON.parse(capture);}catch{throw Error('Open an OFX 2.x XML file or run the fictional example first.');}
  const count=(v,lo,max)=>Number.isSafeInteger(v)&&v>=lo&&v<=max;
  const pos=(v,max)=>v===''||count(v,1,max);
  if(!d||!count(d.statements,1,250)||!count(d.accounts,1,d.statements)||!count(d.entries,0,ofxEntryLimit)||!Array.isArray(d.hits)||d.hits.length>d.entries||
     d.hits.some(x=>!Array.isArray(x)||x.length!==5||!count(x[0],1,d.statements)||!count(x[1],1,d.entries)||!pos(x[2],d.statements)||!pos(x[3],d.entries)||!Object.hasOwn(ofxIssues,x[4])))
    throw Error('The local OFX summary is not valid. Reopen the file.');
  return d;
}
globalThis.KitPack.push({
 id:'ofx-fitid-account-scope-check',title:'OFX transaction ID and account scope check',zh:'OFX 交易 ID 与账户范围核对',
 desc:'Read one local OFX 2.x XML bank or card export. Distinguish repeated FITIDs within an account, IDs reused across accounts, and missing IDs before importing.',
 zhDesc:'读取本地 OFX 2.x XML 银行或信用卡文件，区分同账户内重复、跨账户复用以及缺失的 FITID，避免跨账户误去重。',
 evidence:['https://actualbudget.org/docs/transactions/importing/#avoiding-duplicate-transactions','https://github.com/monstercameron/CashFlux/issues/161','https://github.com/NickvisionApps/Denaro/issues/818'],
 fields:[['capture','Local OFX account scope summary',JSON.stringify(ofxExample),'area']],
 fixture:ofxFixture,repairedFixture:ofxFixed,offlineInvalidFile:'ofx-fitid-file',
 threadFixtures:{repeat:ofxThreadRepeat,control:ofxThreadControl},
 quickDemos:{ofxThreadRepeat:ofxDemo(3,ofxExample.hits.slice(0,2)),ofxThreadControl:ofxDemo(2,ofxExample.hits.slice(1,2))},
 async readLocal(file){
   if(!file.size||file.size>2*1024*1024)throw Error('Open one uncompressed UTF-8 OFX 2.x XML file up to 2 MiB.');
   let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}
   catch{throw Error('Choose a UTF-8 OFX 2.x XML file.');}
   return JSON.stringify({...ofxRead(text),fictional:[ofxFixture,ofxFixed,ofxThreadRepeat,ofxThreadControl].some(v=>shape(v)===shape(text))});
 },
 isFictionalRun({capture}){try{return ofxCapture(capture).fictional===true;}catch{return false;}},
 run({capture}){
   const r=ofxCapture(capture);
   return ['Statement responses: '+r.statements+'. Source accounts: '+r.accounts+'. Transactions: '+r.entries+'. Findings: '+r.hits.length+'.',
    ...r.hits.slice(0,80).map(([s,t,b,u,k])=>'Statement '+s+', transaction '+t+' '+ofxIssues[k]+(b?' Related: statement '+b+', transaction '+u+'.':'')),
    ...(r.hits.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
    'Review account mapping before import. No transaction IDs, account details, balances or amounts are shown.'].join('\n');
 },
 reviewCsv({capture}){return 'statement,transaction,related_statement,related_transaction,issue\r\n'+ofxCapture(capture).hits.map(x=>x.join(',')+'\r\n').join('');},
 expected:'Statement responses: 2. Source accounts: 2. Transactions: 4. Findings: 3.\nStatement 1, transaction 2 repeats a FITID in the same source account. Related: statement 1, transaction 1.\nStatement 2, transaction 1 shares a FITID with a different source account. Do not deduplicate across accounts. Related: statement 1, transaction 1.\nStatement 2, transaction 2 has no usable FITID.\nReview account mapping before import. No transaction IDs, account details, balances or amounts are shown.'
});
const pageHeader='page_number\tlast_page';
const pageExample=pageHeader+'\n1\tfalse\n3\ttrue\n01\t0';
function paginationFixture(page,flag){
 const pg=name=>'<'+name+'><PgNb>'+page+'</PgNb><LastPgInd>'+flag+'</LastPgInd></'+name+'>';
 return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="${nsPrefix}08"><BkToCstmrStmt>
 <GrpHdr><MsgId>FICTIONAL-MESSAGE</MsgId><CreDtTm>2026-11-03T09:00:00Z</CreDtTm>${pg('MsgPgntn')}</GrpHdr>
 <Stmt><Id>FICTIONAL-STATEMENT</Id>${pg('StmtPgntn')}${account}${balance('CLBD','154.00','2026-11-01')}</Stmt>
</BkToCstmrStmt></Document>`;
}
async function readPaginationFiles(files,scope,canceled){
 if(!['message','statement'].includes(scope))throw Error('Choose a pagination layer before opening files.');
 if(!files.length||files.length>32||files.reduce((sum,file)=>sum+file.size,0)>12*1024*1024)
  throw Error('Choose 1–32 files with at most 12 MiB in total.');
 const rows=[pageHeader];
 for(const [i,file] of files.entries()){
   if(canceled())throw Error('Read canceled.');
   try{
     const text=await readCamtFile(file),[ns,statements]=statementNodes(text);
     rows.push(paginationRow(ns,statements,scope).join('\t'));
   }catch(error){throw Error('Selected file '+(i+1)+': '+error.message);}
 }
 const value=rows.join('\n');
 camtPageReview({scope,rows:value});
 return value;
}
function paginationRow(ns,statements,scope){
 if(scope==='statement'&&statements.length!==1)throw Error('Statement pagination needs exactly one Stmt block per file.');
 const reports=statements[0].parentElement;
 const parents=scope==='message'?nsChildren(reports,'GrpHdr',ns):statements;
 const pagination=parents.length===1?nsChildren(parents[0],scope==='message'?'MsgPgntn':'StmtPgntn',ns):[];
 if(pagination.length!==1)throw Error('Expected exactly one pagination block at the selected layer.');
 const numbers=nsChildren(pagination[0],'PgNb',ns),flags=nsChildren(pagination[0],'LastPgInd',ns);
 const page=numbers[0]?.textContent.trim(),flag=flags[0]?.textContent.trim()??'';
 if(numbers.length!==1||numbers[0].children.length||!/^\d{1,5}$/.test(page)||Number(page)<1)
  throw Error('Expected one valid PgNb from 1 to 99999.');
 if(flags.length>1||flags[0]?.children.length||!['','true','false','1','0'].includes(flag))
  throw Error('Invalid or repeated LastPgInd.');
 return [page,flag];
}
const pageIssues={
 duplicate_page:'page number occurs more than once',
 missing_page_range:'missing from the supplied page list',
 last_flag_missing:'last-page flag was not supplied',
 final_page_unknown:'no page explicitly declares itself final',
 multiple_final_pages:'different pages declare themselves final',
 page_after_final:'page follows the declared final page'
};
function camtPageReview({scope,rows}){
 if(!['message','statement'].includes(scope))throw Error('Choose either message or statement pagination.');
 const text=String(rows??'').replace(/^\uFEFF/,'');
 if(text.length>48000)throw Error('Use at most 2,000 page records.');
 const lines=text.split(/\r\n?|\n/);
 if(lines[0]!==pageHeader)throw Error('Use the TSV header: page_number, last_page.');
 const records=[],hits=[],groups=new Map(),finalPages=new Set();
 for(let i=1;i<lines.length;i++){
   if(lines[i]==='')continue;
   const cells=lines[i].split('\t');
   if(cells.length!==2||!/^\d{1,5}$/.test(cells[0])||Number(cells[0])<1||
      !['','true','false','1','0'].includes(cells[1]))
     throw Error('Line '+(i+1)+': use page 1–99999 and true, false, 1, 0, or a blank flag.');
   if(records.length>=2000)throw Error('Use at most 2,000 page records.');
   const page=Number(cells[0]),last=cells[1],rec={line:i+1,page,last};
   records.push(rec);
   groups.set(page,(groups.get(page)||0)+1);
   if(last==='true'||last==='1')finalPages.add(page);
 }
 if(!records.length)throw Error('Enter at least one page from the same confirmed scope.');
 const sorted=[...groups.keys()].sort((a,b)=>a-b);
 const finalPage=finalPages.size===1?[...finalPages][0]:null;
 for(const {line,page,last} of records){
   if(groups.get(page)>1)hits.push([line,page,page,'duplicate_page']);
   if(last==='')hits.push([line,page,page,'last_flag_missing']);
   if(finalPage!==null&&page>finalPage)hits.push([line,page,page,'page_after_final']);
 }
 let previous=0;
 for(const page of sorted){
   if(page>previous+1)hits.push(['',previous+1,page-1,'missing_page_range']);
   previous=page;
 }
 if(!finalPages.size)hits.push(['','','','final_page_unknown']);
 if(finalPages.size>1)hits.push(['','','','multiple_final_pages']);
 return {name:scope==='message'?'Message':'Statement',records,sorted,finalPage,hits};
}
globalThis.KitPack.push({
 id:'camt053-pagination-sequence-review',title:'camt.053 bank statement page sequence check',zh:'camt.053 银行对账单分页序列核对',
 desc:'Open local camt.053 XML or paste page metadata from one sequence. Check for gaps, duplicate pages and uncertain endings before bank import.',
 zhDesc:'本地读取 camt.053 XML 或粘贴同一组分页的元数据，在银行导入前区分缺页、重复页和无法确认的结尾。',
 evidence:[xsd,'https://github.com/pinoatrome/camt-lib-project/pull/11','https://github.com/TulevaEE/onboarding-service/pull/2241','https://github.com/martinskuta/treasury/issues/21'],
 fields:[['scope','Pagination layer','message','text'],
  ['rows','Page list TSV: page_number, last_page',pageExample,'area']],
 exampleIgnoreFields:['scope'],
 paginationFixtures:[paginationFixture('1','false'),paginationFixture('3','true'),paginationFixture('01','0')],
 readPaginationFiles,
 run(input){
  const {name,records,sorted,finalPage,hits}=camtPageReview(input);
  return [name+' pagination. Supplied records: '+records.length+'. Unique pages: '+sorted.length+'.',
   'Explicit final page: '+(finalPage??'not uniquely known')+'. Findings: '+hits.length+'.',
   ...hits.slice(0,80).map(([line,from,to,code])=>(line?'Input line '+line+', ':'')+
    (from===''?'Sequence':from===to?'page '+from:'pages '+from+'–'+to)+': '+pageIssues[code]+'.'),
   ...(hits.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
   hits.length?'Review the supplied page list before import.':'No pagination discrepancies in the supplied list. This does not verify statement contents or balance.'].join('\n');
 },
 reviewCsv(input){
  return ['input_line,page_from,page_to,issue',...camtPageReview(input).hits.map(row=>row.join(','))].join('\r\n')+'\r\n';
 },
 expected:'Message pagination. Supplied records: 3. Unique pages: 2.\nExplicit final page: 3. Findings: 3.\nInput line 2, page 1: page number occurs more than once.\nInput line 4, page 1: page number occurs more than once.\npage 2: missing from the supplied page list.\nReview the supplied page list before import.'
});
})();
