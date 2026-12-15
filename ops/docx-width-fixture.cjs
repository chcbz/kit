'use strict';
const {zipMembers}=require('./epub-opf-fixture.cjs');
const sizes=[3200,3070,3100];
const xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+
 '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid>'+
 sizes.map(n=>'<w:gridCol w:w="'+n+'"/>').join('')+'</w:tblGrid><w:tr>'+
 sizes.map(n=>'<w:tc><w:p><w:r><w:t>'+n+' twips</w:t></w:r></w:p></w:tc>').join('')+
 '</w:tr></w:tbl><w:p/><w:sectPr><w:pgSz w:w="12240" w:h="15840"/>'+
 '<w:pgMar w:left="1440" w:right="1440" w:top="1080" w:bottom="1080" w:header="720" w:footer="720" w:gutter="0"/>'+
 '</w:sectPr></w:body></w:document>';
function pack(source=xml,part='word/document.xml'){
 const types='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/'+part+'" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
 const rels='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="'+part+'"/></Relationships>';
 return zipMembers([['[Content_Types].xml',types,8],['_rels/.rels',rels,8],[part,source,8]]);
}
module.exports={xml,pack};
