'use strict';
const fs=require('node:fs');
const {join}=require('node:path');
const zip=require('./epub-opf-fixture.cjs');

const title='A Field Guide to Fictional Gardens';
const id='urn:uuid:520b4412-f9ed-4da7-ae34-5f68e4467057';
const opf=`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="pub-id">${id}</dc:identifier>
    <dc:title>${title}</dc:title>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">2026-12-06T00:00:00Z</meta>
  </metadata>
  <manifest>
    <item id="navigation" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
  </manifest>
  <spine toc="ncx"><itemref idref="chapter"/></spine>
</package>
`;
const nav=`<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
  <head><title>Contents</title></head>
  <body><nav epub:type="toc"><h1>Contents</h1><ol><li><a href="chapter.xhtml#arrival">Arrival</a></li></ol></nav></body>
</html>
`;
const chapter=`<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en" xml:lang="en">
  <head><title>Arrival</title></head>
  <body><h1 id="arrival">Arrival</h1><p>This is a fictional export inspection sample.</p></body>
</html>
`;
const ncx=caption=>`<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="en">
  <head>
    <meta name="dtb:uid" content="${id}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${caption}</text></docTitle>
  <navMap><navPoint id="arrival" playOrder="1"><navLabel><text>Arrival</text></navLabel><content src="chapter.xhtml#arrival"/></navPoint></navMap>
</ncx>
`;
for(const [slug,caption] of [['stale','fictional-gardens-export-final-02'],['control',title]]){
  const bytes=zip(opf,{members:[['EPUB/nav.xhtml',nav,8],['EPUB/chapter.xhtml',chapter,8],['EPUB/toc.ncx',ncx(caption),8]]});
  fs.writeFileSync(join(__dirname,'../public/collections/print/fictional-epub-title-'+slug+'.epub'),bytes);
}
