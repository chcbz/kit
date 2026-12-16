'use strict';
const fs=require('node:fs');
const page=(title,body)=>'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en"><head><title>'+title+'</title></head><body>'+body+'</body></html>';
module.exports=tool=>{
 const items=['<item id="audio" href="Audio/tones.mp3" media-type="audio/mpeg"/>','<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'];
 const files=[['EPUB/Audio/tones.mp3',fs.readFileSync(__dirname+'/smil-tones.mp3'),0]];
 const links=[],spine=[],durations=[];
 for(const [i,label] of ['A: continuous','B: shifted boundaries'].entries()){
  const id='part'+(i+1),path='Text/'+id+'.xhtml',overlay='Timing/'+id+'.smil';
  items.push('<item id="'+id+'" href="'+path+'" media-type="application/xhtml+xml" media-overlay="mo'+i+'"/>',
    '<item id="mo'+i+'" href="'+overlay+'" media-type="application/smil+xml"/>');
  links.push('<li><a href="'+path+'">'+label+'</a></li>');
  spine.push('<itemref idref="'+id+'"/>');
  durations.push('<meta property="media:duration" refines="#mo'+i+'">00:00:04</meta>');
  files.push(['EPUB/'+overlay,tool.toneOverlays[i],8],
   ['EPUB/'+path,page(label,'<h1>'+label+'</h1><p id="p1">Low</p><p id="p2">Middle</p><p id="p3">High</p><p>Expected clip sequence: '+(i?'low, high, high. The middle tone is outside the selected intervals.':'low, middle, high.')+'</p>'),8]);
 }
 files.push(['EPUB/nav.xhtml',page('Three tones','<nav epub:type="toc"><h1>Three tones</h1><ol>'+links.join('')+'</ol></nav>'),8]);
 const opf='<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="en">'+
  '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:c119d453-c78b-4c60-94fd-f5a485c23ecd</dc:identifier><dc:title>Three tones: a Media Overlay timing exercise</dc:title><dc:language>en</dc:language><dc:creator>Hugh Chen</dc:creator><meta property="dcterms:modified">2026-12-16T00:00:00Z</meta>'+
  '<meta property="media:duration">00:00:08</meta>'+durations.join('')+'</metadata><manifest>'+items.join('')+'</manifest><spine>'+spine.join('')+'</spine></package>';
 return require('./epub-opf-fixture.cjs')(opf,{members:files});
};
