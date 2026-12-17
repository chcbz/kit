'use strict';

const RedirectQA = (() => {
  const sample = [
    'Redirect from,Redirect to',
    '/old-lamp,/lighting',
    '/lighting,/collections/lighting',
    '/uk-sale,/sale',
    '/sale,/uk-sale',
    '/old-rug,/products/rug',
    '/old-rug,/collections/rugs',
    '/old-mug,/products/mug',
    '/old-mug,/products/mug',
    '/linen,/collections/linen'
  ].join('\r\n');
  const reviewedSample = [
    'Redirect from,Redirect to',
    '/old-lamp,/collections/lighting',
    '/lighting,/collections/lighting',
    '/uk-sale,/sale',
    '/old-rug,/collections/rugs',
    '/old-mug,/products/mug',
    '/linen,/collections/linen'
  ].join('\r\n');
  const seopressSample = [
    'Redirect from,Redirect to',
    '/old-wool-rug,/products/wool-rug',
    '/old-lighting,/collections/lighting'
  ].join('\r\n');
  const shopifyLimitsSample = [
    'Redirect from,Redirect to',
    '/shop,/collections/all',
    '/collections/all,/collections/catalog',
    '/old-shipping.html,/old-shipping',
    '/shop-all,/products/catalog'
  ].join('\r\n');
  // The same two public fixtures can be opened in Compare or in the standalone checker.
  const conflictSamples = Object.freeze([
    'Redirect from,Redirect to\n/old-lamp,/products/lamp\n/old-rug,/products/rug\n/old-rug,/collections/rugs\n/old-cup,/products/cup\n/old-cup,/collections/cups\n',
    'Redirect from,Redirect to\n/old-lamp,/products/lamp\n/old-lamp,/collections/lighting\n/old-rug,/products/rug\n/old-rug,/collections/rugs\n/old-cup,/collections/cups\n/old-desk,/products/desk\n/old-desk,/collections/desks\n',
  ]);
  const sampleText = input => input.replace(/^\uFEFF/u,'').replace(/\r\n/gu,'\n').replace(/\n+$/u,'');
  const querySplitSample = 'Redirect from,Redirect to\n/index.php?p=about,/pages/about\n/index.php?p=contact,/pages/contact\n/index.php,/pages/home\n';
  const combinedMapSample = 'Redirect from,Redirect to\n/old-lamp,/products/lamp\n/old-rug,/products/rug';
  const sharedSample='Redirect from,Redirect to\n/retired-lamp,/\n/old-returns,/\n/rug-red,/products/rug\n/rug-blue,/products/rug';
  const publicExamples = [sharedSample, combinedMapSample, querySplitSample, sample, reviewedSample, seopressSample, shopifyLimitsSample, ...conflictSamples].map(sampleText);
  function isExample(input, extra) {
    if(input.length > 2048)return false;
    const text=sampleText(input);
    return publicExamples.includes(text) || (typeof extra==='string' && text===sampleText(extra));
  }

  // CSV record numbers include the header and blank records, not embedded line breaks.
  function records(input, separator = ',') {
    if (input.length > 2 * 1024 * 1024) throw Error('Please split this file into smaller batches (2 MiB maximum).');
    const s = input.replace(/^\uFEFF/, '');
    const rows = [];
    let fields = [], v = '', quoted = false, closed = false;
    const bad = () => Error('Malformed CSV quoting in record ' + (rows.length + 1) + '.');
    const field = () => {
      fields.push(v); v = ''; closed = false;
      if (fields.length > 64) throw Error('Too many columns. Please provide the redirects table only.');
    };
    const record = () => {
      field(); rows.push(fields); fields = [];
      if (rows.length > 10001) throw Error('Please use at most 10,000 data records per file.');
    };
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (quoted) {
        if (ch !== '"') v += ch;
        else if (s[i + 1] === '"') { v += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (ch === separator) field();
      else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && s[i + 1] === '\n') i++;
        record();
      } else if (ch === '"' && !v && !closed) quoted = true;
      else if (ch === '"' || closed) throw bad();
      else v += ch;
    }
    if (quoted) throw bad();
    if (fields.length || v || closed) record();
    return rows;
  }

  // Conservative graph: only literal, unambiguous paths get linked to one another.
  const local = s => s.startsWith('/') && !s.startsWith('//') && !/[\s\\?#\x00-\x1f\x7f]/u.test(s);
  // Browser URL parsing removes complete dot segments, including percent-encoded dots.
  const dotSegment = s => /\/(?:\.|%2e){1,2}(?=\/|$)/iu.test(s);
  const dotDetail = 'A browser can remove . or .. path segments, including encoded dots. Verify the intended path before import; this tool does not rewrite it.';
  // Documented literals only: never normalize a market subfolder, a slash,
  // letter case or encoded text into a Shopify source.
  const fixedShopifySources = new Set(['/products','/collections','/collections/all','/collections/vendors','/collections/types']);
  const shopifySourcePrefix = /^\/(?:apps|application|cart|carts|orders|services|shop)(?:\/|$)|^\/(?:a|community|tools)\//u;
  // A format hint, never an importer: plugin matching rules are not equivalent to Shopify paths.
  function resemblesSeoPress(input) {
    const first = input.match(/^[^\r\n]{1,8192}(?=\r|\n|$)/u);
    if (!first) return false;
    for (const separator of [';', ',']) {
      let row;
      try { [row] = records(first[0], separator); } catch { continue; }
      if (!row || row.length !== 9) continue;
      const [source, target, code, active, query, , , regex, audience] = row;
      if (source && /^(?:https?:\/\/|$)/i.test(target) && /^(301|302|307|410|451)$/.test(code)
          && ['', 'yes'].includes(active) && ['exact_match', 'without_param', 'with_ignored_param'].includes(query)
          && ['', 'yes'].includes(regex) && ['both', 'only_logged_in', 'only_not_logged_in'].includes(audience)) return true;
    }
    return false;
  }
  function hasHeadersWith(input, separator) {
    const first = input.match(/^[^\r\n]{1,8192}(?=\r|\n|$)/u);
    if (!first) return false;
    let row;
    try { [row] = records(first[0], separator); } catch { return false; }
    if (!row || row.length<2)return false;
    const names=row.map(s=>s.trim().toLowerCase());
    return ['redirect from','redirect to'].every(k=>names.filter(n=>n===k).length===1);
  }
  // Compare exact multisets, not positions or a comma-joined string.
  const headingKey=cols=>JSON.stringify([...cols].sort());
  const merchantSheet='a merchant sign-off worksheet';
  const kitWorksheets = new Map([
    ['shared target,distinct sources,source record,old path,reason to consolidate','a shared destination review worksheet'],
    ['seopress record,old path,rule to preserve or review,proposed shopify destination,decision,include in shopify csv','a migration decision worksheet'],
    ['old path,candidate destinations,source csv records,approved target,merchant notes',merchantSheet],
    ['level,rule,record,from,to,detail','a findings report'],
    ['change,old path,baseline targets,revised targets','a revision comparison report'],
    ['change,old path,map version,target,csv record','a comparison source-record review'],
    ['source csv record,old path,proposed destination','a sign-off source-record review'],
    ['result,old path,approved target,revised targets','a sign-off comparison report'],
    ['result,old path,approved target,revised targets,worksheet record,next action','a sign-off comparison report'],
    ['source_url,approved_destination_url,observed_first_status_or_behavior,observed_final_url,result,checked_at_utc,next_action','a live launch verification worksheet'],
  ].map(([headings,label])=>[headingKey(headings.split(',')),label]));
  function readMap(input) {
    if (input.length <= 2 * 1024 * 1024 && resemblesSeoPress(input)) {
      const error=Error('This looks like a SEOPress rules file, not a Shopify redirect map. Do not just rename the first two columns: status, login, query and regex rules can change the result.');
      error.code='REDIRECT_SEOPRESS_RULES';
      throw error;
    }
    if (input.length <= 2 * 1024 * 1024 && hasHeadersWith(input, ';')) {
      const error=Error('The redirect headers use semicolons. This checker expects the comma-delimited Shopify template. Re-export a UTF-8 copy using commas; do not replace every semicolon in the file.');
      error.code='REDIRECT_SEMICOLON_HEADER';
      throw error;
    }
    if (input.length <= 2 * 1024 * 1024 && hasHeadersWith(input, '\t')) {
      const error=Error('The redirect headers use tabs (TSV). Export the spreadsheet as comma-delimited UTF-8 CSV; renaming a .tsv or .txt file to .csv does not convert it.');
      error.code='REDIRECT_TAB_HEADER';
      throw error;
    }
    const [header = [], ...body] = records(input);
    const cols = header.map(c => c.trim().toLowerCase());
    const worksheet = cols.length<=7 && kitWorksheets.get(headingKey(cols));
    if (worksheet) {
      const error=Error('This looks like '+worksheet+', not a Shopify redirect map. Keep it for review. Check the original map or a separate CSV with only the approved redirect pairs.');
      error.code='REDIRECT_REVIEW_ARTIFACT';
      error.merchantSheet=worksheet===merchantSheet;
      throw error;
    }
    const at = name => {
      const i = cols.indexOf(name);
      if (i < 0 || cols.lastIndexOf(name) !== i)
        throw Error('Expected one “Redirect from” and one “Redirect to” column in the first record.');
      return i;
    };
    const a=at('redirect from'),b=at('redirect to');
    // Match the full set of column names, including repeated optional names.
    // Do not interpret the next batch using the first batch's column order.
    const sorted=[...cols].sort();
    for(const [i,cells] of body.entries()){
      if(cells.length!==cols.length)continue;
      const names=cells.map(cell=>cell.trim().toLowerCase());
      if(!names.includes('redirect from')||!names.includes('redirect to'))continue;
      if(names.every((name,j)=>name===cols[j]))
        throw Error('Record '+(i+2)+' repeats the CSV header. Keep a single header as the first record, then reopen the combined map. No partial report.');
      if(names.sort().every((name,j)=>name===sorted[j]))
        throw Error('Record '+(i+2)+' repeats the CSV header in a different column order. Align the following batch with the first header before combining. Do not just delete this header. No partial report.');
    }
    return {header,body,a,b};
  }
  function check(input, options) {
    const {header,body,a,b}=readMap(input);
    const issues = [], groups = new Map(), excluded = new Set();
    const queryGroups = new Map(), queryTests = [];
    let count = 0;
    const add = (r, level, rule, detail) => {
      const issue = { ...r, level, rule, detail };
      issues.push(issue);
      return issue;
    };
    body.forEach((cells, i) => {
      if (cells.length === 1 && !cells[0].trim()) return;
      count++;
      const r = { record: i + 2, from: cells[a] || '', to: cells[b] || '' };
      if (cells.length !== header.length || !r.from.trim() || !r.to.trim()) {
        add(r, 'Error', 'Incomplete record', 'Match the header column count and fill both URL cells.');
        excluded.add(r.from); return;
      }
      if (!local(r.from)) {
        const finding = add(r, 'Review', 'Source outside scope', 'Graph checks need a store-relative source path without spaces, query or fragment.');
        // A separate what-if check only. Never add a query URL to the path graph.
        const q = r.from.indexOf('?');
        if (q > 0 && !/[\s\\#\x00-\x1f\x7f]/u.test(r.from)) {
          const path = r.from.slice(0,q);
          if (local(path) && !dotSegment(path)) {
            if (!queryGroups.has(path)) queryGroups.set(path, []);
            queryGroups.get(path).push(finding);
          }
        }
        return;
      }
      if (dotSegment(r.from)) {
        add(r, 'Review', 'Source has a dot segment', dotDetail); return;
      }
      if (fixedShopifySources.has(r.from) || shopifySourcePrefix.test(r.from)) {
        add(r, 'Review', 'Restricted Shopify source', 'This Redirect from path matches a documented Shopify restriction. Keep it out of the import until the store owner confirms how to handle that source.');
        // Retain the paper trail for duplicate/conflict review, but do not
        // treat this source as a usable edge when explaining a chain.
        excluded.add(r.from);
      }
      if (r.from.endsWith('.html') && r.from.slice(0,-5)===r.to) {
        add(r, 'Review', 'Shopify treats .html pair as one URL', 'Do not rely on a Shopify redirect from this .html URL to the same path without the suffix.');
        excluded.add(r.from);
      }
      if (!groups.has(r.from)) groups.set(r.from, new Map());
      const targets = groups.get(r.from);
      if (!targets.has(r.to)) targets.set(r.to, []);
      targets.get(r.to).push(r);
      if (!local(r.to))
        add(r, 'Review', 'Destination outside scope', 'Check this value manually. Absolute URLs, queries and fragments are not followed.');
      else if (dotSegment(r.to)) add(r, 'Review', 'Destination has a dot segment', dotDetail);
    });
    if (!count) throw Error('The CSV contains a header but no redirect records.');
    for (const [path, rows] of queryGroups) {
      const bare = groups.get(path);
      const sources = new Set(rows.map(row => row.from));
      const targets = new Set(rows.map(row => row.to));
      if (bare) {
        sources.add(path);
        for (const target of bare.keys()) targets.add(target);
      }
      if (sources.size < 2 || targets.size < 2) continue;
      if(options?.queryTests){
        // Include bare controls and repeated rows, without changing findings or graph scope.
        const requests = bare ? rows.concat([...bare.values()].flat()) : rows.slice();
        requests.sort((a,b)=>a.record-b.record);
        queryTests.push({path, requests});
      }
      const first = bare ? bare.values().next().value[0].record : rows[0].record;
      for (const row of rows) {
        row.rule = 'Query removal would merge routes';
        row.detail = 'Same path: '+sources.size+' distinct sources, '+targets.size+' destinations. '+
          (bare ? 'Bare path at record ' : 'First query at record ')+first+
          '. Keep the full requests for manual testing. Not included in graph checks.';
      }
    }
    const edges = new Map();
    for (const [src, targets] of groups) {
      for (const [dst, rows] of targets) {
        if (targets.size > 1)
          for (const r of rows) add(r, 'Error', 'Conflicting targets', 'Choose one destination for this source.');
        for (const r of rows.slice(1)) add(r, 'Review', 'Duplicate pair', 'Same pair as record ' + rows[0].record + '; keep only one.');
        if (targets.size === 1 && !excluded.has(src) && local(dst) && !dotSegment(dst)) edges.set(src, rows[0]);
      }
    }
    const done = new Set(), cycles = new Map();
    for (const src of edges.keys()) {
      const seen = new Set();
      let p = src;
      while (edges.has(p) && !done.has(p) && !seen.has(p)) {
        seen.add(p); p = edges.get(p).to;
      }
      if (seen.has(p)) {
        // One shared record sequence per cycle. Incoming paths are not loop members.
        const records = [];
        let n = p;
        do {
          const edge = edges.get(n);
          cycles.set(n, {records, offset:records.length});
          records.push(edge.record);
          n = edge.to;
        } while (n !== p);
      }
      for (const n of seen) done.add(n);
    }
    // Memoize the end of each literal chain instead of tracing common suffixes repeatedly.
    const endings = new Map();
    function ending(start) {
      const trail = [];
      let path = start;
      while (!endings.has(path) && !cycles.has(path) && edges.has(path)) {
        trail.push(path);
        path = edges.get(path).to;
      }
      let found = endings.get(path) || {
        type: cycles.has(path) ? 'loop' : groups.has(path) || excluded.has(path) ? 'unresolved' : 'terminal',
        path, hops: 0
      };
      while (trail.length) {
        found = {type:found.type,path:found.path,hops:found.hops+1};
        endings.set(trail.pop(),found);
      }
      return found;
    }
    const forReport = path => path.length > 160 ? path.slice(0,159) + '…' : path;
    for (const [src, r] of edges) {
      if (cycles.has(src)) {
        const {records,offset} = cycles.get(src);
        const size = records.length;
        if (size === 1) {
          add(r, 'Error', 'Self redirect', 'Record '+r.record+' points to its own source. Confirm whether this path should stay live without a redirect.');
          continue;
        }
        // Bound each row even for one 10,000-record cycle.
        const trace = [];
        for (let i=0; i<=Math.min(size,8); i++) trace.push(records[(offset+i)%size]);
        const detail = size+'-hop loop. Records: '+trace.join(' → ')+(size>8?' → …':'')+
          '. Confirm which page should stay live before changing the loop.';
        const finding=add(r, 'Error', 'Redirect loop', detail);
        if(options?.loopNavigation)finding.nextLoopRecord=trace[1];
      }
      else if (groups.has(r.to) || excluded.has(r.to)) {
        const end = ending(src), path = forReport(end.path);
        const detail = end.type === 'loop' ? 'CSV chain enters a loop at ' + path + ' (record ' + edges.get(end.path).record + '). Resolve the loop before shortening it.'
          : end.type === 'unresolved' ? 'CSV chain stops at ' + path + ' because its next destination cannot be resolved. Check its records before shortening it.'
          : 'CSV chain ends at ' + path + ' after ' + end.hops + ' hops. Verify this destination on the store before shortening it.';
        const finding=add(r,'Review','Another hop',detail);
        if(options?.loopNavigation&&end.type==='loop')finding.nextLoopRecord=edges.get(end.path).record;
        if(options?.conflictNavigation&&end.type==='unresolved'&&groups.get(end.path)?.size>1)
          finding.conflictSource=end.path;
      }
    }
    issues.sort((x, y) => (x.level === 'Review') - (y.level === 'Review') || x.record - y.record);
    const result = {count, issues};
    if(options?.queryTests)result.queryTests=queryTests;
    if(!options?.sharedTargets)return result;
    // Count distinct direct sources in the existing eligible graph, not CSV rows
    // or resolved chain endings. This context does not change issue or offer counts.
    const byTarget=new Map();
    for(const r of edges.values()){
      if(r.from===r.to)continue;
      if(!byTarget.has(r.to))byTarget.set(r.to,[]);
      byTarget.get(r.to).push(r);
    }
    const shared=[...byTarget.values()].filter(list=>list.length>1)
      .sort((a,b)=>b.length-a.length||a[0].record-b[0].record);
    return {...result, shared};
  }
  function queryTestReport(groups){
    return asCsv([['Path without query','Source record','Request type','Original request','Proposed destination',
      'Observed final URL','Final HTTP status','Expected page content confirmed?','Decision or notes'],
      ...groups.flatMap(({path,requests})=>requests.map(r=>[
        path,r.record,r.from===path?'Bare control':'With query',r.from,r.to,'','','','']))]);
  }
  function sharedReport(shared){
    return asCsv([['Shared target','Distinct sources','Source record','Old path','Reason to consolidate'],
      ...shared.flatMap(list=>list.map(r=>[r.to,list.length,r.record,r.from,'']))]);
  }

  function asCsv(rows) {
    const quote = x => {
      let s = String(x);
      if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    return '\uFEFF' + rows.map(r => r.map(quote).join(',')).join('\r\n');
  }
  function countSummary(records, issues) {
    // Only rule labels and severity assigned by check(), never CSV values.
    const byRule = new Map();
    let errors = 0;
    for (const {rule, level} of issues) {
      byRule.set(rule, (byRule.get(rule) || 0) + 1);
      if (level === 'Error') errors++;
    }
    return {records, flaggedRecords:new Set(issues.map(i => i.record)).size,
      errors, reviews:issues.length-errors, byRule:Object.fromEntries(byRule)};
  }
  function report(issues) {
    const keys = ['level', 'rule', 'record', 'from', 'to', 'detail'];
    return asCsv([keys, ...issues.map(r => keys.map(k => r[k]))]);
  }
  function collectTargets(input, label, trace) {
    try {
      const {header,body,a,b}=readMap(input), found=new Map();
      body.forEach((cells,i)=>{
        if(cells.length===1 && !cells[0].trim())return;
        const source=cells[a],target=cells[b];
        if(cells.length!==header.length || !source || !target?.trim())throw Error('Incomplete record '+(i+2)+'.');
        if(!local(source) || dotSegment(source))throw Error('Record '+(i+2)+' needs a literal store-relative source without dot segments, queries or fragments. Use the main checker for review.');
        if(/[\x00-\x1f\x7f]/u.test(target))throw Error('Record '+(i+2)+' has control characters in the destination. Check the original cell.');
        if(!found.has(source))found.set(source,trace?new Map():new Set());
        const targets=found.get(source);
        if(trace){
          if(!targets.has(target))targets.set(target,[]);
          targets.get(target).push(i+2);
        }else targets.add(target);
      });
      return found;
    }catch(error){throw Error(label+': '+error.message);}
  }
  function compare(before,after,trace=false,includeRepeats=false) {
    if(includeRepeats)trace=true;
    const repeats=[];
    const baseline=collectTargets(before,'Baseline',trace),revision=collectTargets(after,'Revised map',trace);
    if(!baseline.size)throw Error('Baseline: choose a map with at least one redirect record.');
    const rows=[];
    for(const source of new Set([...baseline.keys(),...revision.keys()])){
      const previous=baseline.get(source),next=revision.get(source);
      // Compare only exact pairs present in both files. A deleted pair
      // is not evidence of duplicate cleanup, even if it appeared twice.
      if(includeRepeats && previous && next){
        for(const [target,original] of previous){
          const revised=next.get(target);
          if(revised && original.length!==revised.length)
            repeats.push({original,revised});
        }
      }
      let kind;
      if(!next)kind='Removed';
      else if(next.size>1)kind='Multiple revised targets';
      else if(!previous)kind='Added';
      else if(previous.size!==next.size || !previous.has(next.keys().next().value))kind='Target changed';
      if(!kind)continue;
      const row={kind,source,before:[...(previous?.keys()||[])],after:[...(next?.keys()||[])]};
      if(trace){
        const sourceRecords=targets=>[...(targets||[])].flatMap(([target,records])=>
          records.map(record=>({target,record}))).sort((a,b)=>a.record-b.record);
        row.beforeRecords=sourceRecords(previous);
        row.afterRecords=sourceRecords(next);
      }
      rows.push(row);
    }
    return {baseline:baseline.size,revision:revision.size,rows,...(includeRepeats?{repeats}:{})};
  }
  function compareReport(rows) {
    return asCsv([['Change','Old path','Baseline targets','Revised targets'],...rows.map(r=>[r.kind,r.source,r.before.join('\n'),r.after.join('\n')])]);
  }
  function requiredCoverage(approved,before,after) {
    // Only the explicit one-column format opts out of target verification.
    const pathsOnly=/^\uFEFF?(?:Old path|"Old path")(?:\r|\n|$)/i.test(approved);
    const required=pathsOnly?new Map():collectTargets(approved,'Approved inventory',true),
      baseline=collectTargets(before,'Baseline',false),revision=collectTargets(after,'Revised map',true);
    if(pathsOnly){
      const rows=records(approved);
      for(let i=1;i<rows.length;i++){
        const [source]=rows[i];
        if(rows[i].length===1&&!source.trim())continue;
        if(rows[i].length!==1||!local(source)||dotSegment(source))
          throw Error('Old path inventory: record '+(i+1)+' needs one store-relative path without dot segments, queries or fragments.');
        if(!required.has(source))required.set(source,new Map([[null,[]]]));
        required.get(source).get(null).push(i+1);
      }
      if(!required.size)throw Error('Old path inventory: include at least one path.');
    }
    if(!required.size)throw Error('Approved inventory: include at least one approved path and destination.');
    const counts={matched:0,absent_both:0,dropped:0,different:0,conflict:0},details=[];
    for(const [source,intents] of required) {
      if(intents.size!==1)throw Error('Approved inventory: conflicting approved destinations at records '+
        [...intents.values()].flat().sort((a,b)=>a-b).slice(0,8).join(', ')+'. Decide the destination before checking coverage.');
      const [[wanted,records]]=intents,actual=revision.get(source);
      const state=!actual?(baseline.has(source)?'dropped':'absent_both'):
        actual.size>1?'conflict':(pathsOnly||actual.has(wanted))?'matched':'different';
      counts[state]++;
      if(state!=='matched')details.push({
        state,approvedRecords:records,revisionRecords:actual?[...actual.values()].flat().sort((a,b)=>a-b):[]
      });
    }
    return {required:required.size,counts,details,...(pathsOnly?{pathsOnly:true}:{})};
  }
  function coverageReport(details,pathsOnly=false) {
    return asCsv([['finding',pathsOnly?'old path CSV records':'approved CSV records','revised CSV records'],
      ...details.map(d=>[d.state,d.approvedRecords.join(' '),d.revisionRecords.join(' ')])]);
  }
  function compareSourceReport(rows) {
    const output=[['Change','Old path','Map version','Target','CSV record']];
    for(const row of rows)for(const [version,records] of [['Baseline',row.beforeRecords],['Revision',row.afterRecords]])
      for(const {target,record} of records)output.push([row.kind,row.source,version,target,record]);
    return asCsv(output);
  }
  const pilotMaxRecords=500, pilotMaxFlagged=20;
  function pilotLimitReasons(count, affected){
    const reasons=[];
    if(count>pilotMaxRecords)reasons.push(count+' records (limit '+pilotMaxRecords+')');
    if(affected>pilotMaxFlagged)reasons.push(affected+' flagged records (limit '+pilotMaxFlagged+')');
    return reasons;
  }
  function reviewScope(count, issues) {
    const affected = new Set(issues.map(item => item.record)).size;
    const reasons = pilotLimitReasons(count,affected);
    const incomplete = new Set(issues.filter(item=>item.rule==='Incomplete record').map(item=>item.record)).size;
    if(incomplete) reasons.push(incomplete+' incomplete '+(incomplete===1?'record':'records')+' (both URL cells and matching column counts are required)');
    return {affected, incomplete, pilotFits: reasons.length===0, reasons};
  }
  return { check, countSummary, queryTestReport, sample, sharedSample, sharedReport, querySplitSample, reviewedSample, seopressSample, shopifyLimitsSample, conflictSamples, isExample, report, reviewScope, pilotLimitReasons, compare, compareReport, compareSourceReport, requiredCoverage, coverageReport,
    records, collectTargets, asCsv, comparableSource: source=>local(source)&&!dotSegment(source) };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RedirectQA;
