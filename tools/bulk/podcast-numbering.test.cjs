'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),vm=require('node:vm'),fs=require('node:fs');
const [tool]=vm.runInNewContext(fs.readFileSync(require.resolve('./free-podcast-numbering.js'),'utf8'));
const source=tool.fields[0][2],head=source.split('\n').slice(0,2).join('\n');
test('fixed example finds duplicate normalized numbers, missing serial and fractional tags',()=>{
 assert.equal(tool.run({src:source}),tool.expected);
 assert.equal(tool.reviewCsv({src:source}),'item,finding,first_item\r\n1,repeated_episode_in_season,1\r\n2,repeated_episode_in_season,1\r\n3,missing_serial_episode_number,\r\n7,invalid_episode_number,\r\n');
});
test('seasonless full entries stay separate and absent numbers are not flagged for episodic or unknown type',()=>{
 for(const mode of ['episodic','unspecified']){
  const src=head.replace('serial',mode)+'\n\t\t2\nfull\t\t02\nfull\t2\t2\nfull\t2\t\nbonus\t2\t2\n!\t1\t1';
  const result=tool.run({src});
  assert.match(result,/findings: 3/);
  assert.match(result,/Item 2: repeats an episode number with no explicit season/);
  assert.doesNotMatch(result,/Item 3:|Item 4:|Item 5:/);
  assert.match(result,/Item 6: could not read/);
 }
});
test('findings exclude original metadata and CSV includes all results',()=>{
 const src=head+'\n'+Array.from({length:102},()=> 'full\tPRIVATE\t').join('\n');
 assert.match(tool.run({src}),/First 100 findings shown/);
 const output=tool.reviewCsv({src});
 assert.equal(output.trimEnd().split('\r\n').length,205);
 assert.doesNotMatch(output,/PRIVATE/);
 assert.throws(()=>tool.run({src:head+'\nfull\t1'}),/exactly three/);
});
