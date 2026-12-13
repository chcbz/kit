'use strict';
// Fixed, fictional #example results only. Never render a visitor's inputs.
const cards={
 'csv-record-physical-line-locator':['CSV','Where does record 2 end?','Record 2','Lines 2–3','A quoted cell can span two physical lines.','Source record 2: physical lines 2–3.'],
 'gltf-required-extension-receiver-check':['GLB / glTF','Which decoder is required?','Draco','Required','Basis Universal is listed as used, not required.','Listed as required: KHR_draco_mesh_compression.'],
 'geojson-antimeridian-bbox-readback':['GeoJSON','How wide is this bbox?','177°E to 178°W','5° span','The bounding box crosses the antimeridian.','Longitude span: 5°.'],
 'pcb-placement-coordinate-readback':['KiCad','Did the placement change?','U1','0.15 mm','X coordinate change between two placement files.','U1: X change 0.15 mm'],
 'idml-document-page-size-review':['InDesign / IDML','Which page is the wrong size?','Page 2','16.73 pt','Narrower than the approved width of 612 pt.','16.73 pt narrower'],
 'iiif-image-output-limit-check':['IIIF Image API','Does the image fit maxArea?','1.75 MP','Over limit','The declared area limit is 1.50 megapixels.','Area: 1750000 exceeds 1500000.']
};
module.exports=Object.fromEntries(Object.entries(cards).map(([id,[tag,title,left,right,note,proof]])=>[id,{
 tag,title,left,right,note,proof,file:'example-'+id+'-v1.png',alt:tag+' example: '+left+' → '+right+'. '+note
}]));
