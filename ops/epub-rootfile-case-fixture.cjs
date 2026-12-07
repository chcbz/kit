'use strict';
const archive=require('./epub-opf-fixture.cjs');
const path='OEBPS/Book.opf';
const opf=`<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">urn:uuid:d89e04aa-7a18-4a3e-8fd6-70b28460d5c8</dc:identifier>
    <dc:title>Fictional Cover and Rootfile</dc:title><dc:language>en</dc:language>
    <meta property="dcterms:modified">2026-12-06T00:00:00Z</meta>
    <meta name="cover" content="cover"/>
  </metadata>
  <manifest>
    <item id="cover" href="cover.svg" media-type="image/svg+xml" properties="cover-image"/>
    <item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  </manifest>
  <spine><itemref idref="chapter"/></spine>
</package>`;
const members=[
  ['OEBPS/cover.svg','<svg xmlns="http://www.w3.org/2000/svg" width="120" height="180" viewBox="0 0 120 180" role="img" aria-labelledby="cover-title"><title id="cover-title">Fictional cover: gold circle on navy</title><rect width="120" height="180" fill="#172554"/><circle cx="60" cy="90" r="33" fill="#fde68a"/></svg>',8],
  ['OEBPS/chapter.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" lang="en" xml:lang="en"><head><title>Test chapter</title></head><body><h1>Test chapter</h1><p>This book is a fictional rootfile reproduction.</p></body></html>',8],
  ['OEBPS/nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en"><head><title>Contents</title></head><body><nav epub:type="toc" id="toc"><h1>Contents</h1><ol><li><a href="chapter.xhtml">Test chapter</a></li></ol></nav></body></html>',8]
];
module.exports=(listed,mimeSecond=false)=>archive(opf,{path,listed,members,mimeSecond});
