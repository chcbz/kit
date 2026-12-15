const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const ownedAnalytics=new vm.Script(require('node:fs').readFileSync(require.resolve('../../portal/tool-analytics-v1.js'),'utf8'));
function ownedLandingMessage(href,id){
  const load=[],messages=[];
  const frame={setAttribute(){},addEventListener(kind,fn){if(kind==='load')load.push(fn);},
    contentWindow:{postMessage(message){messages.push(message);}}};
  const page={dataset:{kitId:id},append(element){if(element===frame)for(const fn of load)fn();},
    addEventListener(){},querySelectorAll(){return [];}};
  ownedAnalytics.runInNewContext({location:new URL(href,'https://kit.chcbz.net'),URLSearchParams,
    navigator:{},localStorage:{getItem(){return null;}},document:{querySelector(){return page;},
      createElement(){return frame;},getElementById(){return null;}}},{timeout:1000});
  return JSON.stringify(messages);
}

const cases={
  "podcast-rss-transcript-declaration-review": "#format-pair",
  "mp4-sync-sample-table-readback": "#sync-coverage",
  "podcast-transcript-json-timing-check": "#trim-point",
  "variant-option-collisions": "#sku-reuse",
  "product-variant-option-publish-order-review": "#blocked-groups",
  "webvtt-track-inline-timestamp-review": "#tag-capacity",
  "webvtt-inline-timestamp-window": "#earlier-tags",
  "ffprobe-audio-order-handoff": "#track-map",
  "ffprobe-av-endpoint-review": "#duration-gap",
  "catalog-product-gallery-readback": "#featured-swap",
  "catalog-shared-product-url-variant-review": "#url-collapse",
  "bank-statement-export-balance-tieout": "#sign-gap",
  "bank-csv-transaction-id-overlap-check": "#id-counts",
  "flac-streaminfo-md5-handoff-review": "#signature-difference",
  "flac-vorbis-comment-block-review": "#metadata-end",
  "flac-seektable-metadata-readback": "#frame-span",
  "flac-seekpoint-order-review": "#last-sample",
  "ical-nominal-duration-dst-readback": "#day-length",
  "ical-timed-exclusive-end-local-day-review": "#end-clock",
  "robots-txt-user-agent-group-check": "#selected-rules",
  "csv-composite-key-integer-collision": "#catalog-order-test",
  "webvtt-region-reference-review": "#layout-case",
  "hls-webvtt-align-to-presentation-anchor": "#segment-case",
  "hls-webvtt-segment-cue-coverage": "#segment-case",
  "python-wheel-filename-tag-match": "#linux-wheel",
  "shopify-variant-link-id-readback": "#variant-case",
  "shopify-variant-id-drift-review": "#variant-case",
  "podcast-enclosure-file-readback": "#enclosure-case",
  "podcast-enclosure-range-handoff": "#enclosure-case",
  "podcast-rss-enclosure-attribute-check": "#enclosure-reuse",
  "vcard-structured-name-component-readback": "#name-case",
  "podcast-feed-move-301-check": "#feed-route",
  "redirect-utm-hop-check": "#campaign-details",
  "gif-loop-extension-readback": "#loop-offsets",
  "webp-animation-frame-duration-review": "#webp-delay",
  "ical-all-day-dtend-readback": "#duration-end",
  "wav-riff-data-extent-review": "#wav-pad",
  "csv-field-edge-space-roundtrip-review": "#space-or-edit",
  "podcast-rss-release-date-migration-diff": "#guid-coverage",
  "podcast-rss-transcript-migration-diff": "#guid-coverage",
  "mp4-mdhd-media-duration-review": "#mdhd-width",
  "mp4-box-header-size-readback": "#uuid-offset",
  "pdf-extracted-snippet-spacing-review": "#blank-extraction",
  "bank-csv-monthly-date-shift-review": "#equal-swap",
  "srt-revision-ignore-numbers": "#srt-wrap",
  "pandoc-citation-id-library-review": "#duplicate-csl"
};
for(const [id,anchor] of Object.entries(cases)){
  test('Only the public field note is measured: '+id,()=>{
    const path='/tools/'+id+'/';
    assert.equal(ownedLandingMessage(path+anchor,id),JSON.stringify([['kit-ga-v1',id,'page_view']]));
    for(const suffix of ['?private=1'+anchor,anchor+'-private','#private']){
      assert.equal(ownedLandingMessage(path+suffix,id),'[]');
    }
  });
}
test('Bookkeeping feed uses an exact spreadsheet guide bookmark',()=>{
  const id='spreadsheet-export-guide',path='/collections/commerce/spreadsheet-export-readback.html';
  assert.equal(ownedLandingMessage(path+'#date-order-monthly-totals',id),JSON.stringify([['kit-ga-v1',id,'page_view']]));
  assert.equal(ownedLandingMessage(path+'?private=1#date-order-monthly-totals',id),'[]');
});
test('Python feed catalog exercise accepts only the public bookmark',()=>{
  const id='shopify-catalog-guide',path='/collections/commerce/variant-media-and-catalog-prices.html';
  assert.equal(ownedLandingMessage(path+'#catalog-order-python',id),JSON.stringify([['kit-ga-v1',id,'page_view']]));
  for(const suffix of ['?private=1#catalog-order-python','#catalog-order-python-private'])
    assert.equal(ownedLandingMessage(path+suffix,id),'[]');
});
