'use strict';
// Fixed, fictional demo results only. Never render a visitor's inputs.
const cards={
 "bank-confirmed-ledger-split-check":["Bank vs ledger", "Do matching totals prove a match?", "3 payments", "2 differences", "A shortfall and an excess cancel each other out.", "Batch totals agree, but group differences cancel out."],
 "wms-epsg4326-bbox-axis-preview":["WMS / EPSG:4326", "Which coordinate comes first?", "1.1.1: longitude", "1.3.0: latitude", "Swap both coordinate pairs when changing versions.", "BBOX=40.5,-74.1,40.9,-73.7"],
 "pcb-bom-placement-designator-check":["KiCad / assembly", "Which references need review?", "4 BOM refs", "3 findings", "One DNP placement, one missing FIT, one extra reference.", "Findings: 3"],
 "woff2-header-length-readback":["WOFF2 / file size", "Is the download shorter?", "20,480 bytes", "20,452 bytes", "The saved copy is 28 bytes shorter than declared.", "Header minus measured length: +28 bytes."],
 "yaml-core-literal-scalar-key-collision":["YAML 1.2 / Core", "Why do 0xB and 11 collide?", "5 keys", "2 groups", "The plain integers match. The quoted 11 stays a string.", "Key rows: 5. Collision groups: 2."],
 "http-cache-corrected-age-readback":["HTTP / RFC 9111", "How old is the cached response?", "24 s corrected", "26 s conservative", "Apparent age is 6 s. Corrected age value is 4 s.", "Current age using conservative initial age: 26 s."],
 'music-usage-cue-sheet':['Music cue sheet / elapsed time','How long does the track play?','30 s + 10 s','40 s logged','Two separate uses of the same track and composer.','Night Walk | Lee | 2 use(s) | 40 s'],
 'webvtt-cue-payload-arrow-review':['WebVTT / cue text','Is this arrow part of the dialogue?','Line 4','Raw -->','Escape literal arrows as --&gt; but keep timing arrows.','Line 4 (preceding block timing line 3): raw arrow inside the block;'],
 'epub-package-identifier-reference-readback':['EPUB / OPF metadata','Which ID matches pub-id?','2 IDs','0 matches','Neither identifier has the requested ID pub-id.','No supplied dc:identifier ID matches the package reference.'],
 'podcast-rss-duplicate-enclosure-urls':['Podcast RSS / enclosures','Which audio URL repeats?','3 episodes','Items 1 and 3','The URLs match exactly. The audio was not fetched.','Same URL: items 1, 3.'],
 'tilejson-vector-layer-zoom-check':['TileJSON / vector layers','Which layer exceeds maxzoom?','3 layers','1 conflict','Layer 1 goes beyond the tileset maximum zoom.','Layer position 1: Layer maxzoom is above the tileset maxzoom.'],
 'billing-time-entry-rounding-scope':['Billable time / 30-minute rounding','When does an hour become two?','Grouped: 60m','By entry: 120m','Three 10-minute entries plus one 30-minute entry.','Raw: 60m 00s; each entry: 120m 00s; after grouping: 60m 00s.'],
 'catalog-capture-product-link-review':['Product catalog / CSV','Can these rows be merged?','Lines 3 and 4','Same URL','Names or prices differ. Compare before combining.','Line 4 (group starts at 3): same exact URL but captured names or prices differ'],
 'pdf-bound-interior-bleed-preflight':['PDF / bound interiors','Is the bleed on the wrong side?','Page 2 outside','0 pt','The outer edge needs 3 mm. The inner edge has 9 pt.','Page 2 / left (outside, PDF left): below the entered minimum (0 pt, limit 3 mm).'],
 'ttml-media-frame-multiplier-readback':['TTML / frameRateMultiplier','Is 24 really 24 fps?','24 nominal','23.976024 fps','Multiply by 1000/1001 to get 24000/1001 fps.','Decimal rate (rounded): 23.976024 fps.'],
 'protobuf-wire-field-key-readback':['Protocol Buffers','Which field does AA 01 tag?','AA 01','Field 21','The two-byte key specifies wire type 2: length-delimited.','Field number: 21. Wire type: 2 (length-delimited).'],
 'pdf-all-page-bleed-minimum-review':['PDF / CropBox','How much bleed is left?','9 pt declared','4 pt left','On page 4, the crop cuts 5 pt off the right bleed.','Page 4 / right: bleed remaining inside MediaBox and CropBox is below the entered minimum (4 pt).'],
 'canonical-header-html-conflict-check':['SEO / canonical URLs','Do the canonical links agree?','3 declarations','2 targets','One HTML link disagrees with the HTTP Link header.','Comparable declarations: 3; distinct targets: 2.'],
 'csv-import-header-collision-review':['CSV / header row','Which column names need repair?','5 columns','2 findings','Column 4 repeats column 3. Column 5 has no name.','Column 4: exact duplicate of column 3.\nColumn 5: blank header.'],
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
