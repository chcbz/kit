'use strict';
const {zipMembers}=require('./epub-opf-fixture.cjs');
const mime='application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml';
const ns='http://schemas.openxmlformats.org/presentationml/2006/main';
const rel='http://schemas.openxmlformats.org/package/2006/relationships';
const type='http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument';
const xml='<p:presentation xmlns:p="'+ns+'"><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>\n';
const presentation='ppt/presentation.xml';
function fixture({path=presentation,target=path,body=xml,extra=[],mode='',entry=type}={}){
  return zipMembers([
    ['[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/'+path+'" ContentType="'+mime+'"/></Types>',8],
    ['_rels/.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+entry+'" Target="'+target+'"'+(mode?' TargetMode="'+mode+'"':'')+'/></Relationships>',8],
    [path,body,8],...extra,
  ]);
}
module.exports={fixture,xml};
