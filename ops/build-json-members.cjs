'use strict';
// Produce a standalone script on stdout, using exactly the browser's parser.
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8').replace(/\r\n/g,'\n');
const cli=read('ops/check-json-members.cjs'),lib=read('tools/bulk/free-json-handoff.js');
const marker="require('../tools/bulk/free-json-handoff.js');";
if(cli.split(marker).length!==2)throw Error('CLI entry point changed; update the standalone builder.');
const notice=read('LICENSE').trim().split('\n').map(s=>'// '+s).join('\n');
process.stdout.write(notice+'\n'+cli.replace(marker,()=>lib));
