'use strict';
(() => {
  const site = 'https://kit.chcbz.net', stream = 'G-0WGPEMDPND';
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
    'receipt-installment-allocation-cap','receipt-pilot-csv-capacity-check','receipt-close-export-scope-check','month-end-receipt-reply-control','podcast-rss-enclosure-attribute-check','podcast-feed-move-301-check','podcast-rss-release-date-migration-diff','podcast-rss-pubdate-order-check','podcast-rss-serial-episode-number-review','podcast-rss-itunes-block-readback','sku-leading-zero-match-review', 'ffprobe-chapter-boundary-audit', 'poster-seam-artwork-review', 'woo-csv-variation-parent-preflight','woo-disabled-variation-axis-audit', 'scan-removed-page-reference-map',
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
  let bound;
  const podcastEntries = ['podcast-rss-chapters-readiness','podcast-rss-itunes-block-readback','podcast-transcript-json-timing-check','podcast-rss-transcript-migration-diff','podcast-rss-transcript-declaration-review','podcast-rss-duplicate-enclosure-urls','podcast-enclosure-range-handoff','podcast-episode-duration-readback','podcast-opml-feed-url-preflight','podcast-rss-episode-art-preflight','podcast-rss-enclosure-attribute-check','podcast-feed-move-301-check','podcast-rss-release-date-migration-diff','podcast-rss-pubdate-order-check','podcast-rss-serial-episode-number-review'];
  const stripeEntries = ['stripe-payout-status-snapshot-review','stripe-payout-report-scope-check','stripe-charge-api-amount-readback','stripe-charge-refund-cumulative-readback','stripe-balance-transaction-fee-tieout','stripe-invoice-line-page-handoff'];
  const csvEntries = ['csv-logical-record-width-review','duckdb-csv-generated-column-alias-review','csv-field-edge-space-roundtrip-review','csv-import-receipt-key-tieout','sku-leading-zero-match-review','csv-composite-key-integer-collision','csv-field-source-span-locator','csv-record-physical-line-locator','csv-negative-apostrophe-roundtrip-review','csv-multiline-field-roundtrip-review','csv-identifier-roundtrip-review','pandas-merge-null-key-preview','pandas-csv-na-marker-review','csv-import-header-collision-review','postgres-copy-csv-header-match-review','postgres-copy-csv-end-marker-review','sqlite-csv-destination-column-review','csv-saved-mapping-header-review','csv-mapping-preset-fit-review'];
  const shopifyEntries = ['shopify-variant-inventory-policy-readback','shopify-requires-shipping-readback','shopify-market-publication-capture-review','shopify-contextual-price-readback','shopify-variant-link-id-readback','shopify-product-csv-blank-overwrite-review','shopify-product-csv-variant-target-review'];
  const bankEntries = ['bank-csv-payment-multiplicity-review','camt053-debit-credit-summary-tieout','bank-csv-posted-date-cutoff-review','bank-statement-period-bridge-check'];
  const entryIds = ['web-manifest-start-url-resolution','iiif-edge-tile-region-readback','mp4-pasp-display-aspect-preview','png-physical-placement-size-review','mp4-sync-sample-table-readback','xml-namespace-expanded-name-readback','catalog-gtin-normalized-sharing-review','purchase-receipt-pack-label-quantity-review','woo-csv-variation-parent-preflight','gettext-po-source-duplicate-key-review','webvtt-track-inline-timestamp-review','csv-record-terminator-review','webvtt-style-block-boundary-review','purchase-uom-net-receipt-review','ical-nominal-duration-dst-readback','ical-all-day-dtend-readback','ustar-path-field-split-review','ical-recurrence-override-key-review','ical-recurrence-range-roundtrip-check','web-manifest-launch-handler-drift-review','web-manifest-open-with-extension-drift','pdf-extracted-txt-line-order-review','utf8-txt-hidden-character-locator','epub-nav-landmarks-readback','pandoc-citation-id-library-review','bug-report-evidence-handoff-review','pdf-form-handoff-missing-comment-review','exportify-playlist-track-count-compare','webvtt-export-cue-preservation-review','dxf-reference-line-length-review','dxf-insunits-handoff-review','seopress-shopify-redirect-rule-review','stl-binary-facet-length-review','gltf-external-resource-path-review','threemf-single-mesh-unit-envelope','h5p-library-version-presence-review','xliff12-review-state-roundtrip','xliff20-segment-inline-code-review','mkv-font-attachment-media-type-review','ass-style-font-family-handoff','catalog-product-gallery-readback','subtitle-millisecond-rounding-collapse-review','supplier-ap-balance-bridge-review','actual-firefly-dry-run-report-compare','epub-toc-spine-coverage-review','epub-opf-navigation-declaration-review','packaging-label-listing-log-review','sitemap-child-url-coverage-review','srt-paginated-export-boundary-review','srt-revision-ignore-numbers','bigquery-ndjson-physical-record-review','csvw-composite-primary-key-duplicates','pdf-print-crop-media-size-readback','sitemap-redirect-canonical-capture-check','pptx-slide-emu-size-readback','xlsx-worksheet-literal-cell-storage-review','zip-delivery-case-collision-review','json-pointer-exact-value-readback','wholesale-tier-order','supplier-ap-activity-summary-tieout','pdf-extracted-snippet-spacing-review','srt-missing-cue-separator-review','docx-table-repeating-header-readback','idml-document-page-size-review','camt053-pagination-sequence-review','stock-import-movement-readback','hls-variant-rendition-group-check','catalog-capture-product-link-review','catalog-product-page-capture-check','xlsx-workbook-date-system-readback','receipt-close-export-scope-check','csv-blank-record-count-review','scorm-zip-relative-asset-readback','scorm-item-resource-reference-check','receipt-pilot-csv-capacity-check','redirect-utm-hop-check','shopify-redirect-launch-evidence-review','shopify-product-visibility-readback','hls-webvtt-align-to-presentation-anchor','hls-webvtt-segment-cue-coverage','paypal-capture-net-fee-readback','pdf-bound-interior-bleed-preflight','tiff-scan-page-orientation-readback','tiff-scan-page-density-readback','payout-itemized-net-tieout','bank-statement-export-balance-tieout','hubspot-contact-update-record-id-preflight','crm-contact-import-email-overlap-check','webp-riff-padding-readback',...bankEntries,...shopifyEntries,...csvEntries,...podcastEntries,...stripeEntries];
  const entryLabels = ['field_notes_rss','kit_invitations'];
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
  const push = function () { window.dataLayer.push(arguments); };
  window.addEventListener('message', ({ origin, source, data }) => {
    if (window.parent === window || origin !== site || source !== window.parent ||
        !Array.isArray(data) || (data.length !== 3 && data.length !== 4) || data[0] !== 'kit-ga-v1') return;
    const [, id, event, entry] = data;
    const printOffer=id==='print-collection-offer';
    if(printOffer&&data.length===4&&(event!=='page_view'||entry!=='kit_print_results'))return;
    const captionSample=id==='caption-checklist-sample';
    if(captionSample&&(event!=='page_view'||entry!=='kit_caption_results'))return;
    const receiptPilot=id==='receipt-gap-review',receiptGuide=id==='receipt-gap-workflow';
    const receiptPreflight=id==='receipt-pilot-csv-capacity-check'||id==='bank-confirmed-ledger-split-check';
    const redirectReview=id==='redirect-review-example';
    const captureGuide=id==='questionnaire-capture-guide';
    const pdfTextGuide=id==='pdf-text-proof-guide';
    const catalogGuide=id==='catalog-capture-guide';
    const promotedGuideRoutes={
      'vod-package-guide':'/collections/media/vod-package-and-color-handoff.html',
      'csv-blank-record-guide':'/collections/commerce/csv-blank-records-pandas.html',
      'print-collection-offer':'/print-size-check/collection-guide-sample.html',
      'kit-invitations-page':'/invitations/',
      'pwa-open-with-guide':'/collections/commerce/pwa-open-with-handoff.html',
      'spreadsheet-export-guide':'/collections/commerce/spreadsheet-export-readback.html',
      'csv-r-header-guide':'/collections/commerce/r-read-csv-duplicate-column-names.html',
      'refund-void-guide':'/collections/commerce/refund-and-void-credit-handoff.html',
      'migration-status-guide':'/collections/commerce/soft-404-after-migration.html',
      'stripe-charge-guide':'/collections/commerce/stripe-charge-amount-handoff.html',
      'shopify-catalog-guide':'/collections/commerce/variant-media-and-catalog-prices.html',
      'csv-duplicate-header-guide':'/collections/commerce/csv-duplicate-header-case.html',
      'srt-timing-guide':'/caption-preflight/worked-example.html',
      'srt-revision-guide':'/collections/media/srt-revision-handoff.html',
      'bank-import-guide':'/collections/commerce/bank-csv-import-checklist.html',
      'map-delivery-guide':'/collections/print/map-delivery-coordinate-readback.html',
      'metric-frame-guide':'/print-size-check/metric-frame-guide.html',
      'html-video-webvtt-guide':'/caption-preflight/webvtt-for-html-video.html',
      'srt-upload-guide':'/caption-preflight/srt-upload-troubleshooting.html',
      'media-collection':'/collections/media/',
      'commerce-collection':'/collections/commerce/',
      'print-collection':'/collections/print/',
      'zh-commerce-collection':'/zh/collections/commerce/',
      'zh-print-collection':'/zh/collections/print/',
      'zh-media-collection':'/zh/collections/media/',
      'epub-reading-order-guide':'/collections/print/epub-primary-reading-order.html',
      'epub-handoff-guide':'/collections/print/epub-container-and-isbn-handoff.html',
      'sha256-delivery-guide':'/collections/media/compare-sha256-delivery-manifests.html',
      'redirect-desk-landing':'/redirect-desk/',
      'redirect-signoff-verifier':'/redirect-desk/verify-signoff.html',
      'pdf-column-order-guide':'/collections/print/pdf-column-reading-order-proof.html',
      'browser-print-box-guide':'/print-size-check/asymmetric-bleed-guide.html',
      'dispatch-receipt-cutoff-guide':'/collections/commerce/dispatch-receipt-cutoff-proof.html',
    };
    const promotedGuide=captionSample||Object.hasOwn(promotedGuideRoutes,id);
    const iiifSearchGuide=id==='iiif-search-target-guide';
    if ((!redirectReview&&!receiptPilot&&!receiptGuide&&!captureGuide&&!pdfTextGuide&&!catalogGuide&&!promotedGuide&&!iiifSearchGuide&&!ids.includes(id)&&!['caption-preflight','srt-utf8'].includes(id)) ||
        (event!=='page_view' &&
          !(id==='epub-smil-audio-clip-continuity-review'&&['kit_pilot_scope_view','kit_pilot_sample_click','kit_pilot_draft_click'].includes(event)) &&
          !(captureGuide&&['kit_pilot_draft_click','kit_pilot_sample_click'].includes(event)) &&
          event!==((receiptPilot||redirectReview)?'kit_pilot_scope_view':(receiptGuide||catalogGuide||(promotedGuide&&!printOffer))?null:(captureGuide||pdfTextGuide||iiifSearchGuide)?'kit_guide_sample_click':'kit_tool_run')) ||
        typeof event!=='string') return;
    const receiptEntry=(receiptPilot&&['kit_invitations','kit_receipt_guide','kit_receipt_capacity','kit_receipt_scope','kit_bank_import_guide'].includes(entry))||
      (receiptPreflight&&['kit_receipt_guide','kit_receipt_offer'].includes(entry))||
      (captureGuide&&['field_notes_rss','kit_invitations','software_testing_weekly'].includes(entry))||
      ((pdfTextGuide||catalogGuide||iiifSearchGuide||receiptGuide)&&entryLabels.includes(entry))||
      (id==='pdf-proof-final-trim-bleed-review'&&entry==='ai_tool_lab_builder_call');
    const redirectEntry=(redirectReview&&['kit_invitations','kit_redirect_desk','kit_redirect_guide','kit_migration_inventory'].includes(entry))||
      (id==='redirect-check'&&entry==='kit_redirect_review')||
      (id==='redirect-signoff-verifier'&&entryLabels.includes(entry));
    const mapGuideEntry=id==='maplibre-line-gradient-source-check'&&entry==='kit_print_guide';
    const printGuideEntry=id==='print-size-check'&&['kit_print_guide','kit_designer_news'].includes(entry);
    const txtLocatorEntry=id==='utf8-txt-hidden-character-locator'&&['kit_print_guide','kit_invitations'].includes(entry);
    const scormDirectoryEntry=id==='scorm-zip-root-manifest-check'&&entry==='scorm_tools_directory';
    const kitReadmeEntry=entry==='kit_readme'&&['scorm-zip-root-manifest-check','wcag-text-contrast-size-threshold','apng-animation-control-frame-count-review'].includes(id);
    const timingGuideEntry=id==='caption-preflight'&&entry==='kit_srt_timing_guide';
    const webvttGuideEntry=['srt-webvtt-export','caption-preflight'].includes(id)&&entry==='kit_webvtt_guide';
    const mediaDirectoryEntry=entry==='kit_media_directory'&&['caption-preflight','srt-utf8','srt-webvtt-export','webvtt-cue-time-order-review'].includes(id);
    const checksumGuideEntry=id==='zip-delivery-case-collision-review'&&entry==='kit_checksum_guide';
    const srtAlignmentGuideEntry=id==='srt-ass-alignment-marker-review'&&entry==='kit_srt_upload_guide';
    const tilejsonZoomEntry=id==='tilejson-scheme-request-row-readback'&&entry==='kit_tilejson_zoom_check';
    if(data.length===4&&id==='utf8-txt-hidden-character-locator'&&!txtLocatorEntry)return;
    const flacAudioFieldsEntry=id==='flac-streaminfo-md5-handoff-review'&&entry==='kit_flac_audio_fields';
    const ifcHandoffEntry=id==='ifc-revision-globalid-inventory-review'&&entry==='kit_ifc_handoff';
    const stacEntry=entry==='stac_index_origin'&&id==='geojson-antimeridian-bbox-readback';
    const threeEntry=entry==='threejsresources_link'&&id==='gltf-required-extension-receiver-check';
    const khronosEntry=entry==='khronos_origin'&&id==='gltf-required-extension-receiver-check';
    const editorialEntry=((id==='redirect-check'||id==='redirect-desk-landing')&&entry==='ever_seo_origin')||
      (id==='json-patch-array-move-index-preview'&&entry==='jsonpatch_origin')||
      (id==='opentype-loca-glyph-byte-span-review'&&entry==='toolindex_origin')||
      (id==='woff2-header-length-readback'&&entry==='type_design_origin')||
      (id==='geotiff-single-nodata-tag-fit'&&entry==='gisuser_origin')||
      (id==='geojson-antimeridian-bbox-readback'&&entry==='geospatial_directory_origin')||
      (id==='csv-import-header-collision-review'&&entry==='opennews_origin')||
      (id==='csv-r-header-guide'&&entry==='rweekly_origin')||
      (id==='html-video-webvtt-guide'&&entry==='searchfeed_origin');
    const townEntry=entry==='tinytooltown_origin'&&id==='csv-duplicate-header-guide';
    const githubEntry=entry==='github_origin'&&githubLandings.includes(id);
    if (data.length === 4 && !captionSample && !printOffer && !githubEntry && !editorialEntry && !townEntry && !stacEntry && !threeEntry && !khronosEntry && !receiptEntry && !redirectEntry && !mapGuideEntry && !printGuideEntry && !txtLocatorEntry && !scormDirectoryEntry && !kitReadmeEntry && !timingGuideEntry && !webvttGuideEntry && !mediaDirectoryEntry && !checksumGuideEntry && !srtAlignmentGuideEntry && !tilejsonZoomEntry && !flacAudioFieldsEntry && !ifcHandoffEntry && (!entryIds.includes(id) ||
        (!entryLabels.includes(entry) && !(podcastEntries.includes(id) && entry === 'kit_podcast_guide') &&
         !(stripeEntries.includes(id) && entry === 'kit_stripe_guide') &&
         !(bankEntries.includes(id) && entry === 'kit_bank_guide') &&
         !(['supplier-ap-activity-summary-tieout','supplier-ap-balance-bridge-review'].includes(id) && entry === 'kit_supplier_guide') &&
         !(id === 'srt-missing-cue-separator-review' && entry === 'kit_srt_upload_guide') &&
         !(['srt-revision-ignore-numbers','srt-paginated-export-boundary-review'].includes(id) && entry === 'kit_srt_revision_guide') &&
         !(csvEntries.includes(id) && entry === 'kit_csv_guide') &&
         !(id === 'crm-contact-import-email-overlap-check' && entry === 'kit_spreadsheet_guide') &&
         !(id === 'catalog-capture-product-link-review' && entry === 'kit_catalog_capture_guide') &&
         !(shopifyEntries.includes(id) && entry === 'kit_shopify_guide') &&
         !(['redirect-utm-hop-check','shopify-redirect-launch-evidence-review'].includes(id) && entry === 'kit_redirect_guide') &&
         !(id === 'paypal-capture-net-fee-readback' && entry === 'kit_paypal_guide') &&
         !(['pdf-bound-interior-bleed-preflight','tiff-scan-page-orientation-readback','pdf-extracted-snippet-spacing-review'].includes(id) && entry === 'kit_print_guide')))) return;
    const promotedGuideRoute=captionSample?'/caption-preflight/checklist-sample.html':promotedGuideRoutes[id];
    const route = site + (promotedGuide ? promotedGuideRoute : iiifSearchGuide ? '/collections/print/iiif-search-target-readback.html' : redirectReview ? '/redirect-desk/sample-review.html' : receiptPilot ? '/receipt-gap-review/' : receiptGuide ? '/receipt-gap-review/workflow-invite.html' : captureGuide ? '/collections/commerce/questionnaire-full-page-capture-handoff.html' : catalogGuide ? '/collections/commerce/catalog-capture-product-link.html' : pdfTextGuide ? '/collections/print/pdf-text-extraction-proof.html' : id === 'caption-preflight' ? '/caption-preflight/' : id === 'srt-utf8' ? '/caption-preflight/utf8/' : id === 'redirect-signoff' ? '/redirect-desk/signoff/' : id === 'redirect-check' ? '/redirect-desk/check.html' : id === 'redirect-compare' ? '/redirect-desk/compare.html' : id === 'print-size-check' ? '/print-size-check/' : '/tools/' + id + '/');
    if (!bound) {
      if (event !== 'page_view') return;
      bound = { id, entry, onceEvents:new Set() };
      window.dataLayer = [];
      push('consent', 'default', { ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied' });
      push('set', { send_page_view:false, page_location:route, page_referrer:'', page_title:id });
      push('js', new Date());
      push('config', stream, { send_page_view:false, page_location:route, page_referrer:'',
        page_title:id, cookie_domain:'metrics.chcbz.net', cookie_prefix:'kit_tools',
        // Project the existing verified label into acquisition reports; never forward the referrer.
        ...(githubEntry || townEntry || editorialEntry || stacEntry || threeEntry || khronosEntry ? {campaign_source:entry,campaign_medium:'referral',campaign_name:'kit_external'} : {}),
        allow_google_signals:false, allow_ad_personalization_signals:false });
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + stream;
      document.head.append(script);
    } else if (bound.id !== id || bound.entry !== entry || event === 'page_view') return;
    if(event==='kit_pilot_scope_view'||event==='kit_guide_sample_click'||event==='kit_pilot_draft_click'||event==='kit_pilot_sample_click'){
      if(bound.onceEvents.has(event))return;
      bound.onceEvents.add(event);
    }
    push('event', event, { send_to:stream, page_location:route, page_referrer:'', page_title:id,
      ...(entry ? {kit_entry:entry} : {}) });
  });
})();
