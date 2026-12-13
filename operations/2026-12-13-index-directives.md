# Search Console exclusion and date conversion control

The Search Console noindex example on the domain property was the measurement frame at https://metrics.chcbz.net/kit/tool-analytics-frame-v1.html. Both X-Robots-Tag and robots meta intentionally exclude it. Keep it out of search.

Dec 13 UTC: fetched the live Kit sitemap and each listed page via local nginx with HTTPS and Kit SNI. 889/889 returned 200, one matching self-canonical, and no noindex or none in X-Robots-Tag or robots/googlebot meta. This checks directives, not actual Google indexing. No sitemap resubmission or validation request.

The workbook checker now includes a converted 1904 control. Independently decoded A1 and workbook properties: 1900/40729 and 1904/39267 both give 2011-07-05, while 1904/40729 gives 2015-07-06. The tool compares declarations only. Live mobile comparison and workbook browser tests passed, including exclusion of example runs.
