'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-http-delivery.js','utf8')+'\nglobalThis.KitPack',{URL})
  .find(t=>t.id==='canonical-header-html-conflict-check');
const url='https://example.invalid/product/?private=not-in-report';
const run=(html='',links='')=>tool.run({url,html,links});
test('catches default home and page-specific declarations without repeating URLs',()=>{
  const result=tool.run(Object.fromEntries(tool.fields.map(([key,,value])=>[key,value])));
  assert.equal(result,tool.expected);
  assert.doesNotMatch(run('/','<'+url+'>; rel=canonical'),/example\.invalid|not-in-report/);
});
test('keeps URL query and path distinctions and notes relative inputs',()=>{
  assert.match(run('?private=not-in-report','<'+url+'>; rel="CANONICAL"'),/^Several declarations agree[\s\S]*relative reference resolved/);
  assert.match(run('/product?private=not-in-report','<'+url+'>; rel=canonical'),/^Conflicting/);
  assert.match(run('/product/?private=another','<'+url+'>; rel=canonical'),/^Conflicting/);
  assert.match(run('//cdn.example.invalid/product/',''),/different origin/);
});
test('parses commas in targets and quoted parameters without inventing links',()=>{
  const a='<https://example.invalid/a,b>; title="one, \\"two\\""; rel="alternate canonical"';
  const result=run('', 'Link: '+a+', </style.css>; rel=preload\nLink: <https://example.invalid/a,b>; rel=canonical');
  assert.match(result,/^Several declarations agree[\s\S]*Link line 2, entry 1: target 1/);
  assert.doesNotMatch(result,/entry 2/);
});
test('excludes non-comparable declarations instead of inventing targets',()=>{
  const result=run('/page#fragment\nhttps:/not-an-absolute-url\n<link rel="canonical">','</>; rel=canonical; anchor="/elsewhere", </de>; rel=canonical; hreflang=de');
  assert.match(result,/^No comparable[\s\S]*HTML line 3: skipped[\s\S]*anchor changes the link context[\s\S]*alternate-style attributes/);
});
test('rejects ambiguous or malformed captures without reflecting private values',()=>{
  assert.throws(()=>run('', '</>; rel=canonical; rel=other'),/Link line 1/);
  assert.throws(()=>run('', '</>; rel=canonical,'),/Link line 1/);
  assert.throws(()=>run('', 'Set-Cookie: private-secret'),{message:'Link line 1 is not a supported Link field value. Copy only Link headers, one per line.'});
  assert.throws(()=>tool.run({url:'//example.invalid/item',html:'/'}),/final absolute/);
  assert.throws(()=>tool.run({url:'https://name:secret@example.invalid/item',html:'/'}),/without a fragment or credentials/);
});
test('position export labels shared groups and skipped candidates without copying private values',()=>{
  const csv=tool.reviewCsv({url,html:'\n'+url+'\n/private-list?token=secret',
    links:'</style.css>; rel=preload, <'+url+'>; rel=canonical\n</>; rel=canonical; anchor="/private"\n</de>; rel=canonical; hreflang=de\n</page#fragment>; rel=canonical'});
  assert.equal(csv,['source,input_line,link_entry,target_group,status,is_final_document',
    'html,2,,1,comparable,yes','html,3,,2,comparable,no','link,1,2,1,comparable,yes',
    'link,2,1,,anchor_context,','link,3,1,,alternate_attributes,','link,4,1,,invalid_target,',''].join('\r\n'));
  assert.equal(tool.reviewCsv({url,html:'',links:''}),'source,input_line,link_entry,target_group,status,is_final_document\r\n');
  assert.throws(()=>tool.reviewCsv({url,links:'Set-Cookie: private-secret'}),/Link line 1/);
});
