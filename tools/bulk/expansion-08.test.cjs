'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const tools=new Map();
for(const pack of ['commerce','print','media']){
 require('./exp-'+pack+'.js');
 for(const t of globalThis.KitPack)tools.set(t.id,t);
}
const samples=id=>{
 const t=tools.get(id),x=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
 assert.equal(t.run(x),t.expected);
 return [t,x];
};
test('shipping uses explicit no-class key and exact zone/class pair',()=>{
 const [t,x]=samples('woo-flat-rate-class-coverage');
 assert.match(t.run({...x,configured:'zone\tclass'}),/missing explicit class cost: 4/);
 assert.match(t.run({...x,configured:x.wanted}),/missing explicit class cost: 0/);
 assert.throws(()=>t.run({...x,configured:'zone\tclass\nUK\tbulky\nUK\tbulky'}),/duplicate/);
 assert.throws(()=>t.run({...x,wanted:'zone\tclass\nUK\t'}),/nonblank/);
});
test('page labels distinguish blank, missing, case and leading zeros',()=>{
 const [t,x]=samples('pdf-export-page-label-check');
 assert.match(t.run({...x,wanted:'physical_page\tlabel\n1\t',observed:'physical_page\tlabel\n1\t'}),/to review: 0/);
 assert.match(t.run({...x,wanted:'physical_page\tlabel\n1\t',observed:'physical_page\tlabel'}),/no observed row; expected \(blank\)/);
 assert.match(t.run({...x,wanted:'physical_page\tlabel\n2\t01',observed:'physical_page\tlabel\n2\t1'}),/expected "01", observed "1"/);
 assert.throws(()=>t.run({...x,wanted:'physical_page\tlabel\n1\ta\n1\tb'}),/unique/);
 assert.doesNotThrow(()=>t.validateTsvFile('observed','\uFEFFphysical_page\tlabel\r\n1\t\r\n'));
 assert.doesNotThrow(()=>t.validateTsvFile('observed','physical_page\tlabel'));
 assert.throws(()=>t.validateTsvFile('wanted','physical_page\tlabel'),/at least one expected/);
 assert.throws(()=>t.validateTsvFile('observed','physical_page\tlabel\n2'),/one label cell/);
 assert.match(t.run({...x,pageCount:'6'}),/Independent page count supplied: 6[\s\S]*Positions to review: 4[\s\S]*Page 6: absent from both/);
 assert.match(t.run({...x,pageCount:'5'}),/Positions to review: 3/);
 assert.throws(()=>t.run({...x,pageCount:'4'}),/Page 5 is above/);
 for(const pageCount of ['0','2001','1.5','1e2'])assert.throws(()=>t.run({...x,pageCount}),/1 to 2,000/);
});
test('bag review only checks selected custom tags with exact path spelling',()=>{
 const [t,x]=samples('bagit-custom-tag-coverage');
 assert.match(t.run({...x,listed:x.inventory}),/not listed: 0/);
 assert.match(t.run({...x,listed:x.inventory.toUpperCase()}),/not listed: 2/);
 assert.throws(()=>t.run({...x,listed:'data\/file'}),/outside data/);
 assert.throws(()=>t.run({...x,listed:'metadata\/..\/readme.txt'}),/bag-relative/);
});
test('raw tag manifests decode literal percent once and never treat payload entries as tags',()=>{
 const [t]=samples('bagit-custom-tag-coverage');
 const x=t.rawSample,hex='A'.repeat(64);
 assert.match(t.run(x),/Expected tag paths not listed: 1\nNot listed: "metadata\/source.xml"/);
 assert.match(t.run({...x,inventory:'notes/X%2F.txt',listed:hex+'\t notes/X%252F.txt'}),/not listed: 0/);
 assert.throws(()=>t.run({...x,listed:hex+'  notes/X%2F.txt'}),/percent escaping/);
 assert.throws(()=>t.run({...x,listed:hex+'  notes/X%0a.txt'}),/line breaks/);
 assert.throws(()=>t.run({...x,listed:hex+'  data/picture.mxf'}),/outside data/);
 assert.throws(()=>t.run({...x,listed:'1234  metadata/source.xml'}),/64 hexadecimal/);
 assert.throws(()=>t.run({...x,listed:hex+'  metadata/a\n'+hex+'  metadata/a'}),/duplicate exact path/);
 assert.throws(()=>t.run({...x,listed:''}),/no entries/);
});
test('tag findings retain physical inventory lines without exposing paths or hashes',()=>{
 const [t]=samples('bagit-custom-tag-coverage');
 const x={...t.rawSample,inventory:'\uFEFFnotes/100% reviewed.txt\r\n\r\n=private.xml\r\nother.xml\r\n'};
 assert.match(t.run(x),/Not listed: "=private\.xml" \(inventory line 3\)/);
 assert.equal(t.reviewCsv(x),'inventory_line,issue\r\n3,not_listed\r\n4,not_listed\r\n');
 assert.equal(t.reviewCsv({...x,inventory:'notes/100% reviewed.txt'}),'inventory_line,issue\r\n');
 assert.throws(()=>t.reviewCsv({...x,listed:'bad'}),/64 hexadecimal/);
});
test('audio readback exposes missing language, extra tracks and invalid ordering',()=>{
 const [t,x]=samples('ffprobe-audio-order-handoff');
 const observed=streams=>JSON.stringify({streams});
 assert.match(t.run({planned:'language\tchannels\nund\t2',observed:observed([{index:3,channels:2}])}),/missing or unsupported tag/);
 assert.match(t.run({planned:'language\tchannels\neng\t6',observed:x.observed}),/Track 2 \(stream 3\): not in plan/);
 assert.match(t.run({...x,observed:observed([])}),/missing from report/);
 assert.throws(()=>t.run({...x,observed:observed([{index:4,channels:2},{index:4,channels:6}])}),/strictly increasing/);
});

test('root tag manifests cannot be expected or supplied as tag entries',()=>{
 const [t,x]=samples('bagit-custom-tag-coverage');
 for(const path of ['tagmanifest-sha256.txt','tagmanifest-sha512.txt','tagmanifest-md5.txt']){
  assert.throws(()=>t.run({...x,inventory:'note.txt\n\n'+path}),/Inventory line 3: a tag manifest/);
  assert.throws(()=>t.run({...x,listed:path}),/Manifest line 1: a tag manifest/);
  assert.throws(()=>t.reviewCsv({...t.rawSample,listed:'f'.repeat(64)+'  '+path}),/Manifest line 1: a tag manifest/);
 }
 const inventory='manifest-sha256.txt\nmetadata/tagmanifest-sha256.txt\ntagmanifest-sha256.txt.bak';
 assert.match(t.run({...x,inventory,listed:inventory}),/not listed: 0/);
});
