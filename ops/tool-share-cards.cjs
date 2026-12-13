'use strict';
// Fixed, fictional demo results only. Never render a visitor's inputs.
const cards={
 'mp4-tkhd-display-dimension-readback':['MP4 / tkhd','Why is the track wider?','1920 coded','1920.5 declared','The track header adds half a pixel before rotation.','Declared minus coded: width +0.5, height 0.'],
 'wcag-placeholder-alpha-contrast-readback':['CSS / ::placeholder','Does the placeholder reach 4.5:1?','50% opacity','2.23:1','64% black on white, then 50% placeholder opacity.','Modeled contrast: 2.233884:1 (display rounded).'],
 'clip-subtitle-extract':['SRT clip','Where does the first cue land?','11–13 s','0–1 s','A 12–19 s clip trims the cue and resets its clock.','00:00:00,000 --> 00:00:01,000\nOpening line.','worked-example'],
 'pdf-production-box-audit':['PDF page boxes','How far is bleed from trim?','Four edges','9 pt each','The BleedBox extends ⅛ inch past each trim edge.','Trim-to-bleed L/B/R/T: 9 / 9 / 9 / 9 pt'],
 'webvtt-cue-identifier-uniqueness-review':['WebVTT','Which cue ID repeats?','Line 3: intro','Line 7: intro','Two different captions use the same identifier.','Line 7 repeats the identifier first used at line 3.'],
 'sqlite-csv-destination-column-review':['CSV to SQLite','Do two headers match one field?','Name, name','Field 1','Both headers match the same column by name.','CSV column 2: ASCII-case duplicate of CSV column 1 (destination position 1).'],
 'csv-record-physical-line-locator':['CSV','Where does record 2 end?','Record 2','Lines 2–3','A quoted cell can span two physical lines.','Source record 2: physical lines 2–3.'],
 'gltf-required-extension-receiver-check':['GLB / glTF','Which decoder is required?','Draco','Required','Basis Universal is listed as used, not required.','Listed as required: KHR_draco_mesh_compression.'],
 'geojson-antimeridian-bbox-readback':['GeoJSON','How wide is this bbox?','177°E to 178°W','5° span','The bounding box crosses the antimeridian.','Longitude span: 5°.'],
 'pcb-placement-coordinate-readback':['KiCad','Did the placement change?','U1','0.15 mm','X coordinate change between two placement files.','U1: X change 0.15 mm'],
 'idml-document-page-size-review':['InDesign / IDML','Which page is the wrong size?','Page 2','16.73 pt','Narrower than the approved width of 612 pt.','16.73 pt narrower'],
 'iiif-image-output-limit-check':['IIIF Image API','Does the image fit maxArea?','1.75 MP','Over limit','The declared area limit is 1.50 megapixels.','Area: 1750000 exceeds 1500000.']
};
module.exports=Object.fromEntries(Object.entries(cards).map(([id,[tag,title,left,right,note,proof,fragment='example']])=>[id,{
 tag,title,left,right,note,proof,fragment,file:'example-'+id+'-v1.png',alt:tag+' example: '+left+' → '+right+'. '+note
}]));
