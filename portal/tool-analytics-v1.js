'use strict';
(() => {
  const site = 'https://kit.chcbz.net';
  const relay = 'https://metrics.chcbz.net';
  const page = document.querySelector('main[data-kit-id]');
  const ids = ['gettext-po-source-duplicate-key-review','webvtt-track-inline-timestamp-review','purchase-uom-net-receipt-review','mp4-elst-leading-empty-edit-review','ifc-revision-globalid-inventory-review','mbox-export-file-index-coverage','srt-import-header-numbering-review','subtitle-millisecond-rounding-collapse-review','packaging-label-listing-log-review','booklet-imposed-side-slot-readback','csv-money-integer-scale-readback','csv-field-edge-space-roundtrip-review','sitemap-child-url-coverage-review','srt-paginated-export-boundary-review','epub-font-obfuscation-declaration-review','epub-xml-forbidden-character-locator','epub-chapter-local-fragment-review','csv-negative-apostrophe-roundtrip-review','csv-multiline-field-roundtrip-review','csv-identifier-roundtrip-review','pdf-output-intent-condition-review','pdf-bound-interior-bleed-preflight','pdf-all-page-bleed-minimum-review','pdf-proof-final-trim-bleed-review','pdf-page-size-outliers', 'lufs-meter-verdict-compare', 'srt-revision-ignore-numbers', 'srt-shot-edge-distance', 'sku-inbound-coverage-gap', 'merchant-variant-axis-gaps',
    'epub-opf-manifest-zip-member-review','wav-riff-data-extent-review','xlsx-defined-name-scope-review','spreadsheet-print-area-block-coverage','ical-tzid-vtimezone-coverage-review',
    'epub-chapter-image-alt-inventory-review',
    'purchase-receipt-pack-label-quantity-review',
    'duckdb-csv-generated-column-alias-review',
    'duckdb-csv-bom-quoted-prefix-review',
    'woo-media-attachment-reregistration-review',
    'epub-smil-audio-clip-continuity-review',
    'epub-spine-manifest-reference-review',
    'epub-chapter-language-declaration-review',
    'epub-nav-page-list-declaration-review','epub-page-list-spine-order-review','epub-toc-spine-coverage-review','epub-toc-fragment-target-review',
    'pdf-extracted-snippet-spacing-review',
    'pdf-extracted-txt-line-order-review','utf8-txt-hidden-character-locator',
    'csv-repeated-header-row-review',
    'supplier-ap-balance-bridge-review','supplier-ap-activity-summary-tieout',
    'catalog-gtin-normalized-sharing-review',
    'shopify-order-discount-allocation-tieout',
    'shopify-market-price-preview-parity-review',
    'rss-link-checkpoint-migration-review',
    'png-physical-placement-size-review',
    'epub-primary-identifier-batch-collision-review',
    'xlsx-worksheet-literal-cell-storage-review',
    'docx-table-cell-grid-preferred-width-review',
    'docx-adjacent-numbering-instance-review',
    'googlebot-crawl-noindex-evidence-check',
    'csv-import-iso-date-readback-review',
    'csv-import-receipt-key-tieout',
    'exportify-playlist-track-count-compare','csv-import-retry-key-multiplicity-review',
    'catalog-product-gallery-readback','catalog-shared-product-url-variant-review',
    'ass-style-font-family-handoff',
    'mkv-font-attachment-media-type-review',
    'xliff20-segment-inline-code-review',
    'xliff12-review-state-roundtrip',
    'h5p-library-version-presence-review',
    'threemf-single-mesh-unit-envelope',
    'stl-binary-facet-length-review',
    'seopress-shopify-redirect-rule-review',
    'dxf-insunits-handoff-review',
    'dxf-reference-line-length-review',
    'gltf-external-resource-path-review',
    'shopify-variant-link-id-readback',
    'merchant-item-group-family-tieout',
    'product-variant-option-publish-order-review',
    'shopify-variant-id-drift-review',
    'shopify-product-csv-blank-overwrite-review',
    'shopify-product-csv-variant-target-review',
    'odoo-external-id-model-scope-review',
    'odoo-vendor-price-tier-date-overlap',
    'ical-timed-exclusive-end-local-day-review','ical-nominal-duration-dst-readback',
    'zip-filename-utf8-flag-review',
    'podcast-rss-transcript-declaration-review',
    'podcast-transcript-json-timing-check',
    'podcast-rss-transcript-migration-diff',
    'podcast-rss-enclosure-attribute-check','podcast-feed-move-301-check','podcast-rss-release-date-migration-diff','podcast-rss-pubdate-order-check','podcast-rss-serial-episode-number-review','podcast-rss-itunes-block-readback','sku-leading-zero-match-review', 'ffprobe-chapter-boundary-audit', 'poster-seam-artwork-review', 'woo-csv-variation-parent-preflight','woo-disabled-variation-axis-audit', 'scan-removed-page-reference-map','receipt-installment-allocation-cap','receipt-pilot-csv-capacity-check','receipt-close-export-scope-check','month-end-receipt-reply-control',
    'bank-confirmed-ledger-split-check',
    'ocr-sidecar-page-coverage', 'subsampled-crop-grid-review', 'sdh-voiceover-marker-review',
    'pdf-trim-overlay-origin-review', 'pdf-page-trim-origin-outliers', 'two-pass-scan-stacking-plan', 'svg-import-scale-review', 'podcast-rss-chapters-readiness',
    'payout-itemized-net-tieout', 'receipt-allocation-leftover-review', 'blackdetect-approved-interval-review', 'paypal-capture-net-fee-readback', 'paypal-refund-capture-total-check','google-noindex-header-meta-check','canonical-header-html-conflict-check','google-robots-txt-fetch-status-check','robots-txt-user-agent-group-check','sitemap-redirect-canonical-capture-check','sitemap-index-child-placement-check','sitemap-hreflang-return-link-check','googlebot-robots-path-match','redirect-utm-hop-check','soft-404-evidence-check','sitemap-lastmod-change-review',
    'woo-flat-rate-class-coverage', 'pdf-export-page-label-check', 'pdf-page-label-catalog-readback', 'pdfimages-effective-ppi-review', 'bagit-custom-tag-coverage', 'ffprobe-audio-order-handoff',
    'iiif-full-canvas-ratio-review', 'epub-body-reading-order-handoff',
    'mkv-subtitle-disposition-review', 'cue-file-index-bounds-review',
    'order-refund-component-ceilings', 'voided-label-credit-followup',
    'linear-barcode-quiet-zone-proof', 'saddle-stitch-creep-shift-table',
    'split-shipment-tracking-readback', 'parcel-billed-weight-variance-review',
    'hls-vod-target-duration-review', 'ffprobe-video-color-tag-handoff',
    'hls-implicit-byte-range-review', 'ffprobe-av-endpoint-review',
    'shopify-market-redirect-override-review','merchant-metric-unit-price','stripe-manual-payout-remainder','usps-postcard-dimension-screen','epub-rootfile-path-readback',
    'hls-rendition-default-audit','hls-variant-rendition-group-check','hls-webvtt-timestamp-map-readback','wav-pcm-header-consistency','wav-extensible-speaker-mask-readback',
    'gs1-sscc-label-review','sitemap-uncompressed-limit-review','iiif-image-output-limit-check','iiif-edge-tile-region-readback',
    'podcast-rss-episode-art-preflight','podcast-opml-feed-url-preflight','podcast-episode-duration-readback','podcast-enclosure-file-readback','podcast-enclosure-range-handoff','podcast-rss-duplicate-enclosure-urls','podcast-feed-guid-continuity','openexr-display-data-window-check',
    'png-ihdr-sample-depth-readback','apng-frame-canvas-containment','apng-frame-delay-readback','webp-vp8x-canvas-readback','webp-riff-padding-readback','bagit-payload-oxum-readback','bagit-payload-manifest-inventory-review',
    'ical-all-day-dtend-readback','ical-physical-line-octet-review','ical-rrule-until-kind-review','ical-vtodo-until-kind-batch-review','ical-exdate-start-kind-review','ical-recurrence-override-key-review','ical-recurrence-range-roundtrip-check','itip-event-revision-order','srt-missing-cue-separator-review',
    'export-rounding-adjustment-guard','peppol-payable-amount-readback','peppol-tax-exclusive-total-readback','peppol-document-adjustment-reason-review','peppol-standard-vat-base-readback',
    'png-phys-density-readback','tiff-first-ifd-header-readback','tiff-scan-page-orientation-readback','tiff-scan-page-density-readback','ome-tiff-contiguous-plane-index',
    'ogg-opus-granule-position-readback','ogg-opus-channel-map-index-review','flac-streaminfo-audio-field-readback','flac-streaminfo-md5-handoff-review','flac-vorbis-comment-block-review','flac-seekpoint-order-review','flac-seektable-metadata-readback','flac-cdda-cuesheet-sector-alignment',
    'opentype-embedding-flags-readback','variable-font-instance-coordinate-review','woff2-header-length-readback','opentype-windows-glyph-clip-review',
    'gs1-kilogram-ai-readback','gs1-variable-price-ai-readback','gs1-logistic-content-count-pair','gs1-itip-piece-coverage-review',
    'merchant-shipping-dimension-triplet','merchant-shipping-weight-readback','merchant-handling-time-override-review',
    'merchant-supplemental-feed-scope-review','merchant-supplemental-csv-column-mapper','merchant-supplemental-variant-coverage','merchant-supplemental-value-change-review','merchant-supplemental-id-match-review','merchant-variant-price-batch-review','merchant-variant-price-parity-readback','merchant-sale-price-window-readback','merchant-availability-ship-day-readback','merchant-identifier-exists-readback','merchant-multipack-group-count-readback','merchant-feed-expiry-refresh-readback','merchant-cogs-currency-tieout',
    'hls-live-media-sequence-advance','hls-discontinuity-anchor-readback','hls-live-window-removal-budget',
    'csv-record-terminator-review','hls-variant-bandwidth-aggregate','hls-program-date-time-anchor-drift','hls-webvtt-align-to-presentation-anchor','hls-webvtt-adjacent-segment-duplicate-review','hls-webvtt-segment-cue-coverage','webvtt-inline-timestamp-window','webvtt-export-cue-preservation-review','webvtt-region-reference-review','webvtt-cue-written-line-budget','webvtt-cue-payload-arrow-review','webvtt-style-block-boundary-review','webvtt-cue-identifier-uniqueness-review','webvtt-cue-layout-setting-review','webvtt-cue-time-order-review',
    'epub-package-identifier-reference-readback','epub-package-modified-time-review','epub-foreign-spine-fallback-chain','epub-nav-landmarks-readback',
    'epub-fixed-viewport-dimension-review','epub-spine-layout-override-review','epub-overlay-duration-total-tieout','epub-opf-navigation-declaration-review','epub-opf-cover-declaration-review',
    'geojson-antimeridian-bbox-readback','geojson-polygon-ring-winding-review','geojson-polygon-payload-budget-review','gdal-world-file-pixel-center-readback',
    'mbtiles-xyz-tms-row-readback','mbtiles-zoom-coverage-readback','pmtiles-v3-header-span-readback','topojson-quantized-arc-readback','gdal-world-file-corner-origin-check','gdal-srcwin-output-corner-check','gdal-map-point-containing-pixel',
    'excel-date-system-serial-readback','xlsx-workbook-date-system-readback','xlsx-import-epoch-shift-review','excel-export-sheet-capacity-split','excel-proposed-sheet-name-review',
    'excel-mixed-reference-copy-readback','excel-identifier-numeric-coercion-review','bigquery-ndjson-physical-record-review',
    's3-multipart-uniform-part-plan','s3-checksummed-part-number-review','gzip-member-isize-readback',
    'ustar-path-field-split-review','zip-dos-modified-time-readback',
    'stripe-billing-quantity-transform-preview','stripe-volume-graduated-tier-comparison',
    'stripe-monthly-anchor-day-preview','stripe-raw-meter-aggregation-preview','stripe-charge-api-amount-readback','stripe-charge-captured-amount-review',
  'stripe-charge-refund-cumulative-readback','stripe-balance-transaction-fee-tieout',
  'stripe-invoice-line-page-handoff',
  'stripe-invoice-subscription-field-readback',
  'ttml-media-frame-multiplier-readback',
  'ttml-media-tick-cue-readback',
    'http-cache-corrected-age-readback','http-shared-cache-freshness-precedence','http-single-content-range-byte-count',
    'http-if-range-strong-etag-review','http-retry-after-wait-readback','shopify-redirect-launch-evidence-review','http-redirect-captured-hop-linkage-review',
    'printed-qr-url-receipt-coverage-check','bwf-bext-time-reference-handoff','billing-time-entry-rounding-scope','gltf-required-extension-receiver-check',
    'postgres-copy-csv-null-review','postgres-copy-csv-end-marker-review','postgres-copy-csv-default-marker-review','postgres-copy-writer-column-order-review','postgres-sequence-setval-next-preview','postgres-varchar-character-fit-review','postgres-numeric-scale-fit-preview',
    'sqlite-header-page-usable-size-readback','sqlite-in-header-page-count-review','sqlite-wal-frame-size-readback','sqlite-wal-header-checksum-readback','sqlite-bind-parameter-batch-plan','actual-firefly-dry-run-report-compare',
    'semver-release-precedence-readback','npm-full-caret-stable-window','git-lfs-release-artifact-readback',
    'python-compatible-release-prefix-review','python-wheel-filename-tag-match','python-wheel-install-scheme-readback',
    'parquet-plaintext-footer-offset-readback','parquet-row-group-count-tieout','parquet-fixed-decimal-precision-fit','parquet-utc-logical-timestamp-readback',
    'avro-single-object-fingerprint-readback','avro-reader-added-field-default-review','avro-zigzag-varint-readback','avro-ocf-block-sync-marker-review',
    'catalog-json-sku-price-upsert-preview','mdzip-combine-heading-id-review','json-schema-tuple-tail-migration-check','json-binary64-integer-precision-review','json-pointer-exact-value-readback','json-locale-dotted-key-collision-review','json-i-json-duplicate-member-review','json-merge-patch-null-deletion-preview','json-patch-array-move-index-preview','json-text-sequence-frame-review',
    'wcag-text-contrast-size-threshold','wcag-placeholder-alpha-contrast-readback','wcag-rectangular-target-spacing-check','wcag-visible-label-name-readback','wcag-text-spacing-test-value-review','wcag-reflow-overflow-readback','wcag-focus-indicator-area-budget',
    'mail-utf8-header-line-length-review','mime-quoted-printable-line-review','dkim-body-canonicalization-preview','spf-evaluated-lookup-term-budget','mail-one-click-unsubscribe-header-review','smtp-enhanced-status-class-review',
    'web-mercator-xyz-point-tile-readback','wms-epsg4326-bbox-axis-preview','geopackage-binary-header-wkb-offset','geopackage-tile-matrix-span-tieout','ogc-tile-scale-cell-size-readback','wmts-tile-matrix-limits-readback','geotiff-single-nodata-tag-fit','gdal-integer-nodata-value-fit','kml-linestring-coordinate-tuple-review',
    'icc-profile-header-length-readback','icc-tag-table-span-review','jpeg-icc-app2-segment-coverage','heic-still-item-export-count-review','png-color-chunk-precedence-preview','png-gama-fixed-point-readback','png-chrm-chromaticity-readback',
    'usb-endpoint-address-direction-readback','usb2-high-speed-periodic-packet-budget','usb2-high-speed-periodic-interval-readback','usb2-configuration-power-field-readback','usb-iad-interface-number-coverage','usb-configuration-descriptor-length-walk','hid-report-bit-and-id-length-budget',
    'mp4-box-header-size-readback','mp4-mdhd-media-duration-review','mp4-tfdt-fragment-decode-anchor-review','mp4-trun-entry-byte-budget','mp4-tkhd-display-dimension-readback','mp4-pasp-display-aspect-preview','mp4-stts-decode-duration-tieout','mp4-stts-decode-cadence-review','mp4-sync-sample-table-readback',
    'zip-local-file-data-start-readback','zip-data-descriptor-size-readback','zip-central-entry-span-review','zip-eocd-directory-boundary-review','zip64-central-extra-field-readback','zip-extra-field-length-walk','zip-unicode-path-name-crc-review','gerber-job-zip-layer-readback','zip-delivery-case-collision-review',
    'scorm-zip-root-manifest-check','canvas-imscc-question-bank-inventory','scorm-zip-relative-asset-readback','scorm-item-resource-reference-check','questionnaire-screenshot-coverage-check',
    'dns-name-wire-octet-budget','dns-txt-segment-octet-review','dns-soa-negative-cache-ttl-preview','dns-null-mx-rrset-review','dns-srv-priority-group-readback','dns-ipv6-ptr-owner-readback','dns-caa-issuer-critical-flag-review','dns-svcb-mandatory-key-membership','dns-soa-serial-rollover-order',
    'opc-relationships-sidecar-path','opc-internal-target-part-readback','opc-content-type-precedence-review','xlsx-shared-string-index-bounds','xlsx-sheet-dimension-bounds-review','docx-section-body-twip-budget','docx-table-grid-width-tieout','docx-table-repeating-header-readback','docx-template-variable-run-split-review','idml-document-page-size-review','pptx-slide-emu-size-readback','drawingml-source-crop-span-review',
    'pdf-startxref-offset-tieout','pdf-classic-xref-entry-readback','pdf-xref-stream-entry-readback','pdf-xref-stream-decoded-length-review','pdf-object-stream-offset-readback','pdf-linearization-dictionary-boundary-review','pdf-prev-xref-chain-review','pdf-rotated-page-userunit-size','pdf-print-crop-media-size-readback','pdf-header-catalog-version-readback','pdf-page-tree-count-tieout',
    'pandas-csv-na-marker-review',
    'bank-csv-amount-direction-preflight','pdf-form-handoff-missing-comment-review','bug-report-evidence-handoff-review','pandoc-citation-id-library-review',
    'pandas-merge-null-key-preview',
    'sqlite-csv-destination-column-review',
    'csv-saved-mapping-header-review',
    'csv-mapping-preset-fit-review',
    'stripe-payout-report-scope-check',
    'stripe-payout-status-snapshot-review',
    'camt053-batch-detail-count-check',
    'camt053-debit-credit-summary-tieout',
    'mt940-intermediate-balance-handoff',
    'bank-statement-period-bridge-check',
    'geojson-antimeridian-line-jump-check',
    'tilejson-start-view-coverage-check',
    'tilejson-vector-layer-zoom-check',
    'maplibre-line-gradient-source-check',
    'excel-unicode-text-tsv-preflight',
    'gif-loop-extension-readback',
    'gif-frame-disposal-readback',
    'webp-animation-loop-count-readback',
    'webp-animation-frame-duration-review',
    'webp-animation-frame-disposal-review',
    'map-style-vector-source-layer-check','srt-ass-alignment-marker-review',
    'tilejson-layer-id-delta-review',
    'tilejson-endpoint-origin-review',
    'tilejson-scheme-request-row-readback',
    'map-sprite-index-png-bounds-check',
    'maplibre-geojson-feature-id-check',
    'shapefile-dbf-cpg-encoding-readback',
    'maskable-icon-png-foreground-safe-zone',
    'web-manifest-icon-png-sizes-check',
    'web-manifest-install-screenshot-dimensions',
    'camt053-pagination-sequence-review','ofx-fitid-account-scope-check','camt053-statement-entry-coverage','bank-statement-export-balance-tieout','hubspot-contact-update-record-id-preflight','crm-contact-import-email-overlap-check','csv-import-header-collision-review','ibkr-flex-section-structure-review','postgres-copy-csv-header-match-review','csv-logical-record-width-review','csv-record-physical-line-locator','csv-field-source-span-locator','training-routine-csv-set-rep-preflight','csv-signed-amount-format-preflight','csv-debit-credit-column-preflight','csv-bank-date-order-preflight','bank-csv-monthly-date-shift-review','bank-csv-posted-date-cutoff-review','bank-csv-transaction-id-overlap-check','bank-csv-payment-multiplicity-review','csv-blank-record-count-review','csvw-positional-header-title-review','csvw-string-null-default-preview','csvw-string-list-separator-preview','csvw-composite-primary-key-duplicates','quote-csv-source-collision-review','csv-search-alias-target-drift-review','csv-composite-key-integer-collision','csvw-composite-foreign-key-coverage','csv-fragment-selector-bounds-preview','csvw-exact-integer-value-constraints',
    'xml-encoding-prefix-declaration-review','xml10-character-codepoint-review','xml10-external-line-ending-preview','xml-namespace-expanded-name-readback','xml-duplicate-expanded-attribute-review','xsd-whitespace-facet-preview','xsd-decimal-digit-facet-review','xsd-particle-occurrence-count-review','xsd-xsi-nil-nillable-review','xsd-schema-location-pair-readback',
    'json-schema-required-presence-review','json-schema-dependent-required-review','json-schema-no-additional-property-review','json-schema-unevaluated-property-coverage','json-schema-contains-match-count-review','json-schema-prefixitem-type-review','json-schema-string-length-codepoint-review','json-schema-exact-multipleof-preview','json-schema-uniqueitems-equality-review','json-schema-oneof-branch-outcome-review',
    'openapi-path-parameter-binding-review','openapi-equivalent-path-template-review','openapi-operation-parameter-override-review','openapi-form-query-serialization-preview','openapi-response-code-precedence-review','openapi-server-variable-substitution-review','openapi-operation-id-uniqueness-review','openapi-content-media-type-match-review','openapi-security-requirement-alternatives','openapi-response-header-name-review',
    'locale-basic-language-range-filter','locale-lookup-truncation-preview','accept-language-quality-weight-review','gettext-mo-byte-order-revision','gettext-mo-table-bounds-review','gettext-context-message-key-collision','gettext-plural-index-coverage','gettext-msgfmt-default-eligibility',
    'unicode-normalized-key-collision-review','utf8-filename-component-budget-review','filename-title-fit-preserve-extension','unicode-normalized-concatenation-seam','unicode-grapheme-selection-boundary-review','unicode-utf8-byte-budget-grapheme-prefix','unicode-utf16-utf8-offset-translate','unicode-utf8-invalid-byte-locator','unicode-utf16-unpaired-surrogate-review','unicode-utf8-signature-decoder-readback','unicode-bidi-isolate-balance-review','unicode-whitespace-inventory-review',
    'vcard-folded-line-octet-readback','vcard-structured-name-component-readback','vcard-property-pref-ranking-review','vcard-kind-member-rule-review','vcard-altid-logical-cardinality-review','vcard-pid-source-map-coverage-review','jcard-property-group-placement-review','jcard-version-first-property-review',
    'annotation-text-quote-context-locator','annotation-text-position-selection-readback','annotation-data-position-byte-readback','annotation-time-state-window-review','text-plain-line-fragment-readback','text-plain-fragment-length-integrity-review','media-fragment-npt-window-readback','media-fragment-pixel-spatial-bounds-review','media-fragment-escaped-pair-readback',
    'sfnt-directory-search-field-review','sfnt-table-directory-span-review','sfnt-table-checksum-readback','opentype-head-core-field-readback','opentype-loca-glyph-byte-span-review','opentype-hmtx-tail-metric-readback','opentype-cmap-format12-glyph-lookup','opentype-name-utf16be-record-readback','opentype-style-flag-agreement-review',
    'odf-first-mimetype-zip-member-readback','odf-manifest-member-coverage-review','odf-root-media-type-agreement-review','odf-encrypted-entry-size-metadata-review','ods-repeated-row-position-readback','ods-column-run-width-tieout','ods-merged-covered-cell-footprint-review','ods-cell-typed-value-attribute-review','ods-matrix-result-export-boundary-review','ods-null-date-serial-origin-readback',
    'yaml-core-plain-scalar-type-readback','yaml-core-literal-scalar-key-collision','yaml-literal-block-tail-chomping-preview','yaml-anchor-alias-document-order-review','toml-inline-table-version-layout-review','toml-dotted-assignment-collision-review','toml-integer-token-base-and-range-review','toml-date-time-kind-readback','toml-single-line-string-escape-readback','toml-array-table-parent-occurrence-review',
    'cbor-integer-argument-width-readback','cbor-definite-string-payload-readback','cbor-sequence-item-boundary-review','cbor-indefinite-string-chunk-readback','cbor-deterministic-map-key-byte-order-review','cbor-map-simple-key-duplicate-review','cbor-float-shortest-lossless-width-review','cbor-bignum-tag-value-readback','cbor-tag24-embedded-item-boundary-review','cbor-simple-value-marker-readback',
    'protobuf-wire-field-key-readback','protobuf-wire-message-field-span-review','protobuf-packed-scalar-payload-readback','protobuf-oneof-wire-order-readback','protobuf-timestamp-seconds-nanos-readback','protobuf-duration-sign-protojson-review','protobuf-field-mask-json-path-preview','grpc-message-length-prefix-boundary-review','grpc-binary-metadata-joined-value-readback','grpc-timeout-header-unit-readback',
    'atom-entry-required-element-counts','atom-entry-author-fallback','atom-entry-alternate-link-fallback','atom-entry-summary-trigger','atom-archive-previous-chain-review','rss-item-title-description-coverage','rss-skip-window-utc-readback','json-feed-item-body-coverage','json-feed-attachment-metadata-review','json-feed-pagination-next-url-loop','json-feed-author-migration-field-review',
    'web-manifest-launch-handler-drift-review','web-manifest-open-with-extension-drift',
    'web-manifest-share-target-file-field-check',
    'png-srgb-fallback-color-consistency',
    'png-indexed-background-index-review','png-chunk-byte-span-walk','png-single-chunk-crc32-readback','png-critical-chunk-order-review','png-chunk-type-property-bits','png-noninterlaced-filtered-byte-budget','png-adam7-pass-coverage-review','png-plte-entry-capacity-review','png-trns-payload-shape-review','png-sbit-channel-range-review','png-filtered-scanline-byte-reconstruction','apng-sequence-number-continuity','apng-animation-control-frame-count-review',
    'web-manifest-start-url-resolution','web-manifest-effective-scope-preview','web-manifest-navigation-prefix-boundary','web-manifest-install-id-migration','web-manifest-shortcut-target-coverage','web-manifest-display-mode-fallback','web-manifest-orientation-token-review','web-manifest-icon-purpose-token-review','web-manifest-maskable-artwork-bounds','web-manifest-icon-source-url-resolution','web-manifest-icon-relocation-review',
    'http-accept-media-specificity-readback','http-accept-encoding-eligibility-review','http-content-encoding-decoding-order','http-vary-request-field-cache-review','http-entity-tag-precondition-order','http-content-location-target-readback','http-disposition-utf8-filename-precedence','http-405-allow-method-header-review','http-byte-range-request-selection-preview','http-head-counterpart-length-review',
    'stock-import-movement-readback', 'lot-receipt-shelf-days-review',
    'pdffonts-embedding-handoff', 'print-spot-plate-name-readback',
    'shopify-variant-inventory-policy-readback',
    'shopify-inventory-level-page-handoff','shopify-inventory-change-from-quantity-review','shopify-on-hand-inventory-state-tieout','catalog-capture-product-link-review','catalog-product-page-capture-check','shopify-product-visibility-readback','shopify-requires-shipping-readback','shopify-variant-image-readback', 'shopify-catalog-fixed-price-readback','shopify-catalog-csv-to-fixed-price-tsv','shopify-market-publication-capture-review','shopify-contextual-price-readback',
    'amazon-listings-feed-issue-readback', 'ebay-required-aspects-presence-check',
    'epub-mimetype-prefix-check', 'epub-distributor-isbn-readback',
    'pcb-bom-placement-designator-check', 'pcb-placement-coordinate-readback',
    'srt-paper-edit', 'inventory-available-units', 'stock-count-variance',
    'canonical-host-handoff', 'booklet-sheet-pairs', 'bin-replenishment-moves',
    'caption-drift-two-anchor', 'srt-webvtt-export', 'asymmetric-bleed-artboard', 'redirect-signoff', 'redirect-check', 'redirect-compare', 'clip-subtitle-extract', 'chapter-ffmetadata', 'press-paper-order', 'encode-size-budget', 'shot-handle-pull', 'supplier-case-order', 'pdf-production-box-audit',
    'gallery-row-layout', 'sequence-gap-list', 'refund-unit-ceiling', 'lyric-lrc-subtitles', 'audacity-label-ranges', 'print-size-check', 'pick-wave-totals', 'adr-three-beep', 'perfect-bind-cover-spine', 'delivery-hash-compare', 'purchase-order-receiving',
    'bundle-build-capacity', 'catalog-category-remap', 'catalog-gtin-check', 'catalog-gtin-export-preservation-review', 'catalog-price-direction', 'discount-stack-audit', 'order-shipment-balance','order-receipt-evidence-due-date-review',
    'product-feed-enum-audit', 'promo-window-clashes', 'returns-disposition', 'shipping-zone-overlaps', 'sku-case-collision', 'variant-option-collisions',
    'rectangular-sheet-imposition', 'label-pitch-drift', 'paper-roll-length', 'saddle-stitch-page-budget',
    'roll-fold-score-positions', 'grain-fold-orientation', 'duplex-card-back-map', 'print-run-paper-mass',
    'image-alt-backlog', 'lot-expiry-window', 'mailer-flat-fit', 'carton-grid-pack', 'parcel-billable-weight', 'order-packaging-materials',
    'warehouse-transfer-check', 'wholesale-tier-order', 'listing-image-slot-gaps', 'supplier-lead-time', 'campaign-tag-coverage', 'locale-return-links',
    'print-quote-crossover', 'print-lot-defect-tally', 'paper-gsm-sample', 'press-colour-station-count', 'poster-tube-clearance', 'weighted-mat-borders',
    'moulding-stock-cutlist','darkroom-test-strip-timer','cmyk-coverage-audit','edition-number-slips','proof-contact-sheet-index','delivery-serial-audit','client-selects-reconcile','photo-gallery-upload-window','raw-card-exposure-budget','panorama-tile-budget','turntable-frame-plan',
    'subtitle-offset-copy','bilingual-cue-pairer','concat-list-builder','drop-frame-slate','center-crop-window','anamorphic-display-ratio','pcm-payload-size','loudness-gain-cap','sample-loop-points','music-bars-runtime','voiceover-read-estimate','prompter-card-breaks','music-usage-cue-sheet','review-notes-by-owner','mix-minus-routing','broadcast-backtime','slate-take-filenames','contact-sheet-layout','shutter-angle-exposure'];
  const id = page?.dataset.kitId;
  const receiptPilot = id === 'receipt-gap-review';
  const redirectReview = id === 'redirect-review-example';
  const receiptGuide = id === 'receipt-gap-workflow';
  const receiptFilterExample = receiptGuide && location.hash === '#paid-bill-filter';
  const captureGuide = id === 'questionnaire-capture-guide';
  const pdfTextGuide = id === 'pdf-text-proof-guide';
  const iiifSearchGuide = id === 'iiif-search-target-guide';
  const catalogGuide = id === 'catalog-capture-guide';
  const catalogCheck = id === 'catalog-capture-product-link-review';
  const signoffLaunchExample = id === 'redirect-signoff-verifier' && location.hash === '#launch-export';
  const promotedGuideRoutes = {
    'vod-package-guide':['/collections/media/vod-package-and-color-handoff.html','#byte-ranges','#audio-endpoints','#audio-order','#youtube-chapter-readiness','#black-frame-readback','#mp4-leading-edit','#mp4-media-clock-versus-edit-duration','#mp4-extended-uuid-header','#live-playlist-handoff','#subtitle-segment-coverage','#mpegts-wrap','#subtitle-anchor-alignment','#adjacent-subtitle-segments','#gif-loop-readback'],
    'csv-blank-record-guide':['/collections/commerce/csv-blank-records-pandas.html','#blank-row-audit','#nrows-vs-chunksize','#pandas-anti-nulls','#pandas-eof-engines','#quoted-empty-engines','#fastcsv-line-numbers','#pandas-line-three','#source-field-counts','#quoted-header-separator','#tsv-commas','#missing-final-field','#na-markers','#pandas-append-readback','#merge-null-keys','#merge-different-headings','#zh-note'],
      'print-collection-offer':['/print-size-check/collection-guide-sample.html','#scope','#listing','#listing-handoff','#worksheet-template','#worksheet-brief','#choose-guide-format','#delivery-readback','#buyer-download','#listing-ratio-label'],
    'kit-invitations-page':['/invitations/','#receiver-readbacks','#pilot-samples','#recent-handoff-feedback',
      '#computed-contrast','#input-format-examples','#label-in-name-boundaries','#manifest-icon-png-sizes',
      '#manifest-install-screenshots','#maskable-png-foreground','#music-phrase-two-tempos',
      '#png-background-palette-exercise','#rounding-plug','#python-field-notes','#catalog-capture-handoff',
      '#locale-handoff','#software-release-handoff','#web-manifest','#woo-update-identity'],
    'pwa-open-with-guide':['/collections/commerce/pwa-open-with-handoff.html','#declaration','#retest','#handoff'],
    'spreadsheet-export-guide':['/collections/commerce/spreadsheet-export-readback.html','#contact-import','#contact-id-update','#csv-parser-fixtures','#csv-position-only-handoff','#date-order-monthly-totals','#dbt-seed-identifier-readback','#csv-quoted-tab-delimiter','#duckdb-csv-bom','#duckdb-parquet-footer-counts','#parquet-logical-types','#csv-wrong-field-count-after-multiline','#chronstream-diagnostic-readback','#stream-default-order','#sqlite-affinity-csv-identifiers','#xlsx-sheet-tab-readback','#rapidcsv-empty-line-readback','#csv-repeated-header-row','#spreadsheet-refresh-stale-rows','#preview-save-duplicate',
      '#wix-import-readback','#chronstream-acceptance','#csv-writer-bare-cr','#csv-excel-separator-line','#excel-unicode-text','#csv-invoice-line-key','#csv-multiline-roundtrip','#csv-exact-line-endings','#integer-money-readback','#download-filename-contract','#csv-redirected-output','#csv-inferred-type-order','#prettytable-preamble-readback','#new-negative-apostrophe','#csv-parser-acceptance-receipt','#csv-excerpt-line-offset'],
    'csv-r-header-guide':['/collections/commerce/r-read-csv-duplicate-column-names.html','#reproduce','#readr','#header-only','#acceptance'],
    'refund-void-guide':['/collections/commerce/refund-and-void-credit-handoff.html','#shopify-allocation-readback','#refund-period-cutoff','#before-sending'],
    'migration-status-guide':['/collections/commerce/soft-404-after-migration.html','#capture','#slash-query-loss','#slash-drop','#slash-keep','#redirect-section-bookmark','#fictional','#repair','#wordpress-redirect-inventory','#cutover-approved-statuses','#cutover-captures','#index-html-versus-root','#wordpress-redirect-query-locale','#wrangler-pages-query-redirect','#statamic-redirect-csv-handles','#cloudflare-bulk-redirect-csv','#cloudflare-redirect-shadow','#redirect-inventory-acceptance','#legacy-newsroom-cutover','#redirect-import-second-pass','#wiki-folder-move-link-audit','#backlink-cutover-audit','#search-console-redirect-validation','#old-domain-still-in-google','#next-checks','#zh-note'],
    'stripe-charge-guide':['/collections/commerce/stripe-charge-amount-handoff.html','#amount-scale','#capture-vs-intent','#zh-note','#refund-snapshots','#balance-fees','#dispute-balance-join','#payout-membership','#mixed-channel-payout','#payout-total-matches-row-errors'],
    'shopify-catalog-guide':['/collections/commerce/variant-media-and-catalog-prices.html','#catalog-order-python','#json-upsert-preview','#variant-import-receipt','#supplier-variant-parent-review','#catalog-key-priority','#three-catalog-files','#supplier-sku-padding-hold','#merchant-variant-image-handoff','#product-gallery-readback','#variant-link-id','#fixed-price-handoff','#product-csv-overwrite','#product-csv-handoff','#country-price','#campaign-preview-parity','#gtin-sharing','#supplier-xml-sku-mapping','#supplier-sku-child-probe','#shipping-flag','#inventory-policy','#stock-vs-storefront','#variant-images','#inventory-policy-restore','#product-visibility','#visibility-spot-check','#market-publication'],
    'csv-duplicate-header-guide':['/collections/commerce/csv-duplicate-header-case.html','#guard','#csv-task-progress','#normalized-header','#header-parse-error','#required-csv-headers','#exact-csv-names','#pipe-delimited-header','#blank-amount-preview','#pandas-concat-columns','#pandas-literal-tsv-header','#punctuation-headings','#ordered-csv-headers','#preset-review-handoff','#generated-heading','#postgres-copy-default-fixture','#reproduce','#papaparse-transform-header-suffix','#sqlite-join-output','#db4s-csv-column-order','#tabularis-csv-suffix'],
    'srt-timing-guide':['/caption-preflight/worked-example.html','#resolve-srt-blink','#srt-overlap','#srt-overlap-video','#fix-srt-overlap','#srt-nested-overlap','#srt-overlap-report-scope','#caption-qa-vs-audio-sync','#japanese-line-break'],
    'srt-revision-guide':['/collections/media/srt-revision-handoff.html','#overlap-shortened','#translated-track'],
    'bank-import-guide':['/collections/commerce/bank-csv-import-checklist.html','#import-banner-vs-saved','#amount-direction-fixture','#non-ascii-payee-readback','#camt053-statement-coverage','#camt053-batch-details','#mt940-page-handoff','#statement-period-bridge','#ofx-fitid-account-scope','#split-batch-readback','#duckdb-decimal-preflight','#bank-workbook-statement-tab','#multiline-date-reject'],
    'map-delivery-guide':['/collections/print/map-delivery-coordinate-readback.html','#longitude-span','#turf-wrapped-bbox-shortcut','#geojson-line-parts','#tilejson-start-view','#tilejson-layer-zoom','#tilejson-zoom-directions','#maplibre-style-zoom-boundary','#stac-vector-tilejson-as-raster','#maplibre-style-source-layer','#tilejson-layer-id-delta','#tilejson-advertised-origin','#tilejson-request-y','#maplibre-line-gradient','#geojson-polygon-budget','#geojson-update-ids','#shapefile-cpg','#map-sprite-sheet-bounds','#row-direction','#geopackage-tolerance-boundary','#wmts-grid-and-layer-limits','#wms-request-order','#raster-and-arcs','#world-file-vs-gdal','#half-pixel-handoff','#geotiff-source-priority','#crop-and-resize','#rotated-crop-files','#point-to-pixel','#integer-nodata'],
    'metric-frame-guide':['/print-size-check/metric-frame-guide.html','#nearest-vs-minimum','#forty-by-fifty','#raster-orientation','#higher-image-ppi','#metric-versus-inch','#postcard-size-label','#postcard-pdf-readback','#a1-a2-photo-print','#a1-a2-300-ppi','#a2-poster-150','#a2-bleed-pixel-check','#gimp-poster-fit-proof'],
    'html-video-webvtt-guide':['/caption-preflight/webvtt-for-html-video.html','#get-cue-by-id','#find-all-cue-matches','#disabled-text-track','#separate-numbered-webvtt-exports','#literal-webvtt-punctuation','#zero-duration','#speaker-minute-overlap','#served-vtt-check','#format-word-in-dialogue',
      '#cdn-captions','#cue-layout','#region-references','#cue-order','#one-digit-webvtt-hour','#written-line-budget','#cue-export-preservation','#literal-timing-arrow','#literal-browser-test','#webvtt-italic-tags','#classroom-starter','#inline-timestamp-before-remux'],
    'srt-upload-guide':['/caption-preflight/srt-upload-troubleshooting.html','#srt-encoding','#srt-format','#srt-block','#missing-glyphs','#plays-out-of-sync','#srt-separator-parser-readback','#srt-clock-range','#srt-alignment-markers','#zero-duration-srt','#reversed-srt-time','#srt-blank-looking-separator','#thai-font-test'],
    'media-collection':['/collections/media/','#tools'],
    'commerce-collection':['/collections/commerce/','#tools'],
    'print-collection':['/collections/print/','#tools'],
    'zh-commerce-collection':['/zh/collections/commerce/','#tools'],
    'zh-print-collection':['/zh/collections/print/','#tools'],
    'zh-media-collection':['/zh/collections/media/','#tools'],
    'epub-reading-order-guide':['/collections/print/epub-primary-reading-order.html','#overlay-coverage','#med-009','#file-clock','#switch-test','#media-overlay-clip-continuity','#chapter-missing-from-toc','#toc-heading'],
    'epub-handoff-guide':['/collections/print/epub-container-and-isbn-handoff.html','#cover-declarations','#navigation-declarations','#navigation-broken-heading','#manifest-files','#rsc-001-case','#rsc-005-meta','#xml-characters','#package-metadata','#zip-member-order','#chapter-language','#chapter-image-alt','#spine-manifest-references','#audiobook-position','#chapter-fragments','#indesign-interview-handoff','#legacy-title-readback','#mdzip-embedded-bibliography','#mixed-spine-layout'],
    'sha256-delivery-guide':['/collections/media/compare-sha256-delivery-manifests.html','#zip-before-staging','#zip-directory-case','#verify-one-file','#mp4-sync-samples','#flac-stored-signature','#flac-comment-blocks','#flac-seek-table','#object-and-archive-readback','#checksum-copy-counts','#design-package','#tag-coverage','#payload-coverage'],
    'redirect-desk-landing':['/redirect-desk/','#manual-review','#redirect-template'],
    'redirect-signoff-verifier':['/redirect-desk/verify-signoff.html','#sheet'],
    'pdf-column-order-guide':['/collections/print/pdf-column-reading-order-proof.html','#worked-example','#single-column-stream-order','#table-continuation','#pdf-table-header-tags','#zh'],
    'browser-print-box-guide':['/print-size-check/asymmetric-bleed-guide.html','#browser-print-crop-marks','#unchanged-below-minimum','#bound-page','#proof-final-pdf','#all-page-review','#explicit-trim-not-fallback','#ink','#same-size-trim-origin','#dieline-versus-bleed','#wraparound-label-trim'],
    'dispatch-receipt-cutoff-guide':['/collections/commerce/dispatch-receipt-cutoff-proof.html','#worked-example','#handoff','#billing-units','#zh'],
  };
  const captionSample = id === 'caption-checklist-sample';
  const promotedGuide = captionSample || Object.hasOwn(promotedGuideRoutes,id);
  const [promotedGuideRoute,...promotedGuideBookmarks] = captionSample ? ['/caption-preflight/checklist-sample.html'] :
    promotedGuide ? promotedGuideRoutes[id] : [];
  function captureGuideEntry(){
    if(location.search === '?via=kit-field-notes') return 'field_notes_rss';
    if(location.search === '?via=kit-invitations') return 'kit_invitations';
    const keys = new URLSearchParams(location.search);
    if([...keys].length === 3 && keys.get('utm_source') === 'softwaretestingweekly' &&
      keys.get('utm_medium') === 'email' && /^issue-\d{1,6}$/.test(keys.get('utm_campaign') || ''))
      return 'software_testing_weekly';
    return null;
  }
  const receiptCapacity = id === 'receipt-pilot-csv-capacity-check';
  const receiptPreflight = receiptCapacity || id === 'bank-confirmed-ledger-split-check';
  const podcastEntries = ['podcast-rss-chapters-readiness','podcast-rss-itunes-block-readback','podcast-transcript-json-timing-check','podcast-rss-transcript-migration-diff','podcast-rss-transcript-declaration-review','podcast-rss-duplicate-enclosure-urls','podcast-enclosure-range-handoff','podcast-episode-duration-readback','podcast-opml-feed-url-preflight','podcast-rss-episode-art-preflight','podcast-rss-enclosure-attribute-check','podcast-feed-move-301-check','podcast-rss-release-date-migration-diff','podcast-rss-pubdate-order-check','podcast-rss-serial-episode-number-review'];
  const stripeEntries = ['stripe-payout-status-snapshot-review','stripe-payout-report-scope-check','stripe-charge-api-amount-readback','stripe-charge-refund-cumulative-readback','stripe-balance-transaction-fee-tieout','stripe-invoice-line-page-handoff'];
  const paypalCapture = id === 'paypal-capture-net-fee-readback';
  const tiffOrientation = id === 'tiff-scan-page-orientation-readback';
  const crmImport = id === 'crm-contact-import-email-overlap-check';
  const shopifyLaunch = id === 'shopify-redirect-launch-evidence-review';
  const csvEntries = ['csv-logical-record-width-review','duckdb-csv-generated-column-alias-review','csv-field-edge-space-roundtrip-review','csv-import-receipt-key-tieout','sku-leading-zero-match-review','csv-composite-key-integer-collision','csv-field-source-span-locator','csv-record-physical-line-locator','csv-negative-apostrophe-roundtrip-review','csv-multiline-field-roundtrip-review','csv-identifier-roundtrip-review','pandas-merge-null-key-preview','pandas-csv-na-marker-review','csv-import-header-collision-review','postgres-copy-csv-header-match-review','postgres-copy-csv-end-marker-review','sqlite-csv-destination-column-review','csv-saved-mapping-header-review','csv-mapping-preset-fit-review'];
  const shopifyEntries = ['shopify-variant-inventory-policy-readback','shopify-requires-shipping-readback','shopify-market-publication-capture-review','shopify-contextual-price-readback','shopify-variant-link-id-readback','shopify-product-csv-blank-overwrite-review','shopify-product-csv-variant-target-review'];
  const bankEntries = ['bank-csv-payment-multiplicity-review','camt053-debit-credit-summary-tieout','bank-csv-posted-date-cutoff-review','bank-statement-period-bridge-check'];
  const entryIds = ['web-manifest-start-url-resolution','iiif-edge-tile-region-readback','mp4-pasp-display-aspect-preview','png-physical-placement-size-review','mp4-sync-sample-table-readback','xml-namespace-expanded-name-readback','catalog-gtin-normalized-sharing-review','purchase-receipt-pack-label-quantity-review','woo-csv-variation-parent-preflight','gettext-po-source-duplicate-key-review','webvtt-track-inline-timestamp-review','csv-record-terminator-review','webvtt-style-block-boundary-review','purchase-uom-net-receipt-review','ical-nominal-duration-dst-readback','ical-all-day-dtend-readback','ustar-path-field-split-review','ical-recurrence-override-key-review','ical-recurrence-range-roundtrip-check','web-manifest-launch-handler-drift-review','web-manifest-open-with-extension-drift','pdf-extracted-txt-line-order-review','utf8-txt-hidden-character-locator','epub-nav-landmarks-readback','pandoc-citation-id-library-review','bug-report-evidence-handoff-review','pdf-form-handoff-missing-comment-review','exportify-playlist-track-count-compare','webvtt-export-cue-preservation-review','dxf-reference-line-length-review','dxf-insunits-handoff-review','seopress-shopify-redirect-rule-review','stl-binary-facet-length-review','gltf-external-resource-path-review','threemf-single-mesh-unit-envelope','h5p-library-version-presence-review','xliff12-review-state-roundtrip','xliff20-segment-inline-code-review','mkv-font-attachment-media-type-review','ass-style-font-family-handoff','catalog-product-gallery-readback','subtitle-millisecond-rounding-collapse-review','supplier-ap-balance-bridge-review','actual-firefly-dry-run-report-compare','epub-toc-spine-coverage-review','epub-opf-navigation-declaration-review','packaging-label-listing-log-review','sitemap-child-url-coverage-review','srt-paginated-export-boundary-review','srt-revision-ignore-numbers','bigquery-ndjson-physical-record-review','csvw-composite-primary-key-duplicates','pdf-print-crop-media-size-readback','sitemap-redirect-canonical-capture-check','pptx-slide-emu-size-readback','xlsx-worksheet-literal-cell-storage-review','zip-delivery-case-collision-review','json-pointer-exact-value-readback','wholesale-tier-order','supplier-ap-activity-summary-tieout','pdf-extracted-snippet-spacing-review','srt-missing-cue-separator-review','docx-table-repeating-header-readback','idml-document-page-size-review','camt053-pagination-sequence-review','stock-import-movement-readback','hls-variant-rendition-group-check','catalog-capture-product-link-review','catalog-product-page-capture-check','xlsx-workbook-date-system-readback','receipt-close-export-scope-check','csv-blank-record-count-review','scorm-zip-relative-asset-readback','scorm-item-resource-reference-check','receipt-pilot-csv-capacity-check','redirect-utm-hop-check','shopify-redirect-launch-evidence-review','shopify-product-visibility-readback','hls-webvtt-align-to-presentation-anchor','hls-webvtt-segment-cue-coverage','paypal-capture-net-fee-readback','pdf-bound-interior-bleed-preflight','tiff-scan-page-orientation-readback','tiff-scan-page-density-readback','payout-itemized-net-tieout','bank-statement-export-balance-tieout','hubspot-contact-update-record-id-preflight','crm-contact-import-email-overlap-check','webp-riff-padding-readback',...bankEntries,...shopifyEntries,...csvEntries,...podcastEntries,...stripeEntries];
  const readmeBookmarks = {
    'scorm-zip-root-manifest-check':'#example',
    'wcag-text-contrast-size-threshold':'#worked-example',
    'apng-animation-control-frame-count-review':'#maintenance-workflow',
  };
  const mediaBookmarks = {'caption-preflight':'#caption-input-heading','srt-utf8':'#convert-title','srt-webvtt-export':'#webvtt-srt-file','webvtt-cue-time-order-review':'#tool-vtt-file'};
  const printOffer = id === 'print-collection-offer';
  const entry = id === 'gltf-required-extension-receiver-check' && location.search === '?ref=threejsresources' && !location.hash
    ? 'threejsresources_link'
    : printOffer && location.search === '?via=kit-print-results' && location.hash === '#scope'
    ? 'kit_print_results'
    : captionSample && location.search === '?via=kit-caption-results' && location.hash === '#checklist-pilot'
    ? 'kit_caption_results'
    : location.search === '?via=kit-media-directory' && Object.hasOwn(mediaBookmarks,id) && location.hash === mediaBookmarks[id]
    ? 'kit_media_directory'
    : location.search === '?via=kit-readme' && Object.hasOwn(readmeBookmarks,id) && location.hash === readmeBookmarks[id]
    ? 'kit_readme'
    : id === 'pdf-proof-final-trim-bleed-review' &&
    location.search === '?utm_source=github&utm_medium=referral&utm_campaign=ai_tool_lab_builder_call'
    ? 'ai_tool_lab_builder_call'
    : signoffLaunchExample && location.search === '?example=launch-scope&via=kit-field-notes' ? 'field_notes_rss'
    : signoffLaunchExample && location.search === '?example=launch-scope&via=kit-invitations' ? 'kit_invitations'
    : receiptFilterExample && location.search === '?via=kit-field-notes' ? 'field_notes_rss'
    : receiptFilterExample && location.search === '?via=kit-invitations' ? 'kit_invitations'
    : id === 'maplibre-line-gradient-source-check' && location.search === '?via=kit-print-guide' && location.hash === '#example' ? 'kit_print_guide'
    : id === 'scorm-zip-root-manifest-check' && location.search === '?via=scorm-tools-directory' ? 'scorm_tools_directory'
    : id === 'caption-preflight' && location.search === '?via=kit-srt-timing' && location.hash === '#caption-input-heading' ? 'kit_srt_timing_guide'
    : location.search === '?via=kit-webvtt-guide' &&
      ((id === 'srt-webvtt-export' && ['', '#example'].includes(location.hash)) ||
       (id === 'caption-preflight' && location.hash === '#caption-input-heading')) ? 'kit_webvtt_guide'
    : id === 'zip-delivery-case-collision-review' && location.search === '?via=kit-checksum-guide' &&
      ['', '#report-archive-case', '#expected-archive-paths'].includes(location.hash) ? 'kit_checksum_guide'
    : id === 'print-size-check' && location.search === '?example=pixel-minimum&via=kit-print-guide' && location.hash === '#pixel-target' ? 'kit_print_guide'
    : id === 'print-size-check' && /^\?example=(frame-fit|frame-crop|mat-opening)&via=designer-news$/.test(location.search) && location.hash === '#result' ? 'kit_designer_news'
    : id === 'srt-ass-alignment-marker-review' && location.search === '?via=kit-srt-upload-guide' && !location.hash ? 'kit_srt_upload_guide'
    : id === 'tilejson-scheme-request-row-readback' && location.search === '?via=kit-tilejson-zoom-check' && !location.hash ? 'kit_tilejson_zoom_check'
    : id === 'flac-streaminfo-md5-handoff-review' && location.search === '?via=kit-flac-audio-fields' && !location.hash ? 'kit_flac_audio_fields'
    : id === 'ifc-revision-globalid-inventory-review' && location.search === '?via=kit-ifc-handoff' && location.hash === '#ifc-before-file' ? 'kit_ifc_handoff'
    : id === 'utf8-txt-hidden-character-locator'
    ? location.search === '?via=kit-print-guide' ? 'kit_print_guide'
    : location.search === '?via=kit-invitations' ? 'kit_invitations' : null
    : receiptPreflight && location.search === '?via=kit-receipt-guide' ? 'kit_receipt_guide'
    : receiptPreflight && location.search === '?via=kit-receipt-offer' ? 'kit_receipt_offer'
    : captureGuide ? captureGuideEntry() : (pdfTextGuide||catalogGuide||iiifSearchGuide)
    ? (location.search === '?via=kit-invitations' ? 'kit_invitations'
      : location.search === '?via=kit-field-notes' ? 'field_notes_rss' : null) : entryIds.includes(id)
    ? location.search === '?via=kit-field-notes' ? 'field_notes_rss'
    : location.search === '?via=kit-invitations' ? 'kit_invitations'
    : id === 'srt-missing-cue-separator-review' && location.search === '?via=kit-srt-upload-guide' ? 'kit_srt_upload_guide'
    : ['srt-revision-ignore-numbers','srt-paginated-export-boundary-review'].includes(id) && location.search === '?via=kit-srt-revision-guide' ? 'kit_srt_revision_guide'
    : bankEntries.includes(id) && location.search === '?via=kit-bank-guide' ? 'kit_bank_guide'
    : ['supplier-ap-activity-summary-tieout','supplier-ap-balance-bridge-review'].includes(id) && location.search === '?via=kit-supplier-guide' ? 'kit_supplier_guide'
    : podcastEntries.includes(id) && location.search === '?via=kit-podcast-guide' ? 'kit_podcast_guide'
    : stripeEntries.includes(id) && location.search === '?via=kit-stripe-guide' ? 'kit_stripe_guide'
    : csvEntries.includes(id) && location.search === '?via=kit-csv-guide' ? 'kit_csv_guide'
    : crmImport && location.search === '?via=kit-spreadsheet-guide' ? 'kit_spreadsheet_guide'
    : catalogCheck && location.search === '?via=kit-catalog-capture-guide' ? 'kit_catalog_capture_guide'
    : shopifyEntries.includes(id) && location.search === '?via=kit-shopify-guide' ? 'kit_shopify_guide'
    : (id === 'redirect-utm-hop-check'||shopifyLaunch) && location.search === '?via=kit-redirect-guide' ? 'kit_redirect_guide'
    : paypalCapture && location.search === '?via=kit-paypal-guide' ? 'kit_paypal_guide'
    : (id === 'pdf-bound-interior-bleed-preflight'||id === 'pdf-extracted-snippet-spacing-review'||tiffOrientation) && location.search === '?via=kit-print-guide' ? 'kit_print_guide' : null
    : receiptPilot && location.search === '?via=kit-invitations' ? 'kit_invitations'
    : receiptPilot && location.search === '?via=kit-receipt-guide' ? 'kit_receipt_guide'
    : receiptPilot && location.search === '?via=kit-bank-import-guide' && location.hash === '#one-item-check' ? 'kit_bank_import_guide'
    : receiptPilot && location.search === '?via=kit-receipt-capacity' ? 'kit_receipt_capacity'
    : redirectReview && location.search === '?via=kit-invitations' ? 'kit_invitations'
    : redirectReview && location.search === '?via=kit-redirect-desk' ? 'kit_redirect_desk'
    : redirectReview && location.search === '?via=kit-migration-inventory' && location.hash === '#review-scope' ? 'kit_migration_inventory'
    : redirectReview && location.search === '?via=kit-redirect-guide' ? 'kit_redirect_guide'
    : id === 'redirect-check' && location.search === '?via=kit-redirect-review' && location.hash === '#input-title' ? 'kit_redirect_review'
    : receiptPilot && location.search === '?via=kit-receipt-scope' ? 'kit_receipt_scope' : null;
  const caption = id === 'caption-preflight';
  const utf8 = id === 'srt-utf8';
  const signoff = id === 'redirect-signoff';
  const checker = id === 'redirect-check';
  const compare = id === 'redirect-compare';
  const print = id === 'print-size-check';
  const route = promotedGuide ? promotedGuideRoute : iiifSearchGuide ? '/collections/print/iiif-search-target-readback.html' : redirectReview ? '/redirect-desk/sample-review.html' : receiptPilot ? '/receipt-gap-review/' : receiptGuide ? '/receipt-gap-review/workflow-invite.html' : captureGuide ? '/collections/commerce/questionnaire-full-page-capture-handoff.html' : catalogGuide ? '/collections/commerce/catalog-capture-product-link.html' : pdfTextGuide ? '/collections/print/pdf-text-extraction-proof.html' : caption ? '/caption-preflight/' : utf8 ? '/caption-preflight/utf8/' : signoff ? '/redirect-desk/signoff/' : checker ? '/redirect-desk/check.html' : compare ? '/redirect-desk/compare.html' : print ? '/print-size-check/' : '/tools/' + id + '/';
  // Recognize only fixed labels at the release destination. Never forward a query value.
  const ownedBareBookmarks = {
    'json-schema-tuple-tail-migration-check':['#zod-rest'],
    'postgres-sequence-setval-next-preview':['#sequence-state'],
    'podcast-rss-pubdate-order-check':['#same-pubdate'],
    'peppol-payable-amount-readback':['#missing-prepayment'],
    'shot-handle-pull':['#otio-cut','#missing-handles'],
    'ttml-media-frame-multiplier-readback':['#ttml-cue-pairs'],
    'ogg-opus-granule-position-readback':['#audio-clock','#opus-clip-end'],
    'opentype-loca-glyph-byte-span-review':['#font-trace','#space-width'],
    'json-i-json-duplicate-member-review':['#staged-json','#unicode-names','#before-rewrite','#format-compare','#check-json-ci'],
    'openexr-display-data-window-check':['#exr-trace','#sample-exr'],
    'podcast-rss-transcript-declaration-review':['#format-pair'],
    'mp4-sync-sample-table-readback':['#sync-coverage'],
    'podcast-transcript-json-timing-check':['#trim-point'],
    'variant-option-collisions':['#sku-reuse'],
    'product-variant-option-publish-order-review':['#blocked-groups'],
    'webvtt-track-inline-timestamp-review':['#tag-capacity'],
    'webvtt-inline-timestamp-window':['#earlier-tags'],
    'ffprobe-audio-order-handoff':['#track-map'],
    'png-ihdr-sample-depth-readback':['#rgba-depth'],
    'json-patch-array-move-index-preview':['#move-forward'],
    'flac-cdda-cuesheet-sector-alignment':['#audio-clock','#offset-sum'],
    'ffprobe-av-endpoint-review':['#duration-gap','#late-subtitles'],
    'catalog-product-gallery-readback':['#featured-swap'],
    'catalog-shared-product-url-variant-review':['#url-collapse'],
    'bank-statement-export-balance-tieout':['#sign-gap'],
    'bank-csv-transaction-id-overlap-check':['#id-counts'],
    'flac-streaminfo-md5-handoff-review':['#signature-difference'],
    'flac-vorbis-comment-block-review':['#metadata-end'],
    'yaml-core-literal-scalar-key-collision':['#note-properties'],
    'flac-seektable-metadata-readback':['#frame-span'],
    'flac-seekpoint-order-review':['#last-sample'],
    'ical-nominal-duration-dst-readback':['#day-length','#day-then-hour'],
    'ical-timed-exclusive-end-local-day-review':['#end-clock'],
    'robots-txt-user-agent-group-check':['#selected-rules'],
    'webvtt-region-reference-review':['#layout-case'],
    'hls-webvtt-align-to-presentation-anchor':['#segment-case'],
    'hls-webvtt-segment-cue-coverage':['#segment-case'],
    'python-wheel-filename-tag-match':['#linux-wheel'],
    'shopify-variant-link-id-readback':['#variant-case'],
    'shopify-variant-id-drift-review':['#variant-case'],
    'podcast-enclosure-file-readback':['#enclosure-case'],
    'podcast-enclosure-range-handoff':['#capture','#enclosure-case'],
    'podcast-rss-enclosure-attribute-check':['#enclosure-reuse'],
    'vcard-structured-name-component-readback':['#name-case'],
    'podcast-feed-move-301-check':['#feed-route'],
    'redirect-utm-hop-check':['#campaign-details'],
    'gif-loop-extension-readback':['#loop-offsets'],
    'webp-animation-frame-duration-review':['#webp-delay'],
    'podcast-opml-feed-url-preflight':['#opml-compare'],
    'ical-all-day-dtend-readback':['#duration-end','#week-overlap'],
    'wav-riff-data-extent-review':['#wav-header-bounds','#wav-pad','#wav-stream'],
    'xml-encoding-prefix-declaration-review':['#xml-bom-conflict'],
    'woff2-header-length-readback':['#woff-lfs','#woff-directory-space','#compare-download','#ots-signature','#woff-file','#woff-ots'],
    'apng-frame-delay-readback':['#apng-play','#apng-delay-file','#f-pairs'],
    'csv-field-edge-space-roundtrip-review':['#space-or-edit'],
    'podcast-rss-release-date-migration-diff':['#guid-coverage'],
    'podcast-rss-transcript-migration-diff':['#guid-coverage'],
    'mp4-mdhd-media-duration-review':['#mdhd-width'],
    'mp4-box-header-size-readback':['#uuid-offset'],
    'pdf-extracted-snippet-spacing-review':['#ocr-invoice','#blank-extraction'],
    'bank-csv-monthly-date-shift-review':['#equal-swap'],
    'srt-revision-ignore-numbers':['#srt-wrap'],
    'pandoc-citation-id-library-review':['#duplicate-csl'],
    'discount-stack-audit':['#coupon-order-example'],
    'json-schema-required-presence-review':['#required-case'],
    'json-schema-no-additional-property-review':['#array-items'],
    'http-redirect-captured-hop-linkage-review':['#cutover-check'],
    'unicode-normalized-key-collision-review':['#nfkc-width'],
    'odoo-external-id-model-scope-review':['#duplicate-registry'],
    'sqlite-bind-parameter-batch-plan':['#sqlite-variable-limit'],
    'xlsx-sheet-dimension-bounds-review':['#openpyxl-read-only'],
    'pdfimages-effective-ppi-review':['#powershell-list','#scan-size','#placed-image-size','#reused-image'],
    'png-gama-fixed-point-readback':['#gamma-bytes'],
    'dns-soa-serial-rollover-order':['#half-space'],
    'mbtiles-xyz-tms-row-readback':['#zoom-zero'],
    'stripe-payout-report-scope-check':['#missing-payout'],
    'parquet-row-group-count-tieout':['#empty-row-groups','#f-groups'],
    'bank-csv-amount-direction-preflight':['#debit-sign-test'],
    'geojson-antimeridian-bbox-readback':['#split-bbox','#stac-3d-bbox'],
    'geotiff-single-nodata-tag-fit':['#nodata-per-band'],
    'csv-logical-record-width-review':['#width-file','#quoted-task'],
    'csv-composite-key-integer-collision':['#catalog-keys','#integer-key-file','#cast-exclusions','#catalog-order-test'],
    'json-schema-oneof-branch-outcome-review':['#oneof-number'],
    'json-schema-contains-match-count-review':['#contains-bounds'],
    'json-schema-prefixitem-type-review':['#tuple-length'],
    'annotation-text-quote-context-locator':['#quote-space'],
    'xsd-decimal-digit-facet-review':['#quantity-digits'],
    'mp4-stts-decode-duration-tieout':['#same-totals'],
    'mp4-stts-decode-cadence-review':['#same-average'],
    'supplier-case-order':['#split-requests'],
    'pdf-page-size-outliers':['#trim-tolerance'],
    'srt-missing-cue-separator-review':['#srt-space-tab-example','#srt-period'],
    'epub-smil-audio-clip-continuity-review':['#clip-boundaries','#three-tones','#switch-recordings','#smil-review-pilot'],
    'ttml-media-tick-cue-readback':['#tick-rate-seconds'],
    'subtitle-millisecond-rounding-collapse-review':['#one-ms-tie'],
    'openapi-operation-parameter-override-review':['#query-required'],
    'openapi-response-code-precedence-review':['#status-range'],
    'billing-time-entry-rounding-scope':['#time-rounding-tsv','#exact-boundary','#offset-groups','#one-invoice-line-example','#solidtime-csv-example','#rounding-example','#task-rounding-example'],
    'epub-rootfile-path-readback':['#rootfile-case-example'],
    'sku-case-collision':['#sku-case-handoff'],
    'jpeg-icc-app2-segment-coverage':['#local-jpeg-header'],
    'json-binary64-integer-precision-review':['#before-formatting','#integer-review-file','#json-parse-id-collision'],
    'json-pointer-exact-value-readback':['#form-null-readback'],
    'wcag-focus-indicator-area-budget':['#screenshot-scale'],
    'gerber-job-zip-layer-readback':['#one-zip'],
    'music-bars-runtime':['#music-tempo-lesson'],
    'encode-size-budget':['#check-export-size'],
    'chapter-ffmetadata':['#avi-chapters','#chapter-readback','#podcast-rss-chapters'],
    'bwf-bext-time-reference-handoff':['#bwf-clock-example'],
    'label-pitch-drift':['#verify-label-pitch'],
    'shapefile-dbf-cpg-encoding-readback':['#cpg-sidecar-example'],
    'panorama-tile-budget':['#capture-check'],
    'iiif-image-output-limit-check':['#client-service-limit-proof','#exact-ratio-fit'],
    'csv-blank-record-count-review':['#source-count'],
    'csv-identifier-roundtrip-review':['#identifier-before','#pandas-append-identifiers','#identifier-scientific-notation'],
    'atom-entry-alternate-link-fallback':['#atom-example'],
    'atom-entry-author-fallback':['#atom-example'],
    'atom-entry-required-element-counts':['#atom-example'],
    'atom-entry-summary-trigger':['#atom-example'],
    'crm-contact-import-email-overlap-check':['#f-scope'],
    'csv-field-source-span-locator':['#source-span-file'],
    'csv-import-header-collision-review':['#csv-local-input'],
    'csv-multiline-field-roundtrip-review':['#mixed-separators'],
    'csv-record-physical-line-locator':['#psv-line-numbers','#miller-line-map'],
    'csv-repeated-header-row-review':['#f-delimiter'],
    'csvw-composite-foreign-key-coverage':['#openmage-website-example'],
    'csvw-composite-primary-key-duplicates':['#local-invoice-keys','#depot-key-edition-a','#depot-key-edition-b'],
    'csvw-positional-header-title-review':['#local-header'],
    'duckdb-csv-bom-quoted-prefix-review':['#duckdb-bom-csv'],
    'epub-mimetype-prefix-check':['#member-order-example'],
    'epub-opf-manifest-zip-member-review':['#path-case'],
    'epub-overlay-duration-total-tieout':['#audiobook-position-example'],
    'epub-package-identifier-reference-readback':['#opf-identifier-input','#opf-prefix-comparison'],
    'gdal-world-file-corner-origin-check':['#f-coeff'],
    'gltf-required-extension-receiver-check':['#extension-example'],
    'hls-webvtt-timestamp-map-readback':['#cue-rollover'],
    'ical-recurrence-override-key-review':['#occurrence-file'],
    'idml-document-page-size-review':['#idml-local-file'],
    'json-locale-dotted-key-collision-review':['#before-flattening'],
    'linear-barcode-quiet-zone-proof':['#f-unit'],
    'merchant-item-group-family-tieout':['#woo-parent-mapping'],
    'mkv-subtitle-disposition-review':['#embedded-mkv-fixture'],
    'ocr-sidecar-page-coverage':['#ocr-presence'],
    'opentype-hmtx-tail-metric-readback':['#font-trace'],
    'pandas-merge-null-key-preview':['#null-anti-join'],
    'pcb-bom-placement-designator-check':['#kicad-csv-placement','#jlcpcb-cpl','#kibot-scope','#literal-designators','#grouped-refs','#native-bom','#case-only'],
    'pcb-placement-coordinate-readback':['#kicad-csv-example','#axis-tolerance'],
    'docx-table-repeating-header-readback':['#repeat-header-rows'],
    'pdf-page-trim-origin-outliers':['#local-trim-origin-pdf'],
    'pdf-proof-final-trim-bleed-review':['#pdfcpu-bleed-example','#local-proof-pdfs'],
    'postgres-copy-csv-null-review':['#both-force-options','#spreadsheet-save'],
    'postgres-copy-csv-default-marker-review':['#copy-default-reproduce','#unexpected-default-marker'],
    'postgres-copy-csv-end-marker-review':['#copy-marker-case'],
    'bigquery-ndjson-physical-record-review':['#manifest-gap'],
    'sitemap-lastmod-change-review':['#clean-rebuild','#lastmod-time-zones'],
    'shopify-variant-inventory-policy-readback':['#sold-out-with-stock'],
    'sqlite-csv-destination-column-review':['#sqlite-metadata-file','#import-header-file'],
    'srt-webvtt-export':['#speaker-overlap-example'],
    'tilejson-vector-layer-zoom-check':['#layer-zoom-compare','#f-checkZoom','#tilejson-layer-file'],
    'utf8-txt-hidden-character-locator':['#feff-pair'],
    'webvtt-cue-payload-arrow-review':['#arrow-or-separator'],
    'webvtt-export-cue-preservation-review':['#cue-edge-whitespace-example'],
    'xlsx-workbook-date-system-readback':['#excel-date-time-pair'],
    'zip-delivery-case-collision-review':['#windows-zip-names','#zip-unicode-compare'],
  };
  const signoffSearch = ['', '?example=two-targets', '?ref=producthunt', '?utm_source=producthunt'];
  const validLocation = printOffer ? entry === 'kit_print_results' || (!location.search && ['',...promotedGuideBookmarks].includes(location.hash)) : redirectReview
    ? (!location.search && location.hash === '#review-delivery-preview') ||
      ((!location.search || entry !== null) && ['', '#review-scope','#new-conflicts'].includes(location.hash))
    : receiptPilot
    ? (!location.search || entry !== null) && ['', '#interest','#choose-review','#inputs','#export-coverage','#export-readiness','#one-item-check','#deliverables','#example'].includes(location.hash)
    : receiptGuide
    ? (receiptFilterExample && (!location.search || entry !== null)) ||
      (!location.search && ['', '#blank-client-request','#worked-questions','#before-chasing','#receipt-index-template','#partial-receipt-email','#ambiguous-receipt-email','#bank-export-check','#bank-export-repeated-id','#bank-versus-ledger','#confirmed-ledger-split','#payment-shapes','#after-reply','#reply-control'].includes(location.hash))
    : captureGuide ? (!location.search && location.hash === '#check-screenshot-filenames') || ['', '#onboarding-observation-card', '#one-path-qa-pilot'].includes(location.hash) && (!location.search || entry !== null)
    : catalogGuide ? (!location.search || entry !== null) && ['', '#wide-csv', '#spreadsheet-paste', '#line-map', '#zh-note', '#position-only-followup', '#migration-coverage'].includes(location.hash)
    : captionSample ? entry === 'kit_caption_results'
    : promotedGuide ? (!location.search && ['',...promotedGuideBookmarks].includes(location.hash)) ||
      (signoffLaunchExample && (location.search === '?example=launch-scope' || entry !== null))
    : iiifSearchGuide ? (!location.search || entry !== null) && ['', '#worked-example', '#feedback', '#zh'].includes(location.hash)
    : pdfTextGuide ? (!location.search || entry !== null) && ['', '#continuous-txt-readback', '#public-pdf-control-readback', '#adjacent-word-lists', '#editable-table-readback', '#excel-table-readback', '#unreadable-form-values', '#section-key-table-diff', '#single-rule-wrapped-description', '#screenshot-pdf-text-layer', '#print-tail-page', '#scan-orientation'].includes(location.hash)
    : caption
    ? entry === 'kit_srt_timing_guide' || entry === 'kit_webvtt_guide' || (!location.search && location.hash === '#caption-input-heading') ||
      (location.hash==='#results' && ['?example=srt-overlap','?example=srt-touching',
        '?example=srt-nested-overlap','?example=srt-stacked-overlap','?example=srt-blink-gap',
        '?example=japanese-line','?example=japanese-wrap','?example=emoji-split','?example=emoji-joined','?example=duration-errors','?example=long-cue'].includes(location.search)) ||
      ['', '#results'].includes(location.hash) && ['', '?example=qa-handoff', '?example=short-cue',
        '?example=delivery-gap', '?example=delivery-recheck', '?example=delivery-shortened',
        '?example=line-count', '?example=line-count-recheck'].includes(location.search)
    : utf8
    ? (!location.search && ['#thai-srt','#invalid-byte'].includes(location.hash)) || ['', '#convert-title', '#why-utf8'].includes(location.hash) &&
      ['', '?example=utf16', '?example=utf8-bom', '?example=renamed-vtt', '?example=renamed-ass',
        '?example=bad-timecode', '?example=replacement', '?example=windows-1252',
        '?example=windows-1256', '?example=windows-874', '?example=gb18030', '?example=late-accent', '?example=windows-1252&via=subtle'].includes(location.search)
    : compare
    ? ['', '#results', '#revision-preflight'].includes(location.hash) && ['', '?example=reviewed', '?example=new-conflicts'].includes(location.search)
    : checker
    ? entry === 'kit_redirect_review' || (['#paste-csv','#query-split','#trace-redirect-loops','#local-redirect-summary','#find-redirect-conflicts','#shared-help'].includes(location.hash) && !location.search) ||
      (location.search === '?example=map-findings' && location.hash === '#finding-tools') ||
      (['?example=query-split','?example=one-row-import','?example=map-findings','?example=map-reviewed'].includes(location.search) && location.hash === '#result') ||
      (['', '#signoff-next'].includes(location.hash) && ['', '?example=map-findings', '?example=map-findings&via=shopify-community'].includes(location.search))
    : signoff
    ? (!location.search && location.hash === '#one-old-path') || ['', '#run-title', '#preview-title'].includes(location.hash) && signoffSearch.includes(location.search)
    : print
    ? (!location.search && ['#print-inch-example','#frame-pixel-minimum'].includes(location.hash)) ||
      (location.search === '?example=frame-shortfall' && location.hash === '#crop-preview-title') || ['', '#result', '#buyer-frame-reply', '#two-size-buyer-reply', '#framer-note', '#pixel-target', '#postcard-comparison'].includes(location.hash) &&
      ['', '?example=inch-cm', '?example=metric-border', '?example=frame-crop', '?example=frame-fit',
        '?example=square-listing', '?example=mat-opening'].includes(location.search) ||
      location.hash === '#pixel-target' && (['?example=pixel-minimum','?example=a1-photo','?example=a2-photo',
        '?example=a2-photo-300','?example=a2-poster-150','?example=a2-cut-control','?example=a2-bleed-shortfall'].includes(location.search) || entry === 'kit_print_guide') ||
      (location.hash === '#artwork' && location.search === '?size=poster-36x48') ||
      entry === 'kit_designer_news'
    : (!location.search || entry !== null) && (!location.hash || ['#example','#worked-example'].includes(location.hash) ||
      (!location.search && route === '/tools/' + id + '/' && location.hash === '#input-heading') ||
      (id === 'csv-field-edge-space-roundtrip-review' && entry === 'kit_csv_guide' && location.hash === '#space-or-edit') ||
      (catalogCheck && entry === 'kit_catalog_capture_guide' && ['#catalog-capture-csv','#f-src'].includes(location.hash)) ||
      (!location.search && Object.hasOwn(ownedBareBookmarks,id) && ownedBareBookmarks[id].includes(location.hash)) ||
      (id === 'campaign-tag-coverage' && ['#campaign-csv-input','#umami-campaign-example'].includes(location.hash)) ||
      (id === 'epub-nav-page-list-declaration-review' && location.hash === '#readest-page-list-example') ||
      (id === 'wmts-tile-matrix-limits-readback' && location.hash === '#openlayers-layer-edge') ||
      (id === 'protobuf-field-mask-json-path-preview' && location.hash === '#buf-fieldmask-roundtrip') ||
      (id === 'csv-repeated-header-row-review' && location.hash === '#visidata-stock-example') ||
      (id === 'csv-multiline-field-roundtrip-review' && location.hash === '#quoted-bare-cr') ||
      (id === 'csv-bank-date-order-preflight' && location.hash === '#impossible-date-evidence') ||
      (id === 'srt-missing-cue-separator-review' && ['#french-crlf-example','#srt-separator-local-file'].includes(location.hash)) ||
      (id === 'csv-logical-record-width-review' && ['#compare-separators','#quoted-delimiter'].includes(location.hash) && (!location.search || entry === 'kit_csv_guide')) ||
      (id === 'csv-record-physical-line-locator' && ['#pandas-eof-quote','#pandas-parser-error','#postgres-copy-line','#go-csv-field-count','#go-quote-column','#fastcsv-lookup','#message-record-example','#rust-csv-position-example','#rapidcsv-empty-line-example','#line-locator-encoding','#line-locator-file','#csv-boundary-readback','#excel-separator-example'].includes(location.hash)) ||
      (id === 'csv-money-integer-scale-readback' && ['#fixed-dot-exercise','#missing-amount-exercise'].includes(location.hash)) ||
      (id === 'csv-identifier-roundtrip-review' && location.hash === '#dbt-seed-readback') ||
      (id === 'flac-vorbis-comment-block-review' && ['#flac-comment-examples','#flac-comment-file'].includes(location.hash)) ||
      (id === 'mp4-elst-leading-empty-edit-review' && ['#edit-list-exercise','#edit-list-tsv','#edit-list-movie-file'].includes(location.hash)) ||
      (id === 'purchase-uom-net-receipt-review' && ['#purchase-uom-input','#purchase-uom-file','#purchase-uom-exercise','#f-rows'].includes(location.hash)) ||
      (id === 'ifc-revision-globalid-inventory-review' && location.hash === '#ifc-before-file') ||
      (id === 'epub-spine-manifest-reference-review' && location.hash === '#opf-spine-input') ||
      (id === 'pcm-payload-size' && location.hash === '#short-clips') ||
      (id === 'month-end-receipt-reply-control' && location.hash === '#bank-debit') ||
      (id === 'csv-negative-apostrophe-roundtrip-review' && location.hash === '#decimal-comma') ||
      (id === 'excel-mixed-reference-copy-readback' && location.hash === '#last-row') ||
      (id === 'receipt-close-export-scope-check' && location.hash === '#regional-date-example') ||
      (id === 'stripe-balance-transaction-fee-tieout' && ['#dispute-balance-example','#zero-fee-details'].includes(location.hash)) ||
      (id === 'ustar-path-field-split-review' && location.hash === '#equal-byte-paths') ||
      (id === 'web-manifest-icon-png-sizes-check' && ['#manifest-sizes-local','#manifest-sizes-file','#manifest-icon-png-file'].includes(location.hash)) ||
      (id === 'docx-template-variable-run-split-review' && location.hash === '#variable-run-example') ||
      (id === 'pptx-slide-emu-size-readback' && ['#local-pptx','#pptx-canvas-comparison'].includes(location.hash)) ||
      (id === 'xlsx-worksheet-literal-cell-storage-review' && ['#xlsx-display-storage','#xlsx-quantity-storage','#xlsx-literal-file'].includes(location.hash)) ||
      (id === 'bank-csv-payment-multiplicity-review' && ['#amount-spelling','#non-ascii-payee-demo'].includes(location.hash)) ||
      (id === 'zip-delivery-case-collision-review' && ['#report-archive-case','#expected-archive-paths'].includes(location.hash)) ||
      (id === 'json-pointer-exact-value-readback' && location.hash === '#report-dot-path') ||
      (id === 'csv-import-header-collision-review' && ['#report-tsv-example','#importer-readback','#word-run-headings','#one-hot-csv','#r-name-repair'].includes(location.hash)) ||
      (id === 'pandas-merge-null-key-preview' && location.hash === '#different-keys-example') ||
      (id === 'sku-leading-zero-match-review' && location.hash === '#qsv-example') ||
      (id === 'order-shipment-balance' && location.hash === '#loqmetra-dispatch-example') ||
      (id === 'utf8-filename-component-budget-review' && location.hash === '#ant-renamer-epub-example') ||
      (id === 'xlsx-defined-name-scope-review' && location.hash === '#acme-print-area-example') ||
      (id === 'mp4-stts-decode-duration-tieout' && location.hash === '#handcheck-cadence-example') ||
      (id === 'csv-field-source-span-locator' && location.hash === '#wger-routine-example') ||
      (id === 'pdf-rotated-page-userunit-size' && ['#label-crop-example','#qpdf-rotation-control'].includes(location.hash)) ||
      (id === 'ocr-sidecar-page-coverage' && location.hash === '#ocr-merged-sidecar-range') ||
      (id === 'zip-unicode-path-name-crc-review' && location.hash === '#zipjs-name-crc-control') ||
      (id === 'flac-streaminfo-md5-handoff-review' && location.hash === '#flac-retag-pair') ||
      (id === 'ofx-fitid-account-scope-check' && location.hash === '#ofxtools-three-row') ||
      (id === 'pdf-print-crop-media-size-readback' && location.hash === '#local-label-pdf') ||
      (id === 'pdffonts-embedding-handoff' && location.hash === '#compare-font-names') ||
      (id === 'csvw-composite-primary-key-duplicates' && ['#airport-alias-example','#conversation-billing-repeats'].includes(location.hash)) ||
      (id === 'bigquery-ndjson-physical-record-review' && ['#billing-log-completeness','#chronstream-framing'].includes(location.hash)) ||
      (id === 'ical-rrule-until-kind-review' && location.hash === '#task-migration-example') ||
      (id === 'mp4-sync-sample-table-readback' && entry === 'field_notes_rss' && location.hash === '#sync-coverage') ||
      (id === 'zip-delivery-case-collision-review' && entry === 'field_notes_rss' && location.hash === '#zip-unicode-compare') ||
      (id === 'podcast-opml-feed-url-preflight' && entry === 'field_notes_rss' && location.hash === '#opml-compare') ||
      (id === 'ical-all-day-dtend-readback' && entry === 'field_notes_rss' && location.hash === '#week-overlap') ||
      (id === 'ical-all-day-dtend-readback' && location.hash === '#calendar-days-not-hours') ||
      (id === 'catalog-capture-product-link-review' && location.hash === '#medusa-example') ||
      (id === 'catalog-product-gallery-readback' && ['#gallery-replacement-example','#gallery-worksheet','#maho-clone-example'].includes(location.hash)) ||
      (id === 'ass-style-font-family-handoff' && location.hash === '#font-family-example') ||
      (id === 'mkv-font-attachment-media-type-review' && location.hash === '#attachment-type-example') ||
      (id === 'xliff20-segment-inline-code-review' && ['#segment-code-example','#deletion-hint-example','#native-data-reference-example'].includes(location.hash)) ||
      (id === 'xliff12-review-state-roundtrip' && location.hash === '#approval-roundtrip-example') ||
      (id === 'h5p-library-version-presence-review' && location.hash === '#version-presence-example') ||
      (id === 'threemf-single-mesh-unit-envelope' && location.hash === '#unit-size-example') ||
      (id === 'stl-binary-facet-length-review' && location.hash === '#facet-length-example') ||
      (id === 'seopress-shopify-redirect-rule-review' && location.hash === '#rule-transfer-example') ||
      (id === 'dxf-insunits-handoff-review' && location.hash === '#unit-header-example') ||
      (id === 'dxf-reference-line-length-review' && ['#reference-line-example','#dxf-length-tolerance'].includes(location.hash)) ||
      (id === 'exportify-playlist-track-count-compare' && location.hash === '#playlist-count-example') ||
      (id === 'webvtt-export-cue-preservation-review' && location.hash === '#cue-placement-example') ||
      (id === 'gltf-external-resource-path-review' && location.hash === '#sidecar-path-example') ||
      (id === 'gltf-required-extension-receiver-check' && ['#meshopt-names','#three-loader'].includes(location.hash)) ||
      (id === 'printed-qr-url-receipt-coverage-check' && location.hash === '#printed-scan-example') ||
      (id === 'wav-extensible-speaker-mask-readback' && location.hash === '#rear-side-example') ||
      (id === 'git-lfs-release-artifact-readback' && location.hash === '#source-tarball-member') ||
      (id === 'xlsx-workbook-date-system-readback' && ['#written-date-declarations','#excel-dates-four-years-off'].includes(location.hash)) ||
      (id === 'canvas-imscc-question-bank-inventory' && location.hash === '#bank-inventory-example') ||
      (id === 'csv-saved-mapping-header-review' && location.hash === '#bagisto-example') ||
      (id === 'mp4-pasp-display-aspect-preview' && location.hash === '#square-pasp-example') ||
      ((!location.search || entry === 'field_notes_rss') && (
        (id === 'web-manifest-start-url-resolution' && location.hash === '#pwa-routes') ||
        (id === 'iiif-edge-tile-region-readback' && location.hash === '#edge-rounding') ||
        (id === 'mp4-pasp-display-aspect-preview' && location.hash === '#sd-test-clips') ||
        (id === 'png-physical-placement-size-review' && location.hash === '#figure-width-ppi'))) ||
      (id === 'apng-animation-control-frame-count-review' && location.hash === '#maintenance-workflow') ||
      (receiptCapacity && location.hash === '#receipt-capacity-inputs') ||
      (id === 'podcast-feed-move-301-check' && ['#feed-move-capture','#input-heading'].includes(location.hash)) ||
      (id === 'podcast-feed-guid-continuity' && location.hash === '#serial-guid-inputs') ||
      (id === 'podcast-rss-enclosure-attribute-check' && location.hash === '#enclosure-file-input') ||
      (id === 'podcast-rss-chapters-readiness' && location.hash === '#duplicate-chapter-start' && (!location.search || entry === 'field_notes_rss' || entry === 'kit_invitations')) ||
      (id === 'podcast-rss-itunes-block-readback' && location.hash === '#block-scope' && !location.search) ||
      (id === 'podcast-rss-itunes-block-readback' && location.hash === '#block-example') ||
      (id === 'podcast-rss-transcript-declaration-review' && location.hash === '#transcript-rss-input') ||
      (id === 'stripe-charge-refund-cumulative-readback' && location.hash === '#refund-local-inputs') ||
      (crmImport && location.hash === '#crm-email-existing') ||
      (shopifyLaunch && location.hash === '#tool-csv-file') ||
      (id === 'bank-statement-export-balance-tieout' && ['#statement-transaction-id','#statement-running-balance','#statement-summary-vs-rows'].includes(location.hash)) ||
      (id === 'svg-import-scale-review' && location.hash === '#svg-90-vs-96') ||
      (id === 'bagit-payload-manifest-inventory-review' && location.hash === '#local-inputs') ||
      (tiffOrientation && location.hash === '#local-scan') ||
      (id === 'payout-itemized-net-tieout' && location.hash === '#payout-inputs') ||
      (id === 'podcast-rss-episode-art-preflight' && location.hash === '#episode-art-input') ||
      (id === 'lufs-meter-verdict-compare' && !location.search && location.hash === '#dual-mono') ||
      (id === 'ffprobe-chapter-boundary-audit' && location.hash === '#m4b-readback-example') ||
      (id === 'epub-opf-navigation-declaration-review' && ['#opf-nav-input','#navigation-zip-example'].includes(location.hash)) ||
      (id === 'epub-chapter-local-fragment-review' && location.hash === '#mdzip-html-exercise') ||
      (id === 'epub-toc-fragment-target-review' && location.hash === '#stale-fragment-example') ||
      (id === 'epub-toc-spine-coverage-review' && ['#epub-toc-coverage-file','#tool-run','#expected-toc-destinations'].includes(location.hash)) ||
      (id === 'toml-inline-table-version-layout-review' && ['#formatter-layout-example','#parser-readback'].includes(location.hash)) ||
      (id === 'pdf-form-handoff-missing-comment-review' && location.hash === '#form-comment-example') ||
      (id === 'bug-report-evidence-handoff-review' && ['#bug-evidence-example','#screenshot-only-example'].includes(location.hash)) ||
      (id === 'pandoc-citation-id-library-review' && location.hash === '#citation-key-example') ||
      (id === 'sqlite-csv-destination-column-review' && location.hash === '#sqlite-import-order') ||
      (id === 'linear-barcode-quiet-zone-proof' && location.hash === '#ean13-same-width') ||
      (id === 'google-noindex-header-meta-check' && location.hash === '#noindex-inputs') ||
      (id === 'canonical-header-html-conflict-check' && location.hash === '#canonical-inputs') ||
      (id === 'sitemap-redirect-canonical-capture-check' && ['#sitemap-audit-inputs','#migration-canonical-example'].includes(location.hash)) ||
      (id === 'sitemap-index-child-placement-check' && location.hash === '#sitemap-index-inputs') ||
      (id === 'sitemap-hreflang-return-link-check' && location.hash === '#hreflang-inputs') ||
      (id === 'sitemap-lastmod-change-review' && location.hash === '#lastmod-inputs') ||
      (id === 'soft-404-evidence-check' && location.hash === '#soft-404-inputs') ||
      (id === 'redirect-utm-hop-check' && location.hash === '#utm-hop-inputs') ||
      (id === 'googlebot-robots-path-match' && ['#robots-path-inputs','#robots-release-check'].includes(location.hash)) ||
      (id === 'pdf-production-box-audit' && ['#local-audit-pdf','#pdfinfo-one-page'].includes(location.hash)) ||
      (id === 'supplier-case-order' && location.hash === '#mixed-case-example') ||
      (id === 'wholesale-tier-order' && location.hash === '#threshold-check') ||
      (id === 'catalog-category-remap' && location.hash === '#akeneo-resolved-example') ||
      (id === 'pick-wave-totals' && location.hash === '#repeat-lines-example') ||
      (id === 'perfect-bind-cover-spine' && ['#binder-width-example','#export-width-check'].includes(location.hash)) ||
      (id === 'gallery-row-layout' && location.hash === '#right-clearance-example') ||
      (id === 'print-run-paper-mass' && location.hash === '#booklet-stock-example') ||
      (id === 'print-quote-crossover' && location.hash === '#minimum-copies-example'));
  if ((!redirectReview && !receiptPilot && !receiptGuide && !captureGuide && !pdfTextGuide && !catalogGuide && !promotedGuide && !iiifSearchGuide && !caption && !utf8 && !ids.includes(id)) || location.origin !== site ||
      location.pathname !== route || (!validLocation && entry !== 'kit_media_directory') ||
      navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;
  try {
    if (localStorage.getItem('kit-portal-analytics-v1') === 'deny') return;
  } catch (_) { return; }
  // Bare links on these verified external landings can carry an origin
  // signal. Never copy the referrer or infer the specific GitHub listing.
  const githubLandings = [
    'mp4-pasp-display-aspect-preview',
    'bank-csv-amount-direction-preflight','redirect-utm-hop-check',
    'bundle-build-capacity','googlebot-robots-path-match','json-patch-array-move-index-preview','shopify-variant-inventory-policy-readback',
    'linear-barcode-quiet-zone-proof',
    'rss-item-title-description-coverage',
    'json-schema-tuple-tail-migration-check',
    'hls-webvtt-align-to-presentation-anchor',
    'yaml-core-literal-scalar-key-collision',
    'flac-vorbis-comment-block-review',
    'wav-riff-data-extent-review',
    'json-i-json-duplicate-member-review',
    'amazon-listings-feed-issue-readback',
    'dns-srv-priority-group-readback',
    'dns-soa-serial-rollover-order','dns-soa-negative-cache-ttl-preview',
    'sitemap-child-url-coverage-review',
    'tiff-scan-page-orientation-readback',
    'semver-release-precedence-readback',
    'bilingual-cue-pairer',
    'excel-export-sheet-capacity-split',
    'pdfimages-effective-ppi-review','opentype-loca-glyph-byte-span-review',
    'pcb-bom-placement-designator-check',
    'shot-handle-pull',
    'odoo-external-id-model-scope-review',
    'openexr-display-data-window-check','openapi-operation-id-uniqueness-review','opentype-style-flag-agreement-review',
    'woff2-header-length-readback','epub-smil-audio-clip-continuity-review',
    'postgres-copy-csv-null-review','postgres-copy-csv-end-marker-review','postgres-copy-csv-default-marker-review','xml-encoding-prefix-declaration-review',
    'csv-r-header-guide',
    'xsd-decimal-digit-facet-review',
    'dxf-insunits-handoff-review','dxf-reference-line-length-review',
    'openapi-operation-parameter-override-review','openapi-response-code-precedence-review',
    'billing-time-entry-rounding-scope',
    'annotation-text-position-selection-readback',
    'ttml-media-frame-multiplier-readback',
    'epub-reading-order-guide',
    'vod-package-guide','protobuf-wire-field-key-readback',
    'canonical-header-html-conflict-check','pdf-all-page-bleed-minimum-review',
    'png-physical-placement-size-review','ifc-revision-globalid-inventory-review','xliff20-segment-inline-code-review',
    'parquet-row-group-count-tieout',
    'epub-toc-spine-coverage-review',
    'json-binary64-integer-precision-review',
    'json-pointer-exact-value-readback',
    'bank-csv-transaction-id-overlap-check','zip-delivery-case-collision-review',
    'webvtt-cue-identifier-uniqueness-review','pdf-production-box-audit','sqlite-csv-destination-column-review','wcag-placeholder-alpha-contrast-readback','sitemap-lastmod-change-review',
    'spreadsheet-export-guide','refund-void-guide','migration-status-guide','stripe-charge-guide','shopify-catalog-guide',
    'redirect-check','idml-document-page-size-review','geojson-antimeridian-bbox-readback','pcb-placement-coordinate-readback','iiif-image-output-limit-check',
    'caption-preflight','srt-timing-guide','csv-blank-record-guide','csv-duplicate-header-guide','gltf-required-extension-receiver-check','xlsx-workbook-date-system-readback',
    'csv-record-physical-line-locator','csv-import-header-collision-review','csv-logical-record-width-review',
    'apng-animation-control-frame-count-review','bigquery-ndjson-physical-record-review',
    'bank-statement-period-bridge-check','web-manifest-icon-png-sizes-check',
    'catalog-capture-product-link-review','tilejson-vector-layer-zoom-check','print-size-check','csv-identifier-roundtrip-review','pdf-rotated-page-userunit-size','ocr-sidecar-page-coverage','zip-unicode-path-name-crc-review','podcast-rss-chapters-readiness','flac-streaminfo-md5-handoff-review','catalog-gtin-normalized-sharing-review','xml-namespace-expanded-name-readback',
    'ffprobe-chapter-boundary-audit','ofx-fitid-account-scope-check','podcast-opml-feed-url-preflight',
    'epub-nav-page-list-declaration-review','wmts-tile-matrix-limits-readback','campaign-tag-coverage','protobuf-field-mask-json-path-preview','csv-repeated-header-row-review','html-video-webvtt-guide',
    'pdf-bound-interior-bleed-preflight','clip-subtitle-extract','csv-negative-apostrophe-roundtrip-review'];
  let observedEntry = entry;
  // An origin only describes the incoming site, never a particular placement.
  const editorial = {
    'redirect-desk-landing':['https://seo-tools.ever.works','ever_seo_origin'],
    'redirect-check':['https://seo-tools.ever.works','ever_seo_origin'],
    'json-patch-array-move-index-preview':['https://jsonpatch.com','jsonpatch_origin'],
    'opentype-loca-glyph-byte-span-review':['https://toolindex.org','toolindex_origin'],
    'woff2-header-length-readback':['https://typedesignresources.com','type_design_origin'],
    'geotiff-single-nodata-tag-fit':['https://gisuser.com','gisuser_origin'],
    'geojson-antimeridian-bbox-readback':['https://geospatial.directory','geospatial_directory_origin'],
    'csv-import-header-collision-review':['https://source.opennews.org','opennews_origin'],
    'csv-r-header-guide':['https://rweekly.org','rweekly_origin'],
    'html-video-webvtt-guide':['https://searchfeed.github.io','searchfeed_origin']
  };
  if (!observedEntry && !location.search && Object.hasOwn(editorial,id) &&
      (id !== 'html-video-webvtt-guide' || location.hash === '#get-cue-by-id')) {
    try {
      const [source,label] = editorial[id];
      const ref = new URL(document.referrer);
      if (ref.protocol === 'https:' && ref.origin === source) observedEntry = label;
    } catch (_) { /* No source provided. */ }
  }
  if (!observedEntry && !location.search && githubLandings.includes(id)) {
    try {
      const ref = new URL(document.referrer);
      if (ref.protocol === 'https:' && ref.origin === 'https://github.com') observedEntry = 'github_origin';
      else if (id === 'csv-duplicate-header-guide' && location.hash === '#guard' &&
               ref.origin === 'https://www.tinytooltown.com') observedEntry = 'tinytooltown_origin';
      else if (id === 'geojson-antimeridian-bbox-readback' && ref.protocol === 'https:' &&
               ref.origin === 'https://stacindex.org') observedEntry = 'stac_index_origin';
      else if (id === 'gltf-required-extension-receiver-check' && ref.protocol === 'https:' &&
               ref.origin === 'https://ecosystem.khronos.org') observedEntry = 'khronos_origin';
    } catch (_) { /* Empty/stripped referrer is unclassified. */ }
  }

  let ready = false;
  const pending = new Set();
  const frame = document.createElement('iframe');
  frame.title = 'Tool analytics relay';
  frame.className = 'kit-analytics-frame';
  if(redirectReview||receiptPilot||receiptGuide||captureGuide||pdfTextGuide||catalogGuide||promotedGuide||iiifSearchGuide)frame.hidden=true;
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  frame.referrerPolicy = 'no-referrer';
  function send(kind) {
    frame.contentWindow?.postMessage(observedEntry ? ['kit-ga-v1', id, kind, observedEntry] : ['kit-ga-v1', id, kind], relay);
  }
  frame.addEventListener('load', () => {
    if (ready) return;
    ready = true;
    send('page_view');
    for (const kind of pending) send(kind);
    pending.clear();
  });
  function record(kind) {
    if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;
    if (ready) send(kind);
    else pending.add(kind);
  }
  const smilReview=id==='epub-smil-audio-clip-continuity-review';
  if(smilReview||redirectReview||receiptPilot){
    const scope=document.getElementById(smilReview?'smil-review-scope':redirectReview?'redirect-review-scope':'pilot-offer-scope');
    if(scope&&typeof IntersectionObserver==='function'){
      let visible=false, recorded=false;
      const observe=()=>{
        if(recorded||!visible||document.visibilityState!=='visible')return;
        recorded=true;
        observer.disconnect();
        document.removeEventListener('visibilitychange',observe);
        record('kit_pilot_scope_view');
      };
      const observer=new IntersectionObserver(([item])=>{visible=item.intersectionRatio>=0.5;observe();},{threshold:[0,0.5]});
      observer.observe(scope);
      document.addEventListener('visibilitychange',observe);
    }
  }
  if(smilReview){
    const sample=document.getElementById('smil-review-sample');
    sample?.querySelector('summary')?.addEventListener('click',event=>{
      if(event.isTrusted&&!sample.open)record('kit_pilot_sample_click');
    });
    document.getElementById('smil-review-pilot')?.querySelector('a[href^="mailto:"]')?.addEventListener('click',event=>{
      if(event.isTrusted)record('kit_pilot_draft_click');
    });
  }
  if(captureGuide||pdfTextGuide||iiifSearchGuide){
    let clicked = false;
    const samples = page.querySelectorAll(pdfTextGuide||iiifSearchGuide ? 'a[download]' : '#capture-example-index, #onboarding-example-index, #onboarding-example-image');
    for(const sample of samples)sample.addEventListener('click',event=>{
      if(!event.isTrusted||clicked)return;
      clicked=true;
      record('kit_guide_sample_click');
    });
    if(captureGuide){
      let pilotSampleClicked = false;
      page.querySelector('#staging-pilot-report-sample')?.addEventListener('click',event=>{
        if(!event.isTrusted||pilotSampleClicked)return;
        pilotSampleClicked=true;
        record('kit_pilot_sample_click');
      });
      let draftClicked = false;
      page.querySelector('#one-path-qa-pilot a[href^="mailto:"]')?.addEventListener('click',event=>{
        if(!event.isTrusted||draftClicked)return;
        draftClicked=true;
        record('kit_pilot_draft_click');
      });
    }
  }else if(!redirectReview&&!receiptPilot&&!receiptGuide&&!catalogGuide&&(!promotedGuide||(printOffer&&!entry))){
    page.addEventListener('kit:real-tool-run', () => record('kit_tool_run'));
  }
  frame.src = relay + '/kit/tool-analytics-frame-v1.html' + (captureGuide ? '?v=qa-sample1' : '');
  page.append(frame);
})();
