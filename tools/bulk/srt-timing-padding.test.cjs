const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./media.js');
const get=id=>globalThis.KitPack.find(t=>t.id===id);
const webvtt=get('srt-webvtt-export');
const text='Café & tea.  \n你好';
const cue='1\r\n \t00:00:01,000  -->\t00:00:02,000\t \r\n'+text;

test('speaker prefixes and line breaks survive overlap and a minute boundary',()=>{
 const fs=require('node:fs'), path=require('node:path');
 const dir=path.resolve(__dirname,'../../public/caption-preflight');
 const srt=fs.readFileSync(path.join(dir,'speaker-minute-overlap.srt'),'utf8');
 const vtt=fs.readFileSync(path.join(dir,'speaker-minute-overlap.vtt'),'utf8');
 assert.equal(webvtt.run({src:srt})+'\n',vtt);
});

test('plain SRT payload is escaped exactly once and matches the public WebVTT fixture',()=>{
 const fs=require('node:fs'), path=require('node:path');
 const dir=path.resolve(__dirname,'../../public/caption-preflight');
 const raw=fs.readFileSync(path.join(dir,'literal-punctuation-raw.vtt'),'utf8').trimEnd().split('\n').at(-1);
 const expected=fs.readFileSync(path.join(dir,'literal-punctuation-escaped.vtt'),'utf8');
 const twice=fs.readFileSync(path.join(dir,'literal-punctuation-double-escaped.vtt'),'utf8');
 const output=webvtt.run({src:'1\n00:00:01,000 --> 00:00:03,000\n'+raw})+'\n';
 assert.equal(output,expected);
 assert.notEqual(output,twice);
});

test('timing-line padding is ignored without trimming caption lines',()=>{
 assert.equal(webvtt.run({src:cue}),'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nCafé &amp; tea.  \n你好');
 assert.equal(get('subtitle-offset-copy').run({src:cue,offset:500}),'1\n00:00:01,500 --> 00:00:02,500\n'+text);
});

test('genuine timing faults still stop the conversion',()=>{
 for(const invalid of ['00:00:02,000 position:10%','00:00:02,00','00:00:62,000'])
  assert.throws(()=>webvtt.run({src:cue.replace('00:00:02,000',invalid)}),/Use HH:MM:SS,mmm/);
 assert.throws(()=>webvtt.run({src:cue.replace('00:00:02,000','00:00:01,000')}),/Cue duration must be positive/);
});

test('WebVTT accepts multiple and space-filled separator lines',()=>{
 const second='47\r\n00:00:02,000 --> 00:00:03,000\r\nEnd.';
 assert.equal(webvtt.run({src:cue+'\r\n \t\r\n\r\n'+second}),
  'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nCafé &amp; tea.  \n你好\n\n00:00:02.000 --> 00:00:03.000\nEnd.');
});

test('WebVTT reports block position, not the printed cue number, without partial output',()=>{
 const second='47\r\n00:00:02,00 --> 00:00:03,000\r\nEnd.';
 assert.throws(()=>webvtt.run({src:cue+'\r\n\r\n'+second}),{
  message:'Cue block 2: Use HH:MM:SS,mmm. No WebVTT was created.'
 });
});

test('the last caption line keeps its original trailing text with CRLF and blank separators',()=>{
 const src='\uFEFF1\r\n00:00:00,000 --> 00:00:01,000\r\n  Café & tea  \t\u00a0\r\n \t\r\n';
 assert.equal(webvtt.run({src}),'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\n  Café &amp; tea  \t\u00a0');
});

test('pasted null characters fail with a block-specific explanation',()=>{
 assert.throws(()=>webvtt.run({src:cue+'\n\n47\n00:00:02,000 --> 00:00:03,000\nBefore\0after'}),
  {message:'Cue block 2: Caption contains a null character. No WebVTT was created.'});
});
