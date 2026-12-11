'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { zipMembers } = require('./epub-opf-fixture.cjs');
const out = path.resolve(process.argv[2] || 'public/collections/print');
const pkg = 'http://schemas.openxmlformats.org/package/2006';
const office = 'http://schemas.openxmlformats.org/officeDocument/2006';
const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const part = 'word/document.xml';
const first = 'The box is sealed.';
const second = 'The label is ready.';
const run = text => '<w:r><w:t>' + text + '</w:t></w:r>';
// Zero spacing makes a hard paragraph and a soft line break visually similar.
const para = contents => '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr>' + contents + '</w:p>';
const types = '<Types xmlns="' + pkg + '/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Override PartName="/' + part + '" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const rel = '<Relationships xmlns="' + pkg + '/relationships">' +
  '<Relationship Id="rId1" Type="' + office + '/relationships/officeDocument" Target="' + part + '"/></Relationships>';

for (const [kind, body] of [
  ['separate', para(run(first)) + para(run(second))],
  ['soft-break', para(run(first) + '<w:r><w:br/></w:r>' + run(second))],
]) {
  const source = '<w:document xmlns:w="' + word + '"><w:body>' + body +
    '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
  fs.writeFileSync(path.join(out, 'pdf-prose-paragraph-' + kind + '.docx'),
    zipMembers([['[Content_Types].xml', types, 8], ['_rels/.rels', rel, 8], [part, source, 8]], { path: part }));
}
