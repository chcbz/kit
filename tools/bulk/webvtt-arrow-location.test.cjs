'use strict';
const test=require('node:test'), assert=require('node:assert/strict'),fs=require('node:fs');
require('./free-stream-delivery.js');
const tool=KitPack.find(t=>t.id==='webvtt-cue-payload-arrow-review');
const header='timing_line,payload_line,issue\r\n';
test('a literal entity and a raw arrow on one line are one payload finding',()=>{
 const source='WEBVTT\n\n00:00.000 --> 00:02.000\nFirst --&gt; second --> third\nOnly --&gt; here\n';
 assert.equal(tool.reviewCsv({source}),header+'3,4,raw_arrow_in_payload\r\n');
 assert.equal(tool.reviewCsv({source:source.replace('second -->','second --&gt;')}),header);
 assert.equal(tool.reviewCsv({source:source+'猫🎤 --> word\n'.repeat(80)}).trimEnd().split('\n').at(-1),'3,85,raw_arrow_in_payload');
});
test('the timing-shaped example needs a blank line, not an entity',()=>{
 const source=fs.readFileSync(__dirname+'/../../public/caption-preflight/webvtt-missing-cue-separator-example.vtt','utf8').replace(/\r\n/g,'\n');
 assert.equal(tool.reviewCsv({source}),header+'3,5,possible_missing_cue_separator\r\n');
 assert.match(tool.run({source}),/^Cue blocks scanned: 2\./);
 assert.equal(tool.run({source:source.replace('Head\n','Head\n\n')}),'Cue blocks scanned: 3. Payload lines with a raw arrow: 0.');
});
