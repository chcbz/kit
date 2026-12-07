'use strict';
const {zipMembers}=require('./epub-opf-fixture.cjs');
const pkg='http://schemas.openxmlformats.org/package/2006';
const doc='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const rels=(type,target)=>'<Relationships xmlns="'+pkg+'/relationships"><Relationship Id="rId1" Type="'+doc+'/'+type+'" Target="'+target+'"/></Relationships>';
const numbering='<w:numbering xmlns:w="'+w+'"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/></w:lvl></w:abstractNum>'+
  [6,7].map(n=>'<w:num w:numId="'+n+'"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>').join('')+'</w:numbering>';
function fixture(source,{part='word/document.xml',wrongCRC=false}={}){
  const sidecar=part.replace(/([^/]+)$/,'_rels/$1.rels');
  const content='<Types xmlns="'+pkg+'/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/'+part+'" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>';
  return zipMembers([['[Content_Types].xml',content,8],['_rels/.rels',rels('officeDocument',part),8],
    [part,source,8],[sidecar,rels('numbering','numbering.xml'),8],['word/numbering.xml',numbering,8]],{path:part,wrongCRC});
}
module.exports={fixture};
