'use strict';
const fs=require('node:fs');
const html=body=>'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en"><head><title>Stop at five</title></head><body>'+body+'</body></html>';
module.exports=tool=>{
 const opf=`<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="en">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">urn:uuid:f7a69f64-0824-48cf-9c0f-d8cd128a219a</dc:identifier>
<dc:title>Stop at five: a Media Overlay boundary test</dc:title>
<dc:language>en</dc:language><dc:creator>Hugh Chen</dc:creator>
<meta property="dcterms:modified">2026-12-16T00:00:00Z</meta>
<meta property="media:duration">00:00:09</meta>
<meta property="media:duration" refines="#overlay">00:00:09</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="page" href="Text/demo.xhtml" media-type="application/xhtml+xml" media-overlay="overlay"/>
<item id="overlay" href="Timing/switch.smil" media-type="application/smil+xml"/>
<item id="a" href="Audio/a.mp3" media-type="audio/mpeg"/>
<item id="b" href="Audio/b.mp3" media-type="audio/mpeg"/>
</manifest><spine><itemref idref="page"/></spine></package>`;
 return require('./epub-opf-fixture.cjs')(opf,{members:[
  ['EPUB/nav.xhtml',html('<nav epub:type="toc"><h1>Contents</h1><ol><li><a href="Text/demo.xhtml">Stop at five</a></li></ol></nav>'),8],
  ['EPUB/Text/demo.xhtml',html('<h1>Stop at five</h1><p id="p1">A: steady low note.</p><p id="p2">A: same note without a break.</p><p id="p3">B: three rising notes.</p><p>Start authored audio at A. The extra high tone at six seconds in A should never play. This sample uses synthetic tones, not speech.</p>'),8],
  ['EPUB/Timing/switch.smil',tool.switchOverlay,8],
  ['EPUB/Audio/a.mp3',fs.readFileSync(__dirname+'/smil-switch.mp3'),0],
  ['EPUB/Audio/b.mp3',fs.readFileSync(__dirname+'/smil-tones.mp3'),0]
 ]});
};
