'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {zipMembers}=require('../../ops/epub-opf-fixture.cjs');
require('./free-zip-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='zip-delivery-case-collision-review');
const fixture=Object.fromEntries(tool.fields.map(([key,,sample])=>[key,sample]));

test('fictional archive and destination distinguish four collision types',()=>{
  assert.equal(tool.run(fixture),tool.expected);
  assert.match(tool.run({...fixture,entries:tool.clearFixture}),/Findings: 0\./);
  assert.ok(tool.isFictionalRun({...fixture,entries:tool.clearFixture,target:''}));
  assert.equal(tool.reviewCsv(fixture),'source,line,other_source,other_line,issue_code\r\narchive,2,archive,1,folded_file_path\r\narchive,3,archive,4,file_directory_path\r\narchive,5,destination,1,existing_folded_path\r\narchive,6,destination,2,existing_same_path\r\n');
});
test('NFC, exact duplicates, unsafe paths and both cross-list file-directory directions retain physical coordinates',()=>{
  const entries='Privaté/data\n\nPrivate\u0301/data\nPrivaté/data\nManual/file\nPaper\n../outside';
  const target='MANUAL\n\nPAPER/another';
  const report=tool.reviewCsv({entries,target});
  assert.match(report,/archive,3,archive,1,folded_file_path/);
  assert.match(report,/archive,4,archive,1,same_file_path/);
  assert.match(report,/archive,5,destination,1,existing_file_directory_path\r\narchive,6,destination,3,existing_file_directory_path/);
  assert.match(report,/archive,7,,,unsupported_path/);
  assert.doesNotMatch(report,/Privat|outside|Manual|Paper/i);
  assert.match(tool.run({entries:'Résumé\nrésumé\nÅ\nå'}),/Findings: 1\./);
});
test('metadata read preserves order and repeats and refuses ambiguous non-ASCII encoding',async()=>{
  const bytes=zipMembers([['One','1',0],['é','2',8],['One','3',0]]);
  assert.equal(await tool.readZipNames(new Blob([bytes])),'One\né\nOne');
  const central=bytes.readUInt32LE(bytes.length-6),second=central+46+3;
  bytes.writeUInt16LE(0,second+8);
  await assert.rejects(tool.readZipNames(new Blob([bytes])),/not explicitly marked UTF-8/);
});
test('independent checklist distinguishes aliases, absence, exact duplicates and checklist mistakes without leaking names',()=>{
  const entries='index.html\ndocuments/Guide.txt\ndocuments/Guide.txt\nmanual/';
  const expectedPaths='index.html\n\ndocuments/Guide.txt\ndocuments/guide.txt\nmanual\nindex.html\n../private';
  assert.match(tool.run({entries,expectedPaths}),/Expected paths present exactly once: 1 of 4 valid unique file paths/);
  const report=tool.reviewCsv({entries,expectedPaths});
  assert.equal(report,'source,line,other_source,other_line,issue_code\r\narchive,3,archive,2,same_file_path\r\nexpected,3,archive,2,expected_multiple_entries\r\nexpected,4,archive,2,expected_alias_only\r\nexpected,5,,,expected_missing_file\r\nexpected,6,expected,1,expected_repeated_path\r\nexpected,7,,,expected_unsupported_path\r\n');
  assert.throws(()=>tool.run({entries,expectedPaths:'p\n'.repeat(2001)}),/2,000 physical lines/);
});
test('folded directory aliases are reported even if every complete file path is distinct',async()=>{
  const bytes=zipMembers([
    ['Private-Docs/A.txt','a',0],['private-docs/B.txt','b',0],['private-docs/C.txt','c',0],
  ]);
  const entries=await tool.readZipNames(new Blob([bytes]));
  const report=tool.reviewCsv({entries});
  assert.equal(report,'source,line,other_source,other_line,issue_code\r\narchive,2,archive,1,folded_directory_path\r\n');
  assert.match(tool.run({entries}),/distinct archive directory names match/);
  assert.doesNotMatch(report,/private-docs|a\.txt/i);
  assert.match(tool.run({entries:'Private-Docs/A.txt\nPrivate-Docs/B.txt\nPrivate-Docs/'}),/Findings: 0\./);
  assert.equal(tool.reviewCsv({entries:'Pack/Sub/A.txt\npack/sub/B.txt'}).match(/folded_directory_path/g).length,1);
  assert.ok(tool.isFictionalRun({entries:'Docs/A.txt\ndocs/B.txt'}));
});
test('a delivery folder can alias a destination folder without any equal full file paths',()=>{
  const entries='Docs/Sub/guide.txt';
  const target='Docs/Sub/old.txt\ndocs/sub/readme.txt';
  assert.equal(tool.reviewCsv({entries,target}),
    'source,line,other_source,other_line,issue_code\r\narchive,1,destination,2,existing_folded_directory_path\r\n');
  assert.match(tool.run({entries,target}),/differently spelled directory/);
  assert.match(tool.run({entries,target:'Docs/Sub/old.txt'}),/Findings: 0\./);
  assert.match(tool.run({entries:'Docs/\nDocs/new.txt',target:'docs/old.txt'}),
    /Findings: 1\./);
});
test('an ordinary empty ZIP gets a ZIP-specific import error',async()=>{
  await assert.rejects(tool.readZipNames(new Blob([zipMembers([])])),/ZIP contains no member names/);
});
test('published fixture pair separates exact checklist coverage from filename collisions',async()=>{
  for(const [kind,rows] of Object.entries(tool.linkedDeliveryFixtures)){
    const entries=await tool.readZipNames(new Blob([zipMembers(rows.map(([path,body])=>[path,body,0]))]));
    const input={entries,expectedPaths:tool.linkedDeliveryExpected};
    assert.ok(tool.isFictionalRun(input));
    assert.match(tool.run(input),new RegExp('present exactly once: '+(kind==='both'?2:1)+' of 2'));
    assert.match(tool.reviewCsv(input),kind==='both'?/folded_file_path/:/expected_alias_only/);
  }
});
test('directory-only delivery does not read as a passed file check',async()=>{
  const entries=await tool.readZipNames(new Blob([zipMembers([['Folder/','',0]])]));
  const report=tool.run({entries});
  assert.match(report,/No supported archive file entries were checked/);
  assert.doesNotMatch(report,/Findings: 0/);
  assert.match(tool.run({entries:'Folder/\nfolder/'}),/Findings: 1\./);
});
test('unsupported checklist does not show a vacuous exact coverage total',()=>{
  const input={entries:'guide.txt',expectedPaths:'section/\n\n../not-a-file'};
  const report=tool.run(input);
  assert.match(report,/No supported expected file paths were checked/);
  assert.doesNotMatch(report,/present exactly once: 0 of 0/);
  assert.match(tool.reviewCsv(input),/expected,1,,,expected_unsupported_path\r\nexpected,3,,,expected_unsupported_path/);
});

test('first differing part of a file alias explains the comparison without publishing names',()=>{
  const input={entries:'\nprivate/café.csv\r\nprivate/cafe\u0301.csv',target:'private/CAFé.csv',expectedPaths:'\nPrivate/cafe\u0301.csv'};
  const result=tool.run(input);
  assert.match(result,/archive line 3 vs archive line 2: .*part 2 \(Unicode NFC\)/);
  assert.match(result,/archive line 2 vs destination line 1: .*part 2 \(ASCII letter case\)/);
  assert.match(result,/archive line 3 vs destination line 1: .*part 2 \(Unicode NFC \+ ASCII letter case\)/);
  assert.match(result,/expected line 2 vs archive line 2: .*part 1 \(ASCII letter case\)/);
  assert.doesNotMatch(result+tool.reviewCsv(input),/private|caf/i);
  assert.doesNotMatch(tool.reviewCsv(input),/First difference/);
  assert.doesNotMatch(tool.run({entries:'x\nx\nDocs/a\ndocs/b'}),/First difference/);
});
