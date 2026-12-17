'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./exp-commerce.js');
const commerce=new Map(globalThis.KitPack.map(t=>[t.id,t]));
require('./exp-print.js');
const print=new Map(globalThis.KitPack.map(t=>[t.id,t]));
require('./exp-media.js');
const media=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const fixture=t=>Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));

test('inbound coverage uses integer arithmetic and distinguishes unknown from zero risk',()=>{
 const t=commerce.get('sku-inbound-coverage-gap'),x=fixture(t);
 assert.equal(t.run({...x,stock:'14'}),'Whole days of stock at observed average: 9\nUnits required until receipt (rounded up): 14\nEstimated shortfall before receipt: 0');
 assert.match(t.run({...x,sold:'0'}),/not estimated/);
 assert.match(t.run({...x,arrival:'0'}),/shortfall before receipt: 0/);
 assert.throws(()=>t.run({...x,stock:'12.5'}),/whole number/);
 assert.throws(()=>t.run({...x,days:'0'}),/whole number/);
});

test('variant axis audit retains row identity and matches ASCII group IDs case-insensitively',()=>{
 const t=commerce.get('merchant-variant-axis-gaps'),{src}=fixture(t);
 assert.match(t.run({src:src.replace('TE2\tTEE','TE2\ttee')}),/Line 3: missing size/);
 assert.match(t.run({src:src.replace('\nTE2','\n\nTE2')}),/Line 4: missing size/);
 assert.throws(()=>t.run({src:src.replace('TE2','TE1')}),/duplicate/);
 assert.throws(()=>t.run({src:src.replace('Blue\t','Blue')}),/expected 6 cells/);
 const csv='\uFEFFtitle,gender,id,item_group_id,age_group\r\n"Red,\r\nlarge",unisex,001,Hat,adult\r\nBlue,,002,HAT,';
 assert.match(t.run({src:csv}),/Line 4: missing gender, age_group/);
 assert.match(t.run({src:csv.replace('HAT','HAT2')}),/Variant groups checked: 0/);
 assert.throws(()=>t.run({src:csv.replace('title','gender')}),/distinct/);
 assert.throws(()=>t.run({src:csv.replace('large"','large')}),/malformed/);
 assert.throws(()=>t.run({src:'id,item_group_id,title\nx,g,red'}),/Include color/);
 const rows='id,item_group_id,size\n'+Array.from({length:2000},(_,i)=>i+',g,M').join('\n');
 assert.match(t.run({src:rows}),/Rows to review: 0/);
 assert.throws(()=>t.run({src:rows+'\n2000,g,S'}),/2,000/);
});

test('revision review handles renumbering, timing and differing cue counts separately',()=>{
 const t=media.get('srt-revision-ignore-numbers'),{old}=fixture(t);
 const next=old.replace(/^1/,'99').replace('02,020','02,021');
 assert.match(t.run({old,next}),/Cue position 1: timing, number also changed/);
 assert.match(t.run({old,next}),/start 0 ms, end \+1 ms, duration \+1 ms/);
 const shifted=old.replace('01,000','01,100').replace('02,020','02,120');
 assert.match(t.run({old,next:shifted}),/start \+100 ms, end \+100 ms, duration 0 ms/);
 assert.match(t.run({old,next:old.replace(/^1/,'99')}),/Number-only changes: 1\nTiming or text changed: 0/);
 assert.throws(()=>t.run({old,next:old.split('\n\n')[0]}),/Cue counts differ/);
 assert.throws(()=>t.run({old,next:old.replace('02,020','01,000')}),/end must be after start/);
});

test('revision review reports a shortened overlapping cue without treating the overlap as an error',()=>{
 const t=media.get('srt-revision-ignore-numbers');
 const old='1\n00:00:00,000 --> 00:00:01,500\nLeft microphone.\n\n2\n00:00:00,200 --> 00:00:02,000\nRight microphone.';
 const next=old.replace('01,500','00,200').replace(/^1/,'11').replace('\n2\n','\n12\n');
 const result=t.review({old,next});
 assert.match(result.text,/Number-only changes: 1\nTiming or text changed: 1/);
 assert.match(result.text,/start 0 ms, end -1300 ms, duration -1300 ms/);
 assert.deepEqual(result.changes.map(row=>row.position),[1]);
 assert.doesNotMatch(t.reviewCsv({old,next}),/microphone/);
});

test('revision findings keep positions and exact times without dialogue or renumbering-only rows',()=>{
 const t=media.get('srt-revision-ignore-numbers'),{old,next}=fixture(t);
 const [header,row,last]=t.reviewCsv({old,next}).split('\r\n');
 assert.equal(header,'cue_position,baseline_number,revision_number,timing_changed,text_changed,baseline_start_ms,baseline_end_ms,revision_start_ms,revision_end_ms');
 assert.equal(row,'2,2,20,false,true,4000,5100,4000,5100');
 assert.equal(last,'');
 assert.equal(t.reviewCsv({old,next:old.replace(/^1/,'00099')}),header+'\r\n');
 assert.match(t.reviewCsv({old,next:old.replace(/^1/,'001').replace('02,020','02,021')}),/\r\n1,1,001,true,false,1000,2020,1000,2021\r\n$/);
 assert.throws(()=>t.validateFile('next','1\n00:00:03,000 --> 00:00:02,000\nToo short.'),/Revision block 1: end must be after start/);
});

test('revision review labels only exact plain-text rewraps without excluding findings or changing CSV',()=>{
 const t=media.get('srt-revision-ignore-numbers');
 const cue=(body,end='02,000')=>'1\n00:00:01,000 --> 00:00:'+end+'\n'+body;
 const old=cue('Meet me at the gate.');
 const next=cue('Meet me at\nthe gate.');
 assert.match(t.run({old,next}),/Timing or text changed: 1\nCue position 1: text layout \(line breaks only\)$/);
 assert.match(t.reviewCsv({old,next}),/\r\n1,1,1,false,true,1000,2000,1000,2000\r\n$/);
 assert.match(t.run({old,next:cue('Meet me\nat the gate.','02,100')}),/timing, text layout \(line breaks only\)\n  Revision minus baseline: start 0 ms, end \+100 ms, duration \+100 ms/);
 for(const [before,after] of [
  ['One two','One\n two'],['中文','中\n文'],['One two','One\nthree'],
  ['— One two','— One\ntwo'],['<i>One two</i>','<b>One\ntwo</b>'],
  ['One\u200E two','One\u200E\ntwo'],['One two','One\n-two']
 ])assert.match(t.run({old:cue(before),next:cue(after)}),/Cue position 1: text$/);
 assert.match(t.run({old:next,next:next.replace(/\n/g,'\r\n')}),/Timing or text changed: 0$/);
});

test('whole-cue wraps preserve findings without hiding changed emphasis or speaker markers',()=>{
 const t=media.get('srt-revision-ignore-numbers');
 const {italicWrap,italicSpan}=t.quickDemos;
 for(const pair of [italicWrap,italicSpan]){
  assert.equal(t.isFictionalRun(pair),true);
  assert.match(t.reviewCsv(pair),/1,1,1,false,true,1000,2000,1000,2000/);
 }
 assert.match(t.run(italicSpan),/position 1: text$/);
 for(const tag of ['i','b','u']){
  const change=s=>s.replace(/i>/g,tag+'>');
  assert.match(t.run({old:change(italicWrap.old),next:change(italicWrap.next)}),/text layout/);
 }
 for(const prefix of ['— ','<b>','{x}','<i>']){
  const edit=s=>s.replace('Meet',prefix+'Meet');
  const pair={old:edit(italicWrap.old),next:edit(italicWrap.next)};
  assert.equal(t.isFictionalRun(pair),false);
  assert.match(t.run(pair),/position 1: text$/);
 }
});

test('shot-edge distance treats exact edges separately and retains before/after sign',()=>{
 const t=media.get('srt-shot-edge-distance'),x=fixture(t);
 assert.match(t.run({...x,window:'20'}),/\+20 ms/);
 assert.match(t.run({...x,window:'19'}),/Nearby offsets: 0/);
 assert.match(t.run({...x,cuts:'00:00:02,040'}),/-20 ms/);
 assert.throws(()=>t.run({...x,cuts:'00:00:62,000'}),/Cut entry 1/);
});

test('Remotion cut handoff is inclusive at one frame and exports only signed edge findings',()=>{
 const t=media.get('srt-shot-edge-distance'),x=t.shotChangeExample;
 const header='cue_position,edge,offset_ms\r\n';
 assert.equal(t.run(x),'Edges checked: 4\nExact cut matches: 1\nNearby offsets: 1\nCue position 1 end: -40 ms from nearest cut');
 assert.equal(t.reviewCsv(x),header+'1,end,-40\r\n');
 assert.equal(t.reviewCsv({...x,window:'39'}),header);
 assert.equal(t.reviewCsv({...x,cuts:'00:00:01,940\n00:00:02,000'}),header+'1,end,20\r\n');
 assert.equal(t.reviewCsv({...x,cuts:'00:00:01,920\n00:00:02,000'}),header+'1,end,40\r\n');
 assert.equal(t.reviewCsv({...x,src:x.src.replace('Earlier line','Private dialogue.').replace(/^1/,'678')}),header+'1,end,-40\r\n');
 assert.doesNotThrow(()=>t.validateFile('src',x.src));
 assert.throws(()=>t.validateFile('src','not an SRT'),/Input block 1/);
});

test('page size audit swaps axes only for quarter turns and respects inclusive tolerance',()=>{
 const t=print.get('pdf-page-size-outliers'),x=fixture(t);
 assert.equal(t.run({...x,tolerance:'0.01'}),t.expected);
 assert.match(t.run({...x,tolerance:'0.009'}),/Outliers: 3/);
 assert.match(t.run({...x,pages:x.pages.replace('210.01\t90','210.01\t0')}),/Page 2: 297 × 210.01/);
 assert.throws(()=>t.run({...x,pages:x.pages.replace('210.01\t90','210.01\t45')}),/quarter-turn/);
 assert.throws(()=>t.run({...x,pages:x.pages.replace('\n3\t','\n01\t')}),/unique positive/);
});

test('loudness comparison distinguishes both-outside from disagreement and retains bounds',()=>{
 const t=media.get('lufs-meter-verdict-compare'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,src:'clip\tmeter_a\tmeter_b\nX\t-20.9\t-17.9'}),/disagreements: 0/);
 assert.match(t.run({...x,src:'clip\tmeter_a\tmeter_b\nX\t-20.901\t-17.9'}),/A outside, B inside/);
 assert.throws(()=>t.run({...x,min:'-17'}),/Minimum cannot exceed/);
 assert.throws(()=>t.run({...x,src:x.src.replace('C\t','A\t')}),/unique clip key/);
});

test('SKU review compares numeric text beyond machine integer precision without merging exact-only groups',()=>{
 const t=commerce.get('sku-leading-zero-match-review'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.equal(t.run({supplier:'008\nABC',store:'008\nABC'}),'Cross-file padded SKU groups to review: 0');
 assert.match(t.run({supplier:'09007199254740993\n000',store:'9007199254740993\n0'}),/groups to review: 2/);
 assert.match(t.run({supplier:'008\n\n008',store:'8'}),/lines 1, 3/);
 assert.match(t.run({supplier:'0007',store:'7'}),/One row per side; different spelling/);
 assert.match(t.run({supplier:'0007\n7',store:'7\n007'}),/Ambiguous after padding removal \(2 supplier, 2 store rows\)/);
 assert.match(t.run({supplier:'008\n\n008',store:'8'}),/Ambiguous after padding removal \(2 supplier, 1 store rows\)/);
 assert.throws(()=>t.run({supplier:' 08',store:'8'}),/surrounding whitespace/);
});

test('SKU handoff exports stable redacted positions without raw padded identifiers',()=>{
 const t=commerce.get('sku-leading-zero-match-review');
 const input={supplier:'\ufeff00912345\r\n\r\n912345\r\n00912345\r\n00123\r\n=PRIVATE',store:'912345\n00912345\n00123'};
 assert.match(t.run(input),/00912345/);
 assert.equal(t.reviewCsv(input),[
  'review_group,source,input_line,issue',
  '1,supplier,1,leading_zero_collision','1,supplier,3,leading_zero_collision','1,supplier,4,leading_zero_collision',
  '1,store,1,leading_zero_collision','1,store,2,leading_zero_collision','',
 ].join('\r\n'));
 assert.equal(t.reviewCsv({supplier:'008\n008',store:'008'}),'review_group,source,input_line,issue\r\n');
 assert.throws(()=>t.reviewCsv({supplier:' 08',store:'8'}),/surrounding whitespace/);
});

test('SKU metrics exclude published example columns while honoring exact digits and duplicate count',()=>{
 const t=commerce.get('sku-leading-zero-match-review');
 const input={supplier:'\ufeffALPHA\r\n8\r\n\r\n0007\r\n008\r\n',store:'0012345'};
 for(const [side,csv] of Object.entries(t.qsvSampleFiles))
  assert.equal(t.qsvSampleColumns[side],csv.split('\n').slice(1).map(row=>row.split(',')[0]).join('\n'));
 assert.equal(t.isFictionalRun(t.qsvSampleColumns),true);
 assert.equal(t.isFictionalRun(input),true);
 assert.equal(t.isFictionalRun({supplier:'924',store:'008\nALPHA\n7'}),true);
 assert.equal(t.isFictionalRun({supplier:'924',store:'8\nALPHA\n7'}),false);
 assert.equal(t.isFictionalRun({...input,supplier:input.supplier+'008\n'}),false);
});

test('chapter audit compares rational times exactly and detects overlap with nonadjacent ends',()=>{
 const t=media.get('ffprobe-chapter-boundary-audit'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 const chapters=[{time_base:'1/3',start:0,end:3},{time_base:'1/9',start:1,end:2},{time_base:'1/2',start:1,end:2}];
 const src=JSON.stringify({chapters});
 assert.equal(t.run({duration:'1',src}),'Chapters checked: 3\nFindings: 2\nChapter 2: overlaps chapter 1\nChapter 3: overlaps chapter 1');
 assert.match(t.run({duration:'0.999999',src}),/Chapter 3: ends after final audio/);
 assert.throws(()=>t.run({duration:'1',src:src.replace('1/3','1/0')}),/positive rational/);
});
test('chapter file validation and findings share original positions and preserve exact times',()=>{
 const t=media.get('ffprobe-chapter-boundary-audit'),x=fixture(t);
 const heading='chapter_position,issue,related_chapter_position,start_seconds_numerator,end_seconds_numerator,seconds_denominator,audio_duration_us\r\n';
 const chapters=JSON.parse(x.src).chapters.map(c=>({...c,tags:{title:'=PRIVATE title'}}));
 const src=JSON.stringify({chapters,format:{filename:'private.m4b'}});
 assert.equal(t.run({...x,src}),t.expected);
 assert.equal(t.normalizeExample('src',src),t.normalizeExample('src',x.src));
 assert.equal(t.reviewCsv({...x,src}),heading+'3,overlap,2,21060,42325,1000,42242000\r\n3,past_audio_end,,21060,42325,1000,42242000\r\n');
 assert.equal(t.reviewCsv({...x,src:JSON.stringify({chapters:chapters.slice(0,2)})}),heading);
 assert.throws(()=>t.validateJsonFile('src',JSON.stringify({streams:[]})),/chapters array/);
 assert.throws(()=>t.validateJsonFile('src',src.replace('1/1000','0/1000')),/Chapter 1/);
});

test('poster seam reviews inclusive margin and distinct coordinate axes',()=>{
 const t=print.get('poster-seam-artwork-review'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,buffer:'1.999'}),/Zones to review: 1/);
 assert.match(t.run({...x,seams:x.seams.replace('X\t198','Y\t198')}),/Photo caption\): Y 198 mm, Y 200 mm/);
 assert.throws(()=>t.run({...x,seams:x.seams.replace('198','600')}),/inside the poster/);
 assert.throws(()=>t.run({...x,zones:x.zones.replace('280\t65','700\t65')}),/ordered bounds/);
});

test('WooCommerce axis review joins explicit disabled parent and variant references only',()=>{
 const t=commerce.get('woo-disabled-variation-axis-audit'),x=fixture(t);
 const variants='parent\tvariant\tattribute\nMUG\tMUG-S\tsize';
 const run=rows=>t.run({parents:'parent\tattribute\tused_for_variations\n'+rows,variants});
 assert.match(run('MUG\tcolor\t1'),/attributes: 0\nReferences missing a parent decision: 1\nVariant line 2 \(MUG-S\): size has no matching parent decision for MUG$/);
 assert.match(run('MUG\tsize\t1'),/attributes: 0\nReferences missing a parent decision: 0$/);
 assert.match(run('MUG\tsize\t0'),/attributes: 1\nReferences missing a parent decision: 0\nVariant line 2 .*disabled on parent line 2$/);
 assert.match(t.run({...x,variants:x.variants+'\nMUG\tM1\tsize\nMUG\tM2\tsize\nHAT\tH2\tSize'}),/attributes: 1\nReferences missing a parent decision: 3/);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,variants:x.variants.replace('COAT-S\tsize','COAT-S\tSize')}),/attributes: 0/);
 assert.throws(()=>t.run({...x,parents:x.parents+'\nCOAT\tsize\t1'}),/duplicate key/);
 assert.throws(()=>t.run({...x,parents:x.parents.replace('size\t0','size\tno')}),/explicit 0 or 1/);
});

test('scan reference map preserves input order and never assigns a new index to a removed page',()=>{
 const t=print.get('scan-removed-page-reference-map'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.equal(t.run({pages:'4',removed:'1, 3',refs:'4 1 2 2'}),'Page count after confirmed removals: 2\nOld 4 → new 2\nOld 1 → removed\nOld 2 → new 1\nOld 2 → new 1');
 assert.throws(()=>t.run({...x,removed:'3-5, 4'}),/appears more than once/);
 assert.throws(()=>t.run({...x,removed:'1-12'}),/retain at least one page/);
 assert.throws(()=>t.run({...x,refs:'13'}),/Reference 1/);
});

test('subsampled crop keeps the proposed alternative inside the requested bounds',()=>{
 const t=media.get('subsampled-crop-grid-review'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.equal(t.run({...x,grid:'1x1'}),'Requested crop is on the supplied grid.');
 assert.match(t.run({...x,box:'1,1,2,2'}),/No positive-size/);
 assert.throws(()=>t.run({...x,box:'100,0,1920,1080'}),/fit inside/);
});

test('crop distinguishes an inward trim from an exact ratio and a shifted selection',()=>{
 const t=media.get('subsampled-crop-grid-review');
 const check=(box,grid='2x2')=>t.run({frame:'1920x1080',grid,box});
 assert.match(check('1,2,4,4'),/components: x\n.*2, 2, 2, 4\n.*1:1.*\n.*2, 2, 2, 2$/);
 assert.equal(check('2,2,4,4'),'Requested crop is on the supplied grid.');
 assert.match(check('658,4,603,1072'),/9:16.*\n.*662, 12, 594, 1056$/);
 assert.match(check('1,1,6,6'),/preserves/);
 assert.match(check('0,0,3,2'),/No exact-ratio/);
});

test('exhaustive small rectangles: exact-ratio alternative is maximal, closest and inside',()=>{
 const t=media.get('subsampled-crop-grid-review');
 for(const grid of ['2x1','2x2','4x1']){
  const [gx,gy]=grid.split('x').map(Number);
  for(let x=0;x<4;x++)for(let y=0;y<2;y++)for(let w=1;w<=12;w++)for(let h=1;h<=10;h++){
   const out=t.run({frame:'20x12',grid,box:[x,y,w,h].join(',')});
   if(out.startsWith('Requested')){assert.equal(x%gx+y%gy+w%gx+h%gy,0);continue;}
   const options=[];
   for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++){
    if(i%gx||j%gy)continue;
    for(let a=gx;i+a<=x+w;a+=gx)for(let b=gy;j+b<=y+h;b+=gy)
     if(a*h===b*w)options.push({box:[i,j,a,b],area:a*b,d:(2*i+a-2*x-w)**2+(2*j+b-2*y-h)**2});
   }
   options.sort((a,b)=>b.area-a.area||a.d-b.d);
   if(!options.length)assert.match(out,/No (positive-size|exact-ratio)/);
   else assert.equal([...out.matchAll(/height\): ([\d, ]+)/g)].at(-1)[1],options[0].box.join(', '));
  }
 }
});

test('SDH review keeps source cue positions and does not export dialogue or guess speaker names',()=>{
 const t=media.get('sdh-voiceover-marker-review'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 const report=t.run({...x,src:x.src.replace('ALEX: We','OTHER: We')});
 assert.match(report,/Cues to review: 2/);
 assert.doesNotMatch(report,/door|OTHER|Closing theme/);
 assert.throws(()=>t.run({...x,speakers:'ALEX\nALEX'}),/unique plain/);
});

test('OCR coverage notes never collapse a missing record, unknown text, and verified absence',()=>{
 const t=print.get('ocr-sidecar-page-coverage'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,src:x.src.replace('4\tunknown','4\tno')}),/Page 4: no text recorded/);
 assert.throws(()=>t.run({...x,src:x.src.replace('4\tunknown','3\tunknown')}),/unique physical/);
 assert.throws(()=>t.run({...x,pages:'3'}),/in range/);
 assert.equal(t.reviewCsv(x),'physical_page,review_state\r\n2,pdf_only\r\n3,sidecar_only\r\n4,unverified_text_presence\r\n5,missing_observation\r\n');
 assert.equal(t.reviewCsv({...x,src:x.src.replace('4\tunknown','4\tno')}).split('\r\n')[3],'4,neither_text_layer');
 assert.equal(t.reviewCsv({pages:'1',src:x.src.split('\n').slice(0,2).join('\n')}),'physical_page,review_state\r\n');
 assert.throws(()=>t.reviewCsv({...x,pages:'3'}),/in range/);
});

test('OCRmyPDF merged skip marker spans two physical pages, not two chunks',()=>{
 const t=print.get('ocr-sidecar-page-coverage'),x=t.quickDemos.ocrMergedRange;
 assert.deepEqual(t.ocrMergeSidecar.split('\f'),['Page one','[OCR skipped on page(s) 2-3]','Page four']);
 assert.equal(t.reviewCsv(x),'physical_page,review_state\r\n2,pdf_only\r\n3,pdf_only\r\n');
 assert.equal(t.isFictionalRun({...x,src:'\ufeff'+x.src.replaceAll('\n','\r\n')+'\r\n'}),true);
 assert.equal(t.isFictionalRun({...x,pages:'5'}),false);
});

test('PDF revision trim comparison aligns offsets relative to each media box exactly',()=>{
 const t=print.get('pdf-trim-overlay-origin-review'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,revMedia:'100 0 324 316',revTrim:'116 8 316 308'}),/x\/y: -6, 0 pt/);
 assert.match(t.run({...x,revTrim:'16 8 215.999999 308'}),/Trim sizes differ/);
 assert.throws(()=>t.run({...x,revTrim:'-1 8 216 308'}),/fit inside MediaBox/);
});

test('duplex stacking never assumes unmatched sides other than a confirmed final blank',()=>{
 const t=print.get('two-pass-scan-stacking-plan'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,order:'same'}),/Output 2: back pass page 1/);
 assert.equal(t.run({fronts:'1',backs:'0',order:'reversed',omitted:'yes'}),'Output pages: 1\nOutput 1: front pass page 1');
 assert.throws(()=>t.run({...x,omitted:'no'}),/Counts do not match/);
});

test('SVG viewport review uses CSS conversion and compares against inclusive tolerance before display rounding',()=>{
 const t=print.get('svg-import-scale-review'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,svgWidth:'72pt',previewWidth:'25.39'}),/declared 25.4 mm; observed 25.39 mm; within tolerance/);
 assert.match(t.run({...x,svgWidth:'1px',previewWidth:'0.255'}),/declared 0.264583 mm; observed 0.255 mm; within tolerance/);
 assert.match(t.run({...x,previewUnits:'in',previewWidth:'1.000390',previewHeight:'1.9685'}),/observed 1.000390 in; within tolerance/);
 assert.match(t.run({...x,previewUnits:'in',previewWidth:'1.000394',previewHeight:'1.9685'}),/observed 1.000394 in; outside tolerance/);
 assert.throws(()=>t.run({...x,previewUnits:'in',previewWidth:'1.0000001'}),/up to six decimal/);
 assert.throws(()=>t.run({...x,previewUnits:'cm'}),/Choose millimetres or inches/);
 assert.throws(()=>t.run({...x,svgWidth:'100%'}),/absolute length/);
});
test('PDFjet example distinguishes the measured point-sized rectangle from the inch-sized control',()=>{
 const t=print.get('svg-import-scale-review'),x={...fixture(t),svgWidth:'96px',svgHeight:'48px',previewUnits:'in'};
 const compare=(previewWidth,previewHeight)=>t.reviewCsv({...x,previewWidth,previewHeight});
 assert.equal((compare('1.333333','0.666667').match(/outside_tolerance/g)||[]).length,2);
 assert.equal((compare('1','0.5').match(/within_tolerance/g)||[]).length,2);
});
test('SVG legacy density requires both explicit pixel axes to disagree with 96 and agree with 90',()=>{
 const t=print.get('svg-import-scale-review'),x={...fixture(t),svgWidth:'90px',svgHeight:'180px',previewWidth:'25.4',previewHeight:'50.8'};
 assert.match(t.run(x),/Both pixel axes fit 90 px\/in rather than 96 px\/in/);
 assert.match(t.run({...x,previewUnits:'in',previewWidth:'1',previewHeight:'2'}),/Both pixel axes fit/);
 for(const override of [{previewHeight:'47.625'},{previewHeight:'50.811'},{svgHeight:'50.8mm'},{tolerance:'4'}])
  assert.doesNotMatch(t.run({...x,...override}),/Both pixel axes fit/);
 assert.equal(t.reviewCsv(x),'axis,declared_mm,observed,observed_unit,result,hint\r\nwidth,23.8125,25.4,mm,outside_tolerance,both_fit_90_px_per_in\r\nheight,47.625,50.8,mm,outside_tolerance,both_fit_90_px_per_in\r\n');
});

test('RSS chapter review ignores hidden title and never leaks supplied titles or URLs in the report',()=>{
 const t=media.get('podcast-rss-chapters-readiness'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 const src=JSON.stringify({version:'1.2.0',chapters:[{startTime:0,toc:false},{startTime:0,title:'Private title',url:'https://user:secret@example.org/'},{startTime:120,title:'Outro'}]});
 const out=t.run({...x,src});
 assert.match(out,/Chapter 2: duplicate startTime/);
 assert.match(out,/Chapter 3: startTime must be numeric/);
 assert.doesNotMatch(out,/Private title|secret|no visible title/);
 assert.throws(()=>t.run({...x,src:'{"chapters": []}'}),/version string/);
});

test('payout tie-out detects offsetting row mismatches and supports signed fee credits',()=>{
 const t=commerce.get('payout-itemized-net-tieout'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,bank:'116.99'}),/Bank amount minus reported total: -0.01/);
 assert.match(t.run({...x,bank:'116.99'}),/Bank result: The entered bank amount and the supplied reported total differ\./);
 const clean=t.run({bank:'300.00',src:'row_id\tgross\tfee\treported_net\nA\t100.00\t0.00\t100.00\nB\t200.00\t0.00\t200.00'});
 assert.match(clean,/Bank result: Amounts agree for the rows supplied\./);
 assert.match(clean,/does not verify payout membership, export completeness, or bank receipt/);
 const rowsOnly=t.run({...x,bank:''});
 assert.match(rowsOnly,/Rows with net discrepancies: 2[\s\S]*Bank comparison: not run/);
 assert.doesNotMatch(rowsOnly,/Bank amount minus/);
 assert.match(rowsOnly,/Bank result: Not checked; no bank amount was supplied\./);
 assert.match(t.run({...x,bank:'0'}),/Bank amount minus reported total: -117.00/);
 assert.throws(()=>t.run({...x,bank:'117,00'}),/Bank amount: use a signed amount/);
 assert.equal(t.isFictionalRun({...x,bank:''}),true);
 assert.equal(t.reviewCsv({...x,bank:''}),t.reviewCsv(x));
 assert.match(t.run({bank:'-0.01',src:'row_id\tgross\tfee\treported_net\nA\t-0.03\t-0.02\t-0.01'}),/discrepancies: 0/);
 assert.throws(()=>t.run({...x,src:x.src.replace('SALE-2','SALE-1')}),/unique row ID/);
 assert.equal(t.reviewCsv(x),'source_line,issue\r\n2,calculated_net_above_reported\r\n3,calculated_net_below_reported\r\n');
 const gap='\uFEFF'+x.src.replace('\nSALE-2','\n\nSALE-2').replace(/\n/g,'\r\n');
 assert.equal(t.normalizeExample('src',gap),t.normalizeExample('src',x.src));
 assert.match(t.reviewCsv({...x,src:gap}),/4,calculated_net_below_reported/);
 assert.throws(()=>t.validateTsvFile('src','row_id\tgross\tfee\treported_net\n'),/at least one/);
});

test('customer allocation audit separates unallocated and over-allocated payments',()=>{
 const t=commerce.get('receipt-allocation-leftover-review'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,applied:'payment_id\tinvoice_id\tapplied'}),/Payments to review: 3/);
 assert.throws(()=>t.run({...x,applied:x.applied+'\nP1\tI1\t1'}),/duplicate payment\/invoice/);
 assert.throws(()=>t.run({...x,applied:x.applied.replace('P2\tI3','P4\tI3')}),/missing from/);
});

test('blackdetect review subtracts all approved spans and rejects absence as proof',()=>{
 const t=media.get('blackdetect-approved-interval-review'),x=fixture(t);
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,allowed:'0,13\n13,16'}),/Unapproved portions: 0/);
 assert.match(t.run({...x,allowed:'none'}),/Log line 1: 0–1 s/);
 assert.throws(()=>t.run({...x,src:'FFmpeg produced nothing'}),/does not prove/);
 assert.throws(()=>t.run({...x,src:'black_start:1 black_end:n/a'}),/decimal seconds/);
 const header='log_line,start_seconds,end_seconds,duration_seconds\r\n';
 assert.equal(t.reviewCsv({...x,src:'private.mxf\n\n'+x.src}),header+'4,12.25,13,0.75\r\n4,14.5,15,0.5\r\n');
 assert.equal(t.reviewCsv({...x,allowed:'0,16'}),header);
 assert.throws(()=>t.reviewCsv({...x,src:'no intervals'}),/does not prove/);
});

test('blackdetect keeps elapsed clock boundaries exact; never interprets frame timecode as seconds',()=>{
 const t=media.get('blackdetect-approved-interval-review');
 const {gapMs,gapFrame,touch}=t.quickDemos;
 for(const x of [gapMs,gapFrame,touch])assert.ok(t.isFictionalRun(x));
 assert.match(t.reviewCsv(gapMs),/1,1,1\.001,0\.001\r\n$/);
 assert.match(t.reviewCsv(gapFrame),/1,1,1\.04,0\.04\r\n$/);
 assert.deepEqual(t.compare(touch).notes,[]);
 assert.deepEqual(t.compare({src:'black_start:3723 black_end:3724',allowed:'01:02:03.000001,3724'}).notes,[[1,'3723','3723.000001','0.000001']]);
 for(const bad of ['00:00:01:01','00:60:00','00:00:60','00:00:01.1234567','00:01','00:00:01;15'])assert.throws(()=>t.compare({...touch,allowed:'0,'+bad}));
 assert.throws(()=>t.compare({...touch,src:'black_start:00:00:00 black_end:2'}));
});

test('OCR presence does not prove text agreement; validate file structure separately from delivery length',()=>{
 const t=print.get('ocr-sidecar-page-coverage'),{bothPresent,pdfUnknown}=t.quickDemos;
 assert.ok(t.isFictionalRun(bothPresent));
 assert.equal(t.reviewCsv(bothPresent),'physical_page,review_state\r\n');
 assert.equal(t.reviewCsv(pdfUnknown),'physical_page,review_state\r\n1,unverified_text_presence\r\n');
 t.validateTsvFile('src',bothPresent.src.replace('1','12'));
 assert.throws(()=>t.validateTsvFile('src',t.ocrMergeSidecar),/header/);
 assert.throws(()=>t.validateTsvFile('src',bothPresent.src.split('\n')[0]),/at least one/);
 assert.throws(()=>t.validateTsvFile('src',bothPresent.src+'\n1\tyes\tno'),/unique/);
});
