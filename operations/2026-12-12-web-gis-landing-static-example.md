# Make the listed GeoJSON landing useful without JavaScript

[Awesome Web GIS Resources](https://github.com/fmariv/awesome-web-gis-resources#file-conversion-and-data-validation)
still includes exactly one public link to the existing tool. The GitHub API
was rate-limited; the anonymous rendered README provided the exact href.
The Kit URL returned 200 and the served markup matched the release. The
maintainer's [original access report](https://github.com/fmariv/awesome-web-gis-resources/pull/11)
did not name a browser or network error; local checks cannot establish that
their connection now works.

The same landing now links to a [static worked example](https://kit.chcbz.net/tools/geojson-antimeridian-bbox-readback/#manual-bbox-example)
when scripts are disabled. The longitude range is 5°, not 355°. Two points
on opposite sides of the antimeridian are inside, one with a valid latitude
is outside, and the corner is on the boundary. The example explicitly warns
against sorting the longitude fields or inferring polygon containment.

The generated and live example text match. The 320 px browser accepted
keyboard navigation with JavaScript off and reproduced all four results
offline with scripts on. No network analytics were emitted. The exact
landing, runner, canonical, sitemap and upstream recommendation are unchanged.
No follow-up comment, duplicate placement, attributed visit or sale.
